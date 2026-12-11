import type { DriveScope } from "@/components/plugins/drive/types";

export interface DriveTranscriptSource {
  scope: DriveScope;
  entryId: string;
  /** The authorized Drive entry's uploadedAt (updatedAt for legacy entries), not its name or URL. */
  version: string;
}
export type DriveTranscriptionFailure =
  | "NOT_CONFIGURED"
  | "UNSUPPORTED"
  | "LIMIT"
  | "CONVERTER"
  | "FAILED";
export interface DriveTranscript {
  entryId: string;
  version: string;
  state: "processing" | "ready" | "failed";
  text: string | null;
  revision: number;
  error: DriveTranscriptionFailure | null;
  retryAllowed: boolean;
}
export interface DriveTranscriptionClient {
  get(input: DriveTranscriptSource & { signal?: AbortSignal }): Promise<DriveTranscript | null>;
  transcribe(input: DriveTranscriptSource & { retry?: boolean }): Promise<DriveTranscript>;
  save(input: DriveTranscriptSource & { revision: number; text: string }): Promise<DriveTranscript>;
}
export class DriveTranscriptionError extends Error {
  readonly code: DriveTranscriptionFailure | "INVALID" | "FORBIDDEN" | "NOT_FOUND" | "STALE";
  constructor(code: DriveTranscriptionFailure | "INVALID" | "FORBIDDEN" | "NOT_FOUND" | "STALE") {
    super(code);
    this.code = code;
  }
}

export function transcriptionErrorCode(error: unknown): string | undefined {
  return error && typeof error === "object" && "code" in error && typeof error.code === "string"
    ? error.code
    : undefined;
}
