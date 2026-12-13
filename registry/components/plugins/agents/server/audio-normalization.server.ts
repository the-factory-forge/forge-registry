import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
const sampleRate = 16_000;
const maxPcmBytes = 120 * sampleRate * 2;

export class AgentAudioError extends Error {
  readonly code: "LIMIT" | "UNSUPPORTED" | "CONVERTER";
  constructor(code: "LIMIT" | "UNSUPPORTED" | "CONVERTER") {
    super(code);
    this.code = code;
  }
}

/** Decode browser recordings; never disguise WebM/MP4 bytes as a supported WAV. */
export async function normalizeDeepSeekAudio(
  bytes: Uint8Array,
  signal: AbortSignal,
  converterPath = "ffmpeg",
) {
  const directory = await mkdtemp(join(tmpdir(), "forge-agent-audio-"));
  try {
    const input = join(directory, "input.audio");
    await writeFile(input, bytes, { mode: 0o600 });
    const { stdout: pcm } = await exec(
      converterPath,
      [
        "-nostdin",
        "-hide_banner",
        "-loglevel",
        "error",
        "-threads",
        "1",
        "-protocol_whitelist",
        "file,pipe",
        "-format_whitelist",
        "matroska,webm,mov,mp4,m4a,3gp,3g2,mj2,wav,ogg,mp3,flac,aac",
        "-i",
        input,
        "-map",
        "0:a:0",
        "-vn",
        "-sn",
        "-dn",
        // One extra millisecond detects an overlong recording without transcribing a truncated note.
        "-t",
        "120.001",
        "-ac",
        "1",
        "-ar",
        String(sampleRate),
        "-c:a",
        "pcm_s16le",
        "-f",
        "s16le",
        "pipe:1",
      ],
      {
        encoding: "buffer",
        timeout: 30_000,
        killSignal: "SIGKILL",
        signal,
        maxBuffer: 4_000_000,
        // The converter receives no application keys or database credentials.
        env: {
          PATH: process.env.PATH,
          TMPDIR: directory,
          LANG: "C.UTF-8",
        },
      },
    );
    if (pcm.length > maxPcmBytes) throw new AgentAudioError("LIMIT");
    if (!pcm.length || pcm.length % 2) throw new AgentAudioError("CONVERTER");
    const header = Buffer.alloc(44);
    header.write("RIFF", 0);
    header.writeUInt32LE(36 + pcm.length, 4);
    header.write("WAVEfmt ", 8);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(1, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(sampleRate * 2, 28);
    header.writeUInt16LE(2, 32);
    header.writeUInt16LE(16, 34);
    header.write("data", 36);
    header.writeUInt32LE(pcm.length, 40);
    return new File([header, new Uint8Array(pcm)], "recording.wav", { type: "audio/wav" });
  } catch (error) {
    throw error instanceof AgentAudioError ? error : new AgentAudioError("CONVERTER");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
