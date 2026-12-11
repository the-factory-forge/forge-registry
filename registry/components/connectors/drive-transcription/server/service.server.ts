import { randomUUID } from "node:crypto";

import { and, eq, lt, or } from "drizzle-orm";
import { z } from "zod";

import { driveTranscripts } from "@/components/connectors/drive-transcription/server/schema";
import {
  DriveTranscriptionError,
  transcriptionErrorCode,
  type DriveTranscript,
  type DriveTranscriptSource,
  type DriveTranscriptionClient,
  type DriveTranscriptionFailure,
} from "@/components/connectors/drive-transcription/types";
import { driveIdSchema, driveScopeSchema } from "@/components/plugins/drive/server/input";
import type { DriveEntry } from "@/components/plugins/drive/types";
import type { PluginDatabase } from "@/components/utils/database";

const sourceSchema = z.object({
  scope: driveScopeSchema,
  entryId: driveIdSchema,
  version: z.iso.datetime({ offset: true }),
});
const textSchema = z.string().trim().min(1).max(64_000);
const leaseMs = 240_000;
const maxBytes = 25_000_000;
export interface DriveTranscriptionOptions<Context> {
  db: PluginDatabase;
  /** Resolve a fresh session and authorize download for reads, and transcript writes for transcribe/save. Return the exact entry in this scope, or throw. Never infer authorization from the browser. */
  source(
    context: Context,
    input: DriveTranscriptSource,
    action: "read" | "transcribe" | "save",
  ): Promise<DriveEntry>;
  /** Reauthorize access and read bounded private bytes through Drive; do not fetch a browser-supplied URL. */
  readFile(
    context: Context,
    input: DriveTranscriptSource,
    limit: number,
    signal: AbortSignal,
  ): Promise<{ bytes: Uint8Array; contentType: string }>;
  /** Use createAgentsModelConnection(...).transcribeAudio; no credentials reach this client's browser. */
  transcribe(file: { bytes: Uint8Array; name: string; contentType: string }): Promise<string>;
}
function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new DriveTranscriptionError("INVALID");
  return result.data;
}
const identity = (source: DriveTranscriptSource) =>
  and(
    eq(driveTranscripts.entryId, source.entryId),
    eq(driveTranscripts.sourceVersion, new Date(source.version)),
  );
function view(row: typeof driveTranscripts.$inferSelect): DriveTranscript {
  return {
    entryId: row.entryId,
    version: row.sourceVersion.toISOString(),
    state: row.state,
    text: row.text,
    revision: row.revision,
    error: row.error,
    retryAllowed:
      row.state === "failed" ||
      (row.state === "processing" && row.startedAt.getTime() < Date.now() - leaseMs),
  };
}
const failures: DriveTranscriptionFailure[] = [
  "NOT_CONFIGURED",
  "UNSUPPORTED",
  "LIMIT",
  "CONVERTER",
  "FAILED",
];

/** Durable claims suppress duplicate paid calls across instances; retries are always explicit. */
export function createDriveTranscription<Context>(options: DriveTranscriptionOptions<Context>) {
  const { db } = options;
  async function authorize(
    context: Context,
    input: DriveTranscriptSource,
    action: "read" | "transcribe" | "save",
  ) {
    const entry = await options.source(context, input, action);
    if (entry.id !== input.entryId || entry.kind !== "file" || entry.state !== "ready")
      throw new DriveTranscriptionError("NOT_FOUND");
    if (
      new Date(entry.uploadedAt ?? entry.updatedAt).getTime() !== new Date(input.version).getTime()
    )
      throw new DriveTranscriptionError("STALE");
    if (!entry.contentType.startsWith("audio/")) throw new DriveTranscriptionError("UNSUPPORTED");
    return entry;
  }
  async function cached(input: DriveTranscriptSource) {
    const [row] = await db.select().from(driveTranscripts).where(identity(input));
    return row ? view(row) : null;
  }
  return {
    client(context: Context): DriveTranscriptionClient {
      return {
        async get(raw) {
          const input = parse(sourceSchema, raw);
          await authorize(context, input, "read");
          return cached(input);
        },
        async save(raw) {
          const input = parse(
            sourceSchema.extend({ revision: z.number().int().min(1), text: textSchema }),
            raw,
          );
          await authorize(context, input, "save");
          const [row] = await db
            .update(driveTranscripts)
            .set({ text: input.text, revision: input.revision + 1 })
            .where(
              and(
                identity(input),
                eq(driveTranscripts.state, "ready"),
                eq(driveTranscripts.revision, input.revision),
              ),
            )
            .returning();
          if (!row) throw new DriveTranscriptionError("STALE");
          await authorize(context, input, "read");
          return view(row);
        },
        async transcribe(raw) {
          const input = parse(sourceSchema.extend({ retry: z.boolean().optional() }), raw);
          const entry = await authorize(context, input, "transcribe");
          const previous = await cached(input);
          if (previous && !(input.retry && previous.retryAllowed)) return previous;
          if (entry.size <= 0 || entry.size > maxBytes) throw new DriveTranscriptionError("LIMIT");
          const claim = {
            entryId: input.entryId,
            sourceVersion: new Date(input.version),
            state: "processing" as const,
            startedAt: new Date(),
            attemptId: randomUUID(),
            error: null,
          };
          let [reserved] = await db
            .insert(driveTranscripts)
            .values(claim)
            .onConflictDoNothing()
            .returning();
          if (!reserved && input.retry) {
            [reserved] = await db
              .update(driveTranscripts)
              .set(claim)
              .where(
                and(
                  identity(input),
                  or(
                    eq(driveTranscripts.state, "failed"),
                    and(
                      eq(driveTranscripts.state, "processing"),
                      lt(driveTranscripts.startedAt, new Date(Date.now() - leaseMs)),
                    ),
                  ),
                ),
              )
              .returning();
          }
          if (!reserved) {
            await authorize(context, input, "read");
            const current = await cached(input);
            if (!current) throw new DriveTranscriptionError("STALE");
            return current;
          }
          const attempt = and(
            identity(input),
            eq(driveTranscripts.attemptId, claim.attemptId),
            eq(driveTranscripts.state, "processing"),
          );
          try {
            const signal = AbortSignal.timeout(60_000);
            const file = await options.readFile(context, input, maxBytes, signal);
            signal.throwIfAborted();
            if (!file.bytes.length || file.bytes.length > maxBytes)
              throw new DriveTranscriptionError("LIMIT");
            if (!file.contentType.startsWith("audio/"))
              throw new DriveTranscriptionError("UNSUPPORTED");
            await authorize(context, input, "transcribe");
            const [active] = await db
              .select({ attemptId: driveTranscripts.attemptId })
              .from(driveTranscripts)
              .where(attempt);
            if (!active) throw new DriveTranscriptionError("STALE");
            const text = parse(textSchema, await options.transcribe({ ...file, name: entry.name }));
            await authorize(context, input, "transcribe");
            const [row] = await db
              .update(driveTranscripts)
              .set({ state: "ready", text, revision: 1, error: null })
              .where(attempt)
              .returning();
            if (!row) throw new DriveTranscriptionError("STALE");
            return view(row);
          } catch (reason) {
            const code = transcriptionErrorCode(reason);
            const failure = failures.find((value) => value === code) ?? "FAILED";
            await db
              .update(driveTranscripts)
              .set({ state: "failed", error: failure })
              .where(attempt);
            // Do not return private text or provider diagnostics after permission/source changes.
            await authorize(context, input, "read");
            if (code === "STALE") throw new DriveTranscriptionError("STALE");
            const current = await cached(input);
            if (!current) throw new DriveTranscriptionError("STALE");
            return current;
          }
        },
      };
    },
  };
}
