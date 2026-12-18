import assert from "node:assert/strict";
import { after, before, suite, test } from "node:test";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";

import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";
await suite("Drive audio transcription", async () => {
  let browser, fixtureServer, fixtureBase;
  before(async () => {
    fixtureServer = await createServer({
      configFile: false,
      plugins: [react(), tailwindcss()],
      resolve: { tsconfigPaths: true },
      server: { host: "127.0.0.1", port: 0 },
    });
    await fixtureServer.listen();
    fixtureBase = fixtureServer.resolvedUrls.local[0];
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
    await fixtureServer?.close();
  });
  async function open(t, width = 1440) {
    const context = await browser.newContext({ viewport: { width, height: 1100 } });
    t.after(() => context.close());
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    t.after(() => assert.deepEqual(errors, []));
    await page.goto(base + "/connectors/drive-transcription?view=list");
    await page.getByText("Site visit.wav", { exact: true }).waitFor();
    return page;
  }
  const entries = (page) => page.locator('[data-slot="drive-audio-transcript"]');
  const toggle = (entry) => entry.getByRole("button", { name: "Audio and text", exact: true });
  const position = (locator) =>
    locator.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const card = element.closest("li").getBoundingClientRect();
      return { x: box.x - card.x, y: box.y - card.y, width: box.width, height: box.height };
    });
  async function expand(entry) {
    await toggle(entry).focus();
    await toggle(entry).press("Enter");
    await entry.getByRole("textbox").waitFor();
  }
  await test("opening audio is free; each file keeps its corrected transcript", async (t) => {
    const page = await open(t),
      first = entries(page).first(),
      second = entries(page).nth(1);
    await expand(first);
    const field = first.getByRole("textbox", { name: "Transcription", exact: true });
    assert.equal(await field.inputValue(), "");
    assert.equal(await field.isDisabled(), true);
    await first.getByRole("button", { name: "Transcribe audio", exact: true }).click();
    await first.getByText("Ready to review", { exact: true }).waitFor();
    const original = await field.inputValue();
    assert.ok(original.length > 20);
    await field.fill("Reviewed words kept on this file.");
    await page.getByRole("checkbox", { name: "Simulate action failures" }).check();
    await first.getByRole("button", { name: "Save text", exact: true }).click();
    await first.getByRole("alert").waitFor();
    assert.equal(await field.inputValue(), "Reviewed words kept on this file.");
    await toggle(first).click();
    await toggle(first).click();
    assert.equal(await field.inputValue(), "Reviewed words kept on this file.");
    await page.getByRole("checkbox", { name: "Simulate action failures" }).uncheck();
    await first.getByRole("button", { name: "Save text", exact: true }).click();
    await first.getByText("Text saved", { exact: true }).waitFor();
    assert.equal(
      await first.getByRole("button", { name: "Save text", exact: true }).isDisabled(),
      true,
    );
    await expand(second);
    await second.getByRole("button", { name: "Transcribe audio", exact: true }).click();
    await second.getByText("Ready to review", { exact: true }).waitFor();
    assert.notEqual(await second.getByRole("textbox").inputValue(), original);
    await page.getByRole("checkbox", { name: "Read-only connection" }).check();
    await expand(entries(page).first());
    await entries(page).first().getByText("Ready to review", { exact: true }).waitFor();
    assert.equal(await first.getByRole("textbox").isDisabled(), true);
    assert.equal(
      await first.getByRole("button", { name: "Save text", exact: true }).isDisabled(),
      true,
    );
  });
  await test("recorded audio exposes transcription in existing Project documents previews", async (t) => {
    const page = await open(t);
    for (const route of [
      "/connectors/projects-drive?view=list",
      "/en/projects/portal/documents?view=list",
    ]) {
      await page.goto(base + route);
      const input = page.locator('input[type="file"]').first();
      await input.setInputFiles({
        name: "Visit note.wav",
        mimeType: "audio/wav",
        buffer: await (
          await import("node:fs/promises")
        ).readFile(new URL("../public/showroom/transcription/sample.wav", import.meta.url)),
      });
      const entry = entries(page).first();
      await toggle(entry).waitFor();
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 1100 });
        const heights = await page
          .locator('ul[aria-label="Attachments"] > li')
          .evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height));
        assert.ok(heights.length >= 3);
        assert.ok(
          Math.max(...heights) - Math.min(...heights) <= 1,
          `Closed document heights differ at ${width}px: ${heights}`,
        );
        const trigger = toggle(entry);
        const download = page.getByRole("button", { name: "Download Visit note.wav", exact: true });
        const before = await position(trigger),
          downloadBefore = await position(download);
        assert.equal(before.height, downloadBefore.height);
        await expand(entry);
        assert.equal(await trigger.getAttribute("aria-expanded"), "true");
        const after = await position(trigger),
          downloadAfter = await position(download);
        for (const coordinate of ["x", "y", "width", "height"]) {
          assert.ok(
            Math.abs(before[coordinate] - after[coordinate]) <= 1,
            `Transcription toggle moved on ${coordinate} at ${width}px: ${JSON.stringify({ before, after })}`,
          );
          assert.ok(
            Math.abs(downloadBefore[coordinate] - downloadAfter[coordinate]) <= 1,
            `Download moved on ${coordinate} at ${width}px: ${JSON.stringify({ downloadBefore, downloadAfter })}`,
          );
        }
        await trigger.press("Enter");
        assert.equal(await trigger.getAttribute("aria-expanded"), "false");
      }
      await page.setViewportSize({ width: 1440, height: 1100 });
      await expand(entry);
      await entry.getByText("Example transcription only.", { exact: false }).waitFor();
      // Measure both elements in one frame while the layout settles after resizing.
      const gap = await toggle(entry).evaluate((button) => {
        const label = button.querySelector("span").getBoundingClientRect();
        const arrow = button.querySelector("svg").getBoundingClientRect();
        return arrow.left - label.right;
      });
      assert.ok(gap >= 0 && gap <= 12, `Unexpected audio toggle gap: ${gap}px`);
      await entry.getByRole("button", { name: "Transcribe audio", exact: true }).click();
      await entry.getByText("Ready to review", { exact: true }).waitFor();
      assert.match(await entry.getByRole("textbox").inputValue(), /example transcript/);
    }
  });
  await test("failed transcript reads retry without triggering transcription", async (t) => {
    const page = await browser.newPage();
    t.after(() => page.close());
    await page.goto(fixtureBase + "tests/fixtures/drive-transcription.html");
    await expand(entries(page).first());
    await page.waitForFunction(() => window.transcriptTestReads.length === 1);
    await page.evaluate(() => window.transcriptTestReads[0].reject());
    await page.getByRole("button", { name: "Error – Check again", exact: true }).click();
    await page.waitForFunction(() => window.transcriptTestReads.length === 2);
    const pending = page.getByRole("button", { name: "Check again", exact: true });
    assert.equal(await pending.isDisabled(), true);
    await page.evaluate(() => window.transcriptTestReads[1].resolve(null));
    await pending.waitFor({ state: "hidden" });
    assert.equal(await page.getByRole("button", { name: "Transcribe audio" }).isEnabled(), true);
  });
  await test("denied audio cannot be repopulated by a late transcript read", async (t) => {
    const page = await open(t);
    await page.goto(fixtureBase + "tests/fixtures/drive-transcription.html?denied");
    const entry = entries(page).first();
    await expand(entry);
    await entry.getByRole("alert").filter({ hasText: "no longer have access" }).waitFor();
    await page.evaluate(() =>
      window.transcriptTestReads[0].resolve({
        entryId: "one",
        version: "2026-12-11T09:00:00Z",
        state: "ready",
        text: "PRIVATE LATE TEXT",
        revision: 1,
        error: null,
        retryAllowed: false,
      }),
    );
    await page.waitForFunction(() => document.querySelector('[aria-busy="false"]'));
    assert.equal(await entry.getByRole("textbox").inputValue(), "");
    assert.equal(await entry.getByRole("textbox").isDisabled(), true);
    assert.equal(await entry.locator("audio").count(), 0);
  });
  await test("changing files rejects departed read results", async (t) => {
    const page = await open(t);
    await page.goto(fixtureBase + "tests/fixtures/drive-transcription.html");
    await expand(entries(page).first());
    await page.waitForFunction(() => window.transcriptTestReads.length === 1);
    await page.getByRole("button", { name: "Switch audio" }).click();
    await expand(entries(page).first());
    await page.waitForFunction(() => window.transcriptTestReads.length === 2);
    await page.evaluate(() => {
      const value = {
        version: "2026-12-11T09:00:00Z",
        state: "ready",
        revision: 1,
        error: null,
        retryAllowed: false,
      };
      window.transcriptTestReads[1].resolve({ ...value, entryId: "two", text: "Second audio" });
      window.transcriptTestReads[0].resolve({ ...value, entryId: "one", text: "Departed audio" });
    });
    await entries(page).first().getByText("Ready to review", { exact: true }).waitFor();
    assert.equal(await entries(page).first().getByRole("textbox").inputValue(), "Second audio");
  });
  await test("missing provider fails explicitly and the user can retry", async (t) => {
    const page = await open(t),
      entry = entries(page).first();
    await page.getByRole("checkbox", { name: "Provider not configured" }).check();
    await expand(entry);
    await entry.getByRole("button", { name: "Transcribe audio", exact: true }).click();
    await entry.getByRole("alert").filter({ hasText: "Agents" }).waitFor();
    assert.equal(await entry.getByRole("textbox").inputValue(), "");
    await page.getByRole("checkbox", { name: "Provider not configured" }).uncheck();
    await entry.getByRole("button", { name: "Transcribe audio", exact: true }).click();
    await entry.getByText("Ready to review", { exact: true }).waitFor();
  });
  await test("open editors fit desktop and mobile in both themes and load playable audio", async (t) => {
    const page = await open(t),
      entry = entries(page).first();
    await expand(entry);
    await entry.getByRole("button", { name: "Transcribe audio", exact: true }).click();
    await entry.getByText("Ready to review", { exact: true }).waitFor();
    await page.waitForFunction(() =>
      [...document.querySelectorAll("audio")].some((audio) => audio.duration > 0),
    );
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1100 });
      for (const theme of ["light", "dark"]) {
        await page.evaluate((theme) => {
          document.documentElement.classList.remove("light", "dark");
          document.documentElement.classList.add(theme);
        }, theme);
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        );
        const box = await entry.getByRole("textbox").boundingBox();
        assert.ok(box.width > 220 && box.height > 100);
        await page.screenshot({
          path: `/private/tmp/registry-transcription-${width}-${theme}.png`,
          fullPage: true,
        });
      }
    }
  });
});
