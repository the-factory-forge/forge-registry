import "./drive-storage/register.mjs";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const { createAgentsModelConnection } =
  await import("../registry/components/plugins/agents/server/connection.server.ts");
const { transcribeAgentAudio } =
  await import("../registry/components/plugins/agents/server/audio.server.ts");
const { normalizeDeepSeekAudio } =
  await import("../registry/components/plugins/agents/server/audio-normalization.server.ts");
const audio = {
  bytes: new Uint8Array([1, 2, 3]),
  name: "note.webm",
  contentType: "audio/webm;codecs=opus",
};

void test("audio uses the encrypted Agents provider, fixed ASR endpoint and no chat conversation", async (t) => {
  let stored = null,
    calls = 0;
  const connection = createAgentsModelConnection({
    store: {
      get: async () => stored,
      set: async (value) => {
        stored = value;
      },
      remove: async () => {
        stored = null;
      },
    },
    encryptionKey: randomBytes(32),
    authorize: async (actor) => actor === "admin",
  });
  await assert.rejects(connection.transcribeAudio(audio), { code: "NOT_CONFIGURED" });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls++;
    if (url.endsWith("/models")) return Response.json({ data: [{ id: "chat-model" }] });
    assert.equal(url, "https://api.openai.com/v1/audio/transcriptions");
    assert.equal(options.headers.Authorization, "Bearer provider-secret");
    assert.equal(options.redirect, "error");
    assert.equal(options.body.get("model"), "gpt-transcribe");
    assert.deepEqual([...new Uint8Array(await options.body.get("file").arrayBuffer())], [1, 2, 3]);
    assert.equal(options.body.get("prompt"), null);
    return Response.json({ text: "  Humidité constatée.  " });
  });
  await connection
    .client("admin")
    .save({ provider: "openai", model: "chat-model", token: "provider-secret" });
  assert.ok(!JSON.stringify(stored).includes("provider-secret"));
  assert.deepEqual(await connection.client("admin").get(), {
    provider: "openai",
    model: "chat-model",
  });
  assert.equal(await connection.transcribeAudio(audio), "Humidité constatée.");
  assert.equal(calls, 2);
  await assert.rejects(connection.client("staff").get(), { code: "FORBIDDEN" });
  await connection.client("admin").remove();
  await assert.rejects(connection.transcribeAudio(audio), { code: "NOT_CONFIGURED" });
});

void test("audio validation and unsupported providers never send a request", async (t) => {
  t.mock.method(globalThis, "fetch", () => {
    throw new Error("unexpected network");
  });
  const conn = { provider: "anthropic", model: "example", token: "secret" };
  await assert.rejects(transcribeAgentAudio(conn, audio), { code: "UNSUPPORTED" });
  await assert.rejects(
    transcribeAgentAudio({ ...conn, provider: "openai" }, { ...audio, contentType: "text/html" }),
    { code: "UNSUPPORTED" },
  );
  await assert.rejects(transcribeAgentAudio(conn, { ...audio, bytes: new Uint8Array(0) }), {
    code: "LIMIT",
  });
  await assert.rejects(
    transcribeAgentAudio(conn, { ...audio, bytes: new Uint8Array(25_000_001) }),
    { code: "LIMIT" },
  );
});

void test("provider errors are sanitized, bounded and never retried automatically", async (t) => {
  let calls = 0;
  const conn = { provider: "openai", model: "example", token: "secret" };
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return new Response("secret upstream diagnostic", { status: 503 });
  });
  await assert.rejects(transcribeAgentAudio(conn, audio), { code: "RUNTIME" });
  assert.equal(calls, 1);
  t.mock.method(globalThis, "fetch", async () => Response.json({ text: "" }));
  await assert.rejects(transcribeAgentAudio(conn, audio), { code: "RUNTIME" });
  t.mock.method(globalThis, "fetch", async () => new Response("a".repeat(1_000_001)));
  await assert.rejects(transcribeAgentAudio(conn, audio), { code: "LIMIT" });
});

void test("DeepSeek normalization bounds PCM, creates a real WAV and isolates converter credentials", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "forge-transcription-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const converter = join(dir, "converter");
  await writeFile(
    converter,
    "#!/usr/bin/env node\nif(process.env.FORGE_AUDIO_TEST_SECRET)process.exit(3);process.stdout.write(Buffer.alloc(320));\n",
    { mode: 0o700 },
  );
  const previous = process.env.FORGE_AUDIO_TEST_SECRET;
  process.env.FORGE_AUDIO_TEST_SECRET = "secret";
  t.after(() => {
    if (previous === undefined) delete process.env.FORGE_AUDIO_TEST_SECRET;
    else process.env.FORGE_AUDIO_TEST_SECRET = previous;
  });
  const file = await normalizeDeepSeekAudio(audio.bytes, AbortSignal.timeout(30000), converter);
  const bytes = Buffer.from(await file.arrayBuffer());
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.toString("ascii", 8, 12), "WAVE");
  assert.equal(bytes.readUInt32LE(24), 16000);
  assert.equal(bytes.length, 364);
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.deepseek.com/v1/tools/asr");
    assert.equal(options.body.get("file").type, "audio/wav");
    assert.equal(options.body.get("model"), null);
    return Response.json({ text: "A separate transcript." });
  });
  assert.equal(
    await transcribeAgentAudio(
      { provider: "deepseek", model: "example", token: "secret" },
      audio,
      converter,
    ),
    "A separate transcript.",
  );
  await writeFile(
    converter,
    "#!/usr/bin/env node\nprocess.stdout.write(Buffer.alloc(3840002));\n",
    { mode: 0o700 },
  );
  await assert.rejects(normalizeDeepSeekAudio(audio.bytes, AbortSignal.timeout(30000), converter), {
    code: "LIMIT",
  });
  await assert.rejects(
    normalizeDeepSeekAudio(audio.bytes, AbortSignal.timeout(30000), join(dir, "missing")),
    { code: "CONVERTER" },
  );
});
