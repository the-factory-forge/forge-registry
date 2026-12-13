import { useEffect, useMemo, useRef, useState } from "react";

import {
  DriveAudioTranscript,
  DriveTranscriptionError,
  type DriveTranscript,
  type DriveTranscriptionClient,
} from "@/components/connectors/drive-transcription";
import type { DriveClient, DriveEntry, DriveScope } from "@/components/plugins/drive/types";
import { createDriveMock } from "@/showroom/drive/drive-mock";
import { ProjectDocumentsPreview } from "@/showroom/drive/project-documents-preview";
import { ShowroomPreview } from "@/showroom/showroom-preview";

const project = { id: "audio-notes" };
const scope = { type: "project", id: project.id };
const examples = [
  {
    id: "51000000-0000-4000-8000-000000000001",
    name: "Site visit.wav",
    text: "The storage room floor is wet after heavy rain. Check the window seal before starting the drying work.",
  },
  {
    id: "51000000-0000-4000-8000-000000000002",
    name: "Follow-up.wav",
    text: "The floor is now dry. Arrange another moisture reading next week.",
  },
];
export function useDriveTranscriptionPreview({
  driveClient,
  readOnly = false,
  fail = false,
  configured = true,
}: {
  driveClient: DriveClient;
  readOnly?: boolean;
  fail?: boolean;
  configured?: boolean;
}) {
  const options = useRef({ fail, configured, readOnly });
  useEffect(() => {
    options.current = { fail, configured, readOnly };
  }, [fail, configured, readOnly]);
  const [transcripts] = useState(() => new Map<string, DriveTranscript>());
  const [client] = useState<DriveTranscriptionClient>(() => ({
    async get(source) {
      return structuredClone(transcripts.get(source.entryId) ?? null);
    },
    async transcribe(source) {
      if (options.current.readOnly) throw new DriveTranscriptionError("FORBIDDEN");
      if (!options.current.configured) throw new DriveTranscriptionError("NOT_CONFIGURED");
      const existing = transcripts.get(source.entryId);
      if (existing?.state === "ready") return structuredClone(existing);
      await new Promise((resolve) => setTimeout(resolve, 700));
      if (options.current.fail) throw new DriveTranscriptionError("FAILED");
      const value: DriveTranscript = {
        entryId: source.entryId,
        version: source.version,
        state: "ready",
        revision: 1,
        error: null,
        retryAllowed: false,
        text:
          examples.find((entry) => entry.id === source.entryId)?.text ??
          "This is an example transcript. The showroom does not process uploaded audio.",
      };
      transcripts.set(source.entryId, value);
      return structuredClone(value);
    },
    async save(source) {
      if (options.current.readOnly) throw new DriveTranscriptionError("FORBIDDEN");
      await new Promise((resolve) => setTimeout(resolve, 300));
      if (options.current.fail) throw new DriveTranscriptionError("FAILED");
      const previous = transcripts.get(source.entryId);
      if (!previous || previous.revision !== source.revision)
        throw new DriveTranscriptionError("STALE");
      const value = { ...previous, text: source.text.trim(), revision: previous.revision + 1 };
      transcripts.set(source.entryId, value);
      return structuredClone(value);
    },
  }));
  return (entry: DriveEntry, fileScope: DriveScope) =>
    entry.contentType.startsWith("audio/") ? (
      <DriveAudioTranscript
        source={{
          scope: fileScope,
          entryId: entry.id,
          version: entry.uploadedAt ?? entry.updatedAt,
        }}
        client={client}
        canEdit={!readOnly}
        labels={{
          consent:
            "Example transcription only. This preview does not send your audio to an AI provider.",
        }}
        getAudioUrl={async () =>
          (await driveClient.getDownload({ scope: fileScope, entryId: entry.id, preview: true }))
            .url
        }
      />
    ) : null;
}

export function DriveTranscriptionPreview() {
  const [fail, setFail] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [readOnly, setReadOnly] = useState(false);
  const [drive] = useState(() =>
    createDriveMock(
      examples.map((file) => ({
        ...file,
        scope,
        parentId: null,
        kind: "file",
        contentType: "audio/wav",
        size: 16044,
        state: "ready",
        updatedAt: "2026-12-11T09:00:00Z",
        url: "/showroom/transcription/sample.wav",
      })),
    ),
  );
  const driveClient = useMemo(
    () =>
      drive.client(
        [
          {
            scope,
            name: "Site visit",
            capabilities: {
              upload: !readOnly,
              createFolder: !readOnly,
              rename: !readOnly,
              delete: !readOnly,
              download: true,
            },
          },
        ],
        false,
        "ready",
      ),
    [drive, readOnly],
  );
  const renderFileContent = useDriveTranscriptionPreview({
    driveClient,
    readOnly,
    fail,
    configured,
  });
  useEffect(() => () => drive.dispose(), [drive]);
  return (
    <ShowroomPreview
      controls={
        <div className="space-y-4">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} />
            Simulate action failures
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={!configured}
              onChange={(e) => setConfigured(!e.target.checked)}
            />
            Provider not configured
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={readOnly}
              onChange={(e) => setReadOnly(e.target.checked)}
            />
            Read-only connection
          </label>
          <p className="text-sm text-muted-foreground">
            Example transcripts and a short test tone. No AI requests, credentials or production
            storage.
          </p>
          <details>
            <summary className="cursor-pointer font-medium">Adapters and installation</summary>
            <p className="mt-3 text-sm">
              Install @forge/drive-transcription and @forge/drive-transcription-server. Wire the
              existing Agents model connection, authorized Drive reads and the transcript table.
            </p>
          </details>
        </div>
      }
    >
      <ProjectDocumentsPreview
        project={project}
        client={driveClient}
        transferUpload={drive.transfer}
        baseHref="/connectors/drive-transcription"
        renderFileContent={renderFileContent}
      />
    </ShowroomPreview>
  );
}
