"use client";

import { ChevronDownIcon } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { Button } from "@/components/buttons";
import {
  driveTranscriptionLabels,
  type DriveTranscriptionLabels,
} from "@/components/connectors/drive-transcription/labels";
import { transcriptionErrorCode as errorCode } from "@/components/connectors/drive-transcription/types";
import type {
  DriveTranscript,
  DriveTranscriptSource,
  DriveTranscriptionClient,
} from "@/components/connectors/drive-transcription/types";
import { useLoadingActivity } from "@/components/loading-indicator";
import { safeDownloadUrl } from "@/components/plugins/drive/utils";
import { ErrorBadge, LoadingBadge, RefreshButton } from "@/components/status";
import { cn } from "@/components/utils/cn";
import { useActionLifetime } from "@/components/utils/use-optimistic-action";

export type {
  DriveTranscript,
  DriveTranscriptSource,
  DriveTranscriptionClient,
} from "@/components/connectors/drive-transcription/types";
export { DriveTranscriptionError } from "@/components/connectors/drive-transcription/types";
export {
  driveTranscriptionLabels,
  type DriveTranscriptionLabels,
} from "@/components/connectors/drive-transcription/labels";
export interface DriveAudioTranscriptProps {
  source: DriveTranscriptSource;
  client: DriveTranscriptionClient;
  /** Resolve a fresh authorized media URL when opened or retried, never persist it. */
  getAudioUrl: () => Promise<string>;
  title?: string;
  canEdit?: boolean;
  labels?: Partial<DriveTranscriptionLabels>;
  className?: string;
}
function message(error: unknown, labels: DriveTranscriptionLabels) {
  switch (errorCode(error)) {
    case "FORBIDDEN":
      return labels.forbidden;
    case "NOT_FOUND":
      return labels.missing;
    case "STALE":
      return labels.stale;
    case "NOT_CONFIGURED":
      return labels.notConfigured;
    case "UNSUPPORTED":
      return labels.unsupported;
    case "LIMIT":
      return labels.limit;
    case "CONVERTER":
      return labels.converter;
    default:
      return labels.error;
  }
}
/** Owns one file/version and authorized client; a departed source cannot receive late results. */
export function DriveAudioTranscript(props: DriveAudioTranscriptProps) {
  const [owner, setOwner] = useState({ client: props.client, generation: 0 });
  if (owner.client !== props.client)
    setOwner({ client: props.client, generation: owner.generation + 1 });
  return (
    <AudioEntry
      key={JSON.stringify([
        props.source.scope,
        props.source.entryId,
        props.source.version,
        owner.generation,
      ])}
      {...props}
    />
  );
}
function AudioEntry(props: DriveAudioTranscriptProps) {
  const labels = { ...driveTranscriptionLabels, ...props.labels };
  const [opened, setOpened] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const panelId = `factory-drive-transcript-panel-${useId()}`;
  const triggerId = `${panelId}-trigger`;
  return (
    <div data-slot="drive-audio-transcript" className={cn("contents", props.className)}>
      <Button
        variant="outline"
        id={triggerId}
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => {
          setOpened(true);
          setExpanded((value) => !value);
        }}
      >
        <span className="min-w-0 wrap-anywhere">{props.title ?? labels.title}</span>
        <ChevronDownIcon aria-hidden="true" className={cn("shrink-0", expanded && "rotate-180")} />
      </Button>
      <section
        id={panelId}
        aria-labelledby={triggerId}
        hidden={!expanded}
        className="@container/transcript w-full min-w-0"
      >
        {opened && <TranscriptEditor {...props} labels={labels} />}
      </section>
    </div>
  );
}
function TranscriptEditor({
  source: input,
  client,
  getAudioUrl,
  canEdit = false,
  labels,
}: DriveAudioTranscriptProps & { labels: DriveTranscriptionLabels }) {
  const {
    entryId,
    version,
    scope: { id, type },
  } = input;
  const source = useMemo(
    () => ({ entryId, version, scope: { id, type } }),
    [entryId, version, id, type],
  );
  const lifetime = useActionLifetime();
  const fieldId = `factory-drive-transcript-${useId()}`;
  const [transcript, setTranscript] = useState<DriveTranscript | null>();
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ reason: unknown; read: boolean }>();
  const [denied, setDenied] = useState(false);
  const [url, setUrl] = useState<string>();
  const [audioError, setAudioError] = useState(false);
  const [audioLoading, setAudioLoading] = useState(true);
  const [audioRevision, setAudioRevision] = useState(0);
  const [revision, setRevision] = useState(0);
  const [saved, setSaved] = useState(false);
  const busy = useRef(false);
  const accessLost = useRef(false);
  const getUrl = useRef(getAudioUrl);
  useEffect(() => {
    getUrl.current = getAudioUrl;
  }, [getAudioUrl]);
  useLoadingActivity(loading || pending || audioLoading);
  const fail = useCallback((reason: unknown, read = true) => {
    setError({ reason, read });
    if (["FORBIDDEN", "NOT_FOUND"].includes(errorCode(reason) ?? "")) {
      accessLost.current = true;
      setDenied(true);
      setTranscript(undefined);
      setDraft("");
      setUrl(undefined);
    }
  }, []);
  const accept = useCallback((value: DriveTranscript | null) => {
    if (accessLost.current) return;
    setTranscript(value);
    setDraft(value?.text ?? "");
    setError(undefined);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void client
      .get({ ...source, signal: controller.signal })
      .then(
        (value) => {
          if (!controller.signal.aborted) accept(value);
        },
        (reason: unknown) => {
          if (!controller.signal.aborted) fail(reason);
        },
      )
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [client, source, revision, accept, fail]);
  useEffect(() => {
    let active = true;
    void getUrl
      .current()
      .then((raw) => {
        if (!active) return;
        const value = safeDownloadUrl(raw);
        if (!value) throw new Error("INVALID");
        setUrl(value);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setAudioError(true);
        if (["FORBIDDEN", "NOT_FOUND"].includes(errorCode(reason) ?? "")) fail(reason);
      })
      .finally(() => {
        if (active) setAudioLoading(false);
      });
    return () => {
      active = false;
    };
  }, [audioRevision, fail]);
  // Another worker can own the claim. Poll only cached state, never repeat a paid request.
  useEffect(() => {
    if (transcript?.state !== "processing" || transcript.retryAllowed || pending || denied) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void client.get({ ...source, signal: controller.signal }).then(
        (value) => {
          if (!controller.signal.aborted) accept(value);
        },
        (reason: unknown) => {
          if (!controller.signal.aborted) fail(reason);
        },
      );
    }, 2000);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [client, source, transcript, pending, denied, accept, fail]);
  async function run(kind: "save" | "transcribe") {
    if (busy.current || !canEdit || denied) return;
    busy.current = true;
    setPending(true);
    setError(undefined);
    setSaved(false);
    try {
      const value =
        kind === "save"
          ? await client.save({ ...source, revision: transcript!.revision, text: draft })
          : await client.transcribe({ ...source, retry: !!transcript?.retryAllowed });
      if (!lifetime.isCurrent()) return;
      accept(value);
      setSaved(kind === "save");
    } catch (reason) {
      if (lifetime.isCurrent()) fail(reason, false);
    } finally {
      if (lifetime.isCurrent()) {
        busy.current = false;
        setPending(false);
      }
    }
  }
  const dirty = draft !== (transcript?.text ?? "");
  const reload = () => {
    setLoading(true);
    setRevision((value) => value + 1);
  };
  const ready = transcript?.state === "ready";
  const processing =
    (pending && !ready) || (transcript?.state === "processing" && !transcript.retryAllowed);
  return (
    <div
      className="grid min-w-0 gap-6 pt-3 pb-2 @2xl/transcript:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
      aria-busy={loading || pending}
    >
      <section className="min-w-0 space-y-3" aria-label={labels.audio}>
        <h4 className="text-sm font-medium">{labels.audio}</h4>
        {url && !denied && (
          // oxlint-disable-next-line jsx-a11y/media-has-caption -- The adjacent editable transcript is the untimed alternative.
          <audio
            key={url}
            controls
            preload="metadata"
            src={url}
            aria-label={labels.audio}
            className="w-full min-w-0"
            onError={() => setAudioError(true)}
          />
        )}
        {!denied && (
          <RefreshButton
            label={labels.loadAudio}
            loadingLabel={labels.loading}
            loading={audioLoading}
            error={audioError ? labels.audioError : undefined}
            errorLabel={labels.refreshError}
            onRetry={() => {
              setAudioLoading(true);
              setAudioError(false);
              setUrl(undefined);
              setAudioRevision((value) => value + 1);
            }}
          />
        )}
      </section>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={fieldId} className="text-sm font-medium">
            {labels.transcript}
          </label>
          <span aria-live="polite" className="text-xs text-muted-foreground">
            {processing ? (
              <LoadingBadge label={labels.processing} />
            ) : ready ? (
              dirty ? (
                labels.unsaved
              ) : saved ? (
                labels.saved
              ) : (
                labels.pendingReview
              )
            ) : null}
          </span>
        </div>
        <textarea
          id={fieldId}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setSaved(false);
          }}
          disabled={!ready || !canEdit || loading || pending || denied}
          rows={7}
          maxLength={64000}
          placeholder={labels.empty}
          className="block w-full min-w-0 rounded-lg border border-input bg-background p-3 text-base focus-visible:ring-2 focus-visible:ring-ring disabled:bg-muted/40 md:text-sm"
        />
        {error && (denied || dirty || !error.read) && (
          <ErrorBadge>{message(error.reason, labels)}</ErrorBadge>
        )}
        {transcript?.state === "failed" && !error && (
          <ErrorBadge>{message({ code: transcript.error }, labels)}</ErrorBadge>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {ready ? (
            <Button
              variant="primary"
              onClick={() => void run("save")}
              disabled={!canEdit || !dirty || !draft.trim() || loading || pending || denied}
            >
              {labels.save}
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={() => void run("transcribe")}
              disabled={
                !canEdit || transcript === undefined || processing || loading || pending || denied
              }
            >
              {transcript?.retryAllowed ? labels.retry : labels.transcribe}
            </Button>
          )}
          {!denied &&
            (dirty && !loading ? (
              error && (
                <Button variant="destructive" onClick={reload} disabled={loading || pending}>
                  {labels.discardAndReload}
                </Button>
              )
            ) : (
              <RefreshButton
                label={labels.refresh}
                loadingLabel={labels.loading}
                loading={loading}
                error={error?.read ? message(error.reason, labels) : undefined}
                errorLabel={labels.refreshError}
                disabled={pending}
                onRetry={reload}
                onRefresh={error && !error.read ? reload : undefined}
              />
            ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {!canEdit
            ? labels.readOnly
            : ready
              ? labels.review
              : transcript?.retryAllowed
                ? labels.retryNotice
                : labels.consent}
        </p>
      </div>
    </div>
  );
}
