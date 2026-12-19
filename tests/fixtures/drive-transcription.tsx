import { useState } from "react";
import { createRoot } from "react-dom/client";

import {
  DriveAudioTranscript,
  DriveTranscriptionError,
  type DriveTranscript,
  type DriveTranscriptionClient,
} from "@/components/connectors/drive-transcription";

import "../../src/styles/globals.css";
const reads: { resolve(value: DriveTranscript | null): void; reject(): void }[] = [];
declare global {
  interface Window {
    transcriptTestReads: typeof reads;
  }
}
window.transcriptTestReads = reads;
const client: DriveTranscriptionClient = {
  get: () =>
    new Promise((resolve, reject) =>
      reads.push({ resolve, reject: () => reject(new Error("Read failed")) }),
    ),
  transcribe: async () => {
    throw new Error("No paid call expected");
  },
  save: async () => {
    throw new Error("No save expected");
  },
};
function Fixture() {
  const [id, setId] = useState("one");
  return (
    <main>
      <button onClick={() => setId("two")}>Switch audio</button>
      <DriveAudioTranscript
        source={{
          scope: { type: "project", id: "alpha" },
          entryId: id,
          version: "2026-12-11T09:00:00Z",
        }}
        client={client}
        canEdit
        getAudioUrl={async () => {
          if (new URLSearchParams(location.search).has("denied"))
            throw new DriveTranscriptionError("FORBIDDEN");
          return new URL("/showroom/transcription/sample.wav", location.href).href;
        }}
      />
    </main>
  );
}
createRoot(document.getElementById("factory-test-root")!).render(<Fixture />);
