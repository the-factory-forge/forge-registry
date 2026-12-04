"use client";

import { useEffect, useRef, useState } from "react";

import { AttachmentAction } from "@/components/attachment-action";
import { Button } from "@/components/buttons";
import { inputClass } from "@/components/plugins/customers/ui";
import { validName } from "@/components/plugins/drive/utils";
import { ErrorBadge } from "@/components/status";

export const audioNoteLabels = {
  audio: "Audio note",
  duration: "Maximum duration: 1 minute.",
  requesting: "Waiting for microphone access…",
  recording: "Recording…",
  stop: "Stop",
  listen: "Listen to audio note",
  name: "Audio note name",
  unsupported: "This browser cannot record audio. You can upload an audio file instead.",
  microphoneError: "Could not record audio. Check microphone access and try again.",
};

// Each attempt owns its stream, including permission requests that resolve after cancellation.
function release(recorder: MediaRecorder) {
  recorder.ondataavailable = null;
  recorder.onstop = null;
  recorder.onerror = null;
  if (recorder.state !== "inactive") recorder.stop();
  recorder.stream.getTracks().forEach((track) => track.stop());
}

export function AudioNote({
  labels,
  onSave,
}: {
  labels: typeof audioNoteLabels & { save: string; cancel: string; nameHint: string };
  onSave: (file: File) => void;
}) {
  const [phase, setPhase] = useState<"idle" | "requesting" | "recording">("idle");
  const [error, setError] = useState("");
  const [clip, setClip] = useState<{ blob: Blob; url: string }>();
  const [name, setName] = useState("");
  const [seconds, setSeconds] = useState(0);
  const attempt = useRef(0);
  const active = useRef<MediaRecorder | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function reset() {
    attempt.current++;
    clearTimeout(timeout.current);
    if (active.current) release(active.current);
    active.current = null;
  }
  useEffect(() => reset, []);
  useEffect(() => {
    if (phase !== "recording") return;
    const started = Date.now();
    const timer = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [phase]);
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url);
    },
    [clip],
  );
  function discard() {
    reset();
    setClip(undefined);
    setError("");
    setPhase("idle");
  }
  async function start() {
    if (phase !== "idle" || active.current) return;
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError(labels.unsupported);
      return;
    }
    const id = ++attempt.current;
    setPhase("requesting");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (attempt.current !== id) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find(
        (type) => MediaRecorder.isTypeSupported(type),
      );
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      active.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      recorder.onerror = () => {
        discard();
        setError(labels.microphoneError);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, {
          type: (recorder.mimeType || chunks[0]?.type || "audio/webm").split(";")[0],
        });
        reset();
        setPhase("idle");
        if (!blob.size) {
          setError(labels.microphoneError);
          return;
        }
        setClip({ blob, url: URL.createObjectURL(blob) });
        setName(`${labels.audio} ${new Date().toISOString().replaceAll(":", "-")}`);
      };
      recorder.start();
      setSeconds(0);
      setPhase("recording");
      timeout.current = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 60_000);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      if (attempt.current !== id) return;
      discard();
      setError(labels.microphoneError);
    }
  }
  return (
    <div className="min-w-0 space-y-3">
      {clip ? (
        <form
          className="space-y-3 rounded-xl border border-border p-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return;
            const ext = clip.blob.type.includes("mp4")
              ? "m4a"
              : clip.blob.type.includes("ogg")
                ? "ogg"
                : "webm";
            let filename: string;
            try {
              filename = validName(`${name.trim()}.${ext}`);
            } catch {
              setError(labels.nameHint);
              return;
            }
            onSave(new File([clip.blob], filename, { type: clip.blob.type }));
            discard();
          }}
        >
          {/* The private draft is available for review before attaching it. */}
          {/* oxlint-disable-next-line jsx-a11y/media-has-caption */}
          <audio controls src={clip.url} aria-label={labels.listen} className="w-full" />
          <label className="block space-y-1 text-sm">
            {labels.name} <span aria-hidden="true">*</span>
            <input
              className={inputClass}
              value={name}
              required
              maxLength={180}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <div className="flex gap-2">
            <Button type="submit" disabled={!name.trim()}>
              {labels.save}
            </Button>
            <Button onClick={discard}>{labels.cancel}</Button>
          </div>
        </form>
      ) : phase === "idle" ? (
        <AttachmentAction
          kind="audio"
          label={labels.audio}
          description={labels.duration}
          onClick={() => void start()}
        />
      ) : (
        <div className="space-y-3 rounded-xl border border-border p-4">
          <output className="block text-sm">
            {phase === "recording" ? labels.recording : labels.requesting}
          </output>
          {phase === "recording" && (
            <span role="timer" className="text-sm tabular-nums">
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
            </span>
          )}
          <div className="flex gap-2">
            {phase === "recording" && (
              <Button
                onClick={() => {
                  if (active.current?.state === "recording") active.current.stop();
                }}
              >
                {labels.stop}
              </Button>
            )}
            <Button onClick={discard}>{labels.cancel}</Button>
          </div>
        </div>
      )}
      {error && <ErrorBadge>{error}</ErrorBadge>}
    </div>
  );
}
