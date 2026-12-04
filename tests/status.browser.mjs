import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";

await test("Status shows zero counts, compact progress dots and a keyboard-operated toggle", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const [width, theme] of [
    [390, "light"],
    [1280, "dark"],
  ]) {
    const reducedMotion = theme === "light" ? "reduce" : "no-preference";
    const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion });
    await page.addInitScript((value) => {
      localStorage.setItem("forge:showroom:appearance:theme", value);
    }, theme);
    await page.goto(base + "/status");
    assert.equal(
      await page.locator("html").evaluate((root) => getComputedStyle(root).colorScheme),
      theme,
    );
    const main = page.getByRole("main");
    const loading = main.getByRole("status").filter({ hasText: /^Loading$/ });
    const failure = main.getByRole("status").filter({ hasText: "Status unavailable" });
    const animation = (badge) =>
      badge
        .locator('svg[aria-hidden="true"]')
        .evaluate((icon) => getComputedStyle(icon).animationName);
    assert.equal(await animation(loading), reducedMotion === "reduce" ? "none" : "spin");
    assert.equal(await animation(failure), "none");
    const count = main.getByText("0", { exact: true });
    assert.equal(await count.isVisible(), true);
    const dot = main.getByText("Awaiting review", { exact: true }).locator('[aria-hidden="true"]');
    const bounds = await dot.boundingBox();
    assert.deepEqual([bounds.width, bounds.height], [6, 6]);
    const toggle = main.getByRole("button", { name: "Publication status" });
    assert.equal(await toggle.getAttribute("aria-pressed"), "false");
    await toggle.press("Space");
    assert.equal(await toggle.getAttribute("aria-pressed"), "true");
    assert.equal(await toggle.innerText(), "Published");
    await page.close();
  }
});

await test("the status picker exposes each choice and returns focus after keyboard selection", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const [width, colorScheme] of [
    [390, "light"],
    [1280, "dark"],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      colorScheme,
      reducedMotion: "reduce",
    });
    await page.addInitScript((theme) => {
      localStorage.setItem("forge:showroom:appearance:theme", theme);
    }, colorScheme);
    await page.goto(base + "/status");
    const trigger = page.getByRole("button", { name: "Project status: Open", exact: true });
    const gapBelowPicker = () =>
      page.getByRole("button", { name: /^Project status:/ }).evaluate((button) => {
        const following = button.closest("section").nextElementSibling;
        return following.getBoundingClientRect().top - button.getBoundingClientRect().bottom;
      });
    const closedGap = await gapBelowPicker();
    assert.ok(closedGap <= 16, `Expected a compact gap below the picker, got ${closedGap}px`);
    await trigger.press("Enter");
    const choices = page.getByRole("menuitemradio");
    assert.deepEqual(await choices.allTextContents(), ["Open", "In progress", "Done", "Canceled"]);
    assert.equal(await choices.first().getAttribute("aria-checked"), "true");
    const menu = page.getByRole("menu");
    assert.equal(await gapBelowPicker(), closedGap);
    assert.equal(await menu.evaluate((node) => getComputedStyle(node).animationName), "none");
    const bounds = await menu.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width);
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    const changed = page.getByRole("button", { name: "Project status: In progress", exact: true });
    await changed.and(page.locator(":focus")).waitFor();
    assert.equal(await gapBelowPicker(), closedGap);
    await changed.press("Space");
    assert.equal(await choices.nth(1).getAttribute("aria-checked"), "true");
    await page.keyboard.press("Escape");
    await changed.and(page.locator(":focus")).waitFor();
    await page.close();
  }
});
