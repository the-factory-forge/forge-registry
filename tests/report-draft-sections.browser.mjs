import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";

await test("Report sections show their content state and keep recorded notes while navigating", async (t) => {
  const browser = await chromium.launch({
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ permissions: ["microphone"] });
  await page.addInitScript(() => {
    const getStream = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await getStream(constraints);
      window.reportAudioTrack = stream.getAudioTracks()[0];
      if (window.holdReportPermission) {
        await new Promise((resolve) => {
          window.releaseReportPermission = resolve;
        });
      }
      return stream;
    };
  });
  await page.goto(base + "/workflow-steps");
  const report = page.getByRole("figure", { name: "Reports", exact: true });
  const sections = report.getByRole("group", { name: "Report sections" });
  const overview = sections.getByRole("button", { name: "1 Overview", exact: true });
  const findings = sections.getByRole("button", { name: "2 Findings", exact: true });
  await overview.getByRole("img", { name: "Empty" }).waitFor();
  await report
    .getByRole("textbox", { name: "Overview", exact: true })
    .fill("Reviewed the handover.");
  await overview.getByRole("img", { name: "Has text" }).waitFor();
  await findings.click();
  assert.equal(await findings.getAttribute("aria-pressed"), "true");
  await findings.getByRole("img", { name: "Empty" }).waitFor();

  const summary = report.locator("summary").filter({ hasText: "Audio notes" });
  await summary.click();
  await report.getByRole("button", { name: "Record audio" }).click();
  await report
    .getByRole("timer")
    .filter({ hasText: /0:0[1-9]/ })
    .waitFor();
  await report.getByRole("button", { name: "Stop", exact: true }).click();
  await report.getByLabel("Audio note name").fill("Meeting");
  await report.getByRole("button", { name: "Add note" }).click();
  await summary.getByText("1", { exact: true }).waitFor();
  const player = report.locator("audio[controls]").filter({ visible: true });
  assert.equal(
    await player.evaluate(async (audio) => {
      await audio.play();
      const playing = !audio.paused;
      audio.pause();
      return playing;
    }),
    true,
  );

  await report
    .getByRole("region", { name: "Draft" })
    .getByRole("button", { name: "Continue" })
    .click();
  await report.getByRole("region", { name: "Versions" }).waitFor();
  await report
    .locator("summary")
    .filter({ has: page.getByText("Draft", { exact: true }) })
    .click();
  await overview.click();
  await overview.getByRole("img", { name: "Has text" }).waitFor();
  await player.waitFor();
  assert.match(await player.getAttribute("aria-label"), /^Meeting\.(webm|ogg|m4a)$/);

  const draftSummary = report
    .locator("summary")
    .filter({ has: page.getByText("Draft", { exact: true }) });
  const record = report.getByRole("button", { name: "Record audio" });
  await record.click();
  await report.getByRole("button", { name: "Stop", exact: true }).waitFor();
  await draftSummary.click();
  await page.waitForFunction(() => window.reportAudioTrack?.readyState === "ended");
  await draftSummary.click();
  await player.waitFor();

  await page.evaluate(() => {
    window.holdReportPermission = true;
  });
  await record.click();
  await page.waitForFunction(() => !!window.releaseReportPermission);
  await summary.click();
  await report
    .getByText("Waiting for microphone access…", { exact: true })
    .waitFor({ state: "detached" });
  await page.evaluate(() => window.releaseReportPermission());
  await page.waitForFunction(() => window.reportAudioTrack?.readyState === "ended");
});

await test("French audio notes accept a local file on mobile without microphone capture", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.addInitScript(() =>
    Object.defineProperty(window, "MediaRecorder", { value: undefined }),
  );
  await page.goto(base + "/workflow-steps?lang=fr");
  const summary = page.locator("summary").filter({ hasText: "Notes audio" });
  await summary.click();
  await page.getByRole("button", { name: "Enregistrer une note" }).click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Vous pouvez choisir un fichier audio" })
    .waitFor();
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choisir un fichier audio" }).click();
  // Valid 8 kHz, 8-bit mono WAV with a short silent sample.
  const header = Buffer.from(
    "524946462c00000057415645666d74201000000001000100401f0000401f0000010008006461746108000000",
    "hex",
  );
  await (
    await choosing
  ).setFiles({
    name: "visite.wav",
    mimeType: "audio/wav",
    buffer: Buffer.concat([header, Buffer.alloc(8, 128)]),
  });
  await summary.getByText("1", { exact: true }).waitFor();
  const player = page.getByLabel("visite.wav", { exact: true });
  assert.match(await player.getAttribute("src"), /^blob:/);
  await summary.click();
  await summary.click();
  await player.waitFor();
});
