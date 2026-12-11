import { z } from "zod";

import {
  AgentAudioError,
  normalizeDeepSeekAudio,
} from "@/components/plugins/agents/server/audio-normalization.server";
import type { ModelConnection } from "@/components/plugins/agents/server/models.server";
import { AgentsError } from "@/components/plugins/agents/types";

export interface AgentAudioFile {
  name: string;
  contentType: string;
  bytes: Uint8Array;
}
/** Private bytes only: no signed URLs, reports, prompts or automatic provider fallback. */
export async function transcribeAgentAudio(
  connection: ModelConnection,
  file: AgentAudioFile,
  converterPath?: string,
) {
  if (!file.bytes.length || file.bytes.length > 25_000_000) throw new AgentAudioError("LIMIT");
  if (!file.contentType.startsWith("audio/") || connection.provider === "anthropic")
    throw new AgentAudioError("UNSUPPORTED");
  const signal = AbortSignal.timeout(120_000);
  const body = new FormData();
  const deepseek = connection.provider === "deepseek";
  if (!deepseek) body.set("model", "gpt-transcribe");
  body.set(
    "file",
    deepseek
      ? await normalizeDeepSeekAudio(file.bytes, signal, converterPath)
      : new File([new Uint8Array(file.bytes)], file.name, { type: file.contentType }),
  );
  signal.throwIfAborted();
  try {
    const response = await fetch(
      deepseek
        ? "https://api.deepseek.com/v1/tools/asr"
        : "https://api.openai.com/v1/audio/transcriptions",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${connection.token}` },
        body,
        signal,
        redirect: "error",
      },
    );
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new AgentsError("RUNTIME");
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 1_000_000) throw new AgentAudioError("LIMIT");
        chunks.push(value);
      }
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
    return z
      .object({ text: z.string().trim().min(1).max(64_000) })
      .parse(JSON.parse(Buffer.concat(chunks).toString("utf8"))).text;
  } catch (error) {
    throw error instanceof AgentAudioError ? error : new AgentsError("RUNTIME");
  }
}
