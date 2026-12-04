import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";

await test("section tabs keep the current link, indicators and content in sync with history", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const [width, theme] of [
    [320, "light"],
    [1280, "dark"],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.addInitScript(
      (theme) => localStorage.setItem("forge:showroom:appearance:theme", theme),
      theme,
    );
    await page.goto(base + "/tabs");
    const preview = page.getByRole("figure", { name: "Tabs", exact: true });
    const caption = preview.locator("figcaption");
    assert.equal(await caption.locator("code").textContent(), "pnpm dlx shadcn add @forge/tabs");
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await caption.getByRole("button", { name: "Copy install command for Tabs" }).click();
    await page.waitForFunction(
      async () => (await navigator.clipboard.readText()) === "pnpm dlx shadcn add @forge/tabs",
    );
    const nav = preview.getByRole("navigation", { name: "Project sections" });
    const current = nav.locator('[aria-current="page"]');
    assert.equal(await current.textContent(), "Overview");
    const visits = nav.getByRole("link", { name: "Visits 0" });
    const report = nav.getByRole("link", { name: "Report", exact: true });
    const documents = nav.getByRole("link", { name: "Documents" });
    assert.equal(await nav.getByRole("link").count(), 4);
    assert.equal(await documents.isDisabled(), true);
    assert.equal(await documents.getAttribute("href"), null);
    await documents.click({ force: true });
    assert.equal(await current.textContent(), "Overview");
    const badge = visits.getByText("0", { exact: true });
    await badge.waitFor();
    const bounds = await badge.boundingBox();
    await badge.click({ position: { x: bounds.width - 2, y: bounds.height / 2 } });
    await page.getByRole("region", { name: "Visits" }).waitFor();
    assert.equal(await nav.evaluate((el) => el.scrollWidth > el.clientWidth), width === 320);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      true,
    );
    await visits.focus();
    await page.keyboard.press("Tab");
    assert.equal(await report.evaluate((el) => el === document.activeElement), true);
    assert.equal(await report.getAttribute("aria-description"), "Not started");
    await page.getByRole("tooltip", { name: "Not started" }).waitFor();
    await page.keyboard.press("Enter");
    await page.getByRole("region", { name: "Report" }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("section"), "report");
    assert.equal(await current.textContent(), "Report");
    await page.reload();
    await page.getByRole("region", { name: "Report" }).waitFor();
    await page.goBack();
    await page.getByRole("region", { name: "Visits" }).waitFor();
    await page.goForward();
    await page.getByRole("region", { name: "Report" }).waitFor();
    await report.focus();
    await page.keyboard.press("Tab");
    assert.equal(await documents.evaluate((el) => el === document.activeElement), false);
    await page.goto(base + "/tabs?section=documents");
    await page.getByRole("region", { name: "Overview" }).waitFor();
    assert.equal(await current.textContent(), "Overview");
    await page.close();
  }
});

await test("the underline slides between link bounds and snaps with reduced motion", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const reducedMotion of ["no-preference", "reduce"]) {
    const page = await browser.newPage({ reducedMotion });
    await page.goto(base + "/tabs");
    const nav = page.getByRole("navigation", { name: "Project sections" });
    const frames = await nav.evaluate((nav) => {
      const bounds = (el) => {
        const { left, width } = el.getBoundingClientRect();
        return { left, width };
      };
      const start = bounds(nav.querySelector('[aria-current="page"]'));
      const target = nav.querySelector('a[href$="section=report"]');
      const line = target.querySelector('[data-slot="tabs-underline"]');
      return new Promise((resolve) => {
        const observer = new MutationObserver(() => {
          if (getComputedStyle(line).visibility !== "visible") return;
          observer.disconnect();
          const [slide] = line.getAnimations();
          const end = bounds(target);
          if (!slide) {
            resolve({ end, actual: bounds(line) });
            return;
          }
          slide.pause();
          slide.currentTime = 0;
          const first = bounds(line);
          slide.currentTime = slide.effect.getTiming().duration / 2;
          const middle = bounds(line);
          slide.finish();
          resolve({ start, first, middle, end, actual: bounds(line) });
        });
        observer.observe(line, { attributes: true, attributeFilter: ["class"] });
        target.click();
      });
    });
    assert.deepEqual(frames.actual, frames.end);
    if (reducedMotion === "reduce") {
      assert.equal(frames.middle, undefined);
    } else {
      assert.ok(Math.abs(frames.first.left - frames.start.left) < 1);
      assert.ok(Math.abs(frames.first.width - frames.start.width) < 1);
      assert.ok(frames.middle.left > frames.start.left && frames.middle.left < frames.end.left);
      assert.ok(frames.middle.width < frames.start.width && frames.middle.width > frames.end.width);
    }
    await page.close();
  }
});
