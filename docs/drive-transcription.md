# Drive audio transcription

Install `@forge/drive-transcription` for `DriveAudioTranscript` and
`@forge/drive-transcription-server` for the durable service and schema. This
optional connector joins Drive files to the website provider configured in
Agents. Drive and Projects do not depend on it; the existing `agents-drive`
picker and tools remain unchanged.

The common use case is listening to a private audio note, requesting its
transcription, reviewing/correcting the text and reopening it later. Opening or
playing a file never calls an AI provider. Reports, chapters, approval and
insertion rules belong to the host. No automatic synchronization into a report
is supplied. The [showroom](/connectors/drive-transcription) uses example text and
a one-second test tone; it never calls a provider, even for uploaded files.
The Projects–Drive and Projects Documents previews expose the same disclosure
on each audio file, including newly recorded/uploaded notes. **Audio note** creates
a recording; **Audio and text** opens its player and text in place.

## Browser composition

Use `ProjectDocuments.renderFileContent` to add the installed capability without
adding a reverse dependency to Projects–Drive. The same component can be mounted
beside any authorized Drive file. Its Registry outline button stays beside Download while the panel opens below
the actions. Closing it retains unsaved edits. The audio and
editable text sit side by side when its container has enough room, otherwise stack.

```tsx
<ProjectDocuments
  {...documentsProps}
  renderFileContent={(entry, scope) =>
    entry.contentType.startsWith("audio/") ? (
      <DriveAudioTranscript
        source={{ scope, entryId: entry.id, version: entry.uploadedAt ?? entry.updatedAt }}
        client={transcriptClient}
        canEdit={canEditTranscripts}
        getAudioUrl={async () =>
          (await driveClient.getDownload({ scope, entryId: entry.id, preview: true })).url
        }
      />
    ) : null
  }
/>
```

All labels have English defaults and accept translated overrides. Supply a stable
client bound to the authenticated viewer; replace its identity on sign-out or
permission-context changes. File/version/client replacement clears previous
content and ignores departed requests. Closing a file retains unsaved text while
mounted. Changing routes, reloading or replacing a source can discard unsaved
edits; hosts with navigation guards should include this editor in their policy.
Save is disabled while unchanged, blank or pending. Failed saves retain the draft;
a stale revision offers an explicit **Discard edits and reload** action. Losing
file access clears private text and media. Audio link expiry has a separate reload.

`canEdit` defaults to false and only controls presentation. Server authorization
is always required, including for cached transcripts and provider requests.

## Server and persistence

The server companion requires a Node.js runtime and Node types in the host
TypeScript configuration (`types: ["node", ...]` when types are explicit).
Compose `driveTranscripts` with the existing Drive tables in the site's Drizzle
schema. Generate and review the additive migration through the host's normal
process. Installation never migrates or copies existing SiniGest report caches.
Audio remains in its existing S3 Drive object; transcript text, revision, processing
claim and sanitized failure code live in PostgreSQL. Permanent deletion of a
Drive entry cascades its transcript rows; trash retains them but source access
must reject trashed files.

```ts
const model = createAgentsModelConnection(existingAgentsConnectionOptions);
const transcripts = createDriveTranscription({
  db,
  source: async (context, input, action) => {
    // Host adapter: fresh session, exact scope/file, download permission;
    // transcribe/save additionally require permission to change the transcript.
    return requireAudioSource(context, input, action);
  },
  readFile: async (context, input, maxBytes, signal) => {
    await requireAudioSource(context, input, "read");
    signal.throwIfAborted();
    const file = await driveStorage.readTrustedFile(input.scope, input.entryId, maxBytes);
    signal.throwIfAborted();
    return file;
  },
  transcribe: (file) => model.transcribeAudio(file),
});
// Authenticated host transport only:
const transcriptClient = transcripts.client(context);
```

`requireAudioSource` above is an explicit host adapter, not a Registry export.
It must resolve the exact ready file in the supplied scope, reject inaccessible
ancestors/trash and enforce download plus per-action mutation permissions. Never
authorize from `canEdit`, a browser-supplied project name or an entry ID alone.
The storage companion's `readTrustedFile` is server-only and does not perform
user authorization. Do not expose it directly or fetch arbitrary browser URLs.
Protect host mutations using the site's session/CSRF transport and apply normal
per-user request/concurrency limits before provider calls.

The source version is `uploadedAt`, falling back to `updatedAt` for legacy entries.
Drive's stored bytes are immutable for a ready entry. Ordinary renames preserve
`uploadedAt` and the transcript. Hosts replacing bytes outside Drive must issue
a new entry or advance their authoritative upload version. Legacy entries without
an upload timestamp may require retranscription after metadata changes.

Only one database claim per file/version can start extraction. Other requests
read processing state; successful cached text is reused even when retry is
requested. Provider failures never retry automatically. An explicit retry may
reclaim failed or four-minute-expired work. Attempt IDs prevent late workers from
overwriting a newer result; a replaced claim cannot start a late provider call.
File reads must be bounded by 25 MB and honor the supplied 60-second deadline;
the Agents adapter bounds conversion plus the provider request to 120 seconds.
A provider timeout cannot prove that no charge occurred. Retrying may incur
another charge, as the UI explains. Corrected text uses an atomic revision check.

## Configured provider

The server-only `createAgentsModelConnection(...).transcribeAudio(file)` reuses
the encrypted provider key already managed by Agents. It does not create a chat,
return credentials, or silently switch providers. The selected chat model remains
unchanged; speech uses that provider's dedicated transcription endpoint:

- OpenAI: [`/v1/audio/transcriptions`](https://developers.openai.com/api/docs/guides/speech-to-text),
  model `gpt-transcribe`, up to 25 MB in this connector.
- DeepSeek: [`/v1/tools/asr`](https://api-docs.deepseek.com/guides/asr/), with
  conversion to mono 16-bit PCM WAV, at most 120 seconds. Install `ffmpeg` in the
  server runtime, or supply its executable path through
  `AgentsConnectionOptions.audioConverterPath`. The child receives no app secrets,
  rejects remote input protocols and removes its temporary files on completion.
- Other configured providers: explicit unsupported error. No alternate key or
  paid fallback is used.

These protocols were checked against the provider documentation on 2026-12-11.
The showroom and normal automated suites use mocks. A focused local browser check
on 2026-12-11 reused the existing encrypted DeepSeek connection from Agents. It
uploaded a 10-second French WebM to an isolated private S3-compatible store,
loaded its audio player, transcribed it through real FFmpeg and DeepSeek, saved a correction
and reopened it after a reload. One provider call was made; the corrected cached
read made none. The temporary schema and object store were removed, and Agents
settings were unchanged. This validates that local composition; production S3
and consumer deployment still require their own host verification.

## Adoption boundaries

SiniGest can later reuse this editor/service while keeping report insertion,
source-use tracking and report validity in its own code. Its existing
`workflow_report_source_transcript` rows require a reviewed migration or adapter;
do not drop them during adoption. No SiniGest or Template source is changed here.
The template does not install this optional capability by default. Other Drive
consumers remain unaffected until they install and wire the connector.

The connector does not automatically publish MCP tools. A host may expose the
same service through its authorized Agents operation, retaining its normal
proposal/approval policy for writes and explicit consent for paid extraction.
