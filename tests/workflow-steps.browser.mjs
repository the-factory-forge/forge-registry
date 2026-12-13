import assert from "node:assert/strict";
import { test } from "node:test";

import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";

await test("workflow steps preserve input across independent toggles and focus the next step", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 390, height: 800 },
    reducedMotion: "reduce",
  });
  await page.goto(`${base}/workflow-steps`);

  const preview = page.getByRole("figure", { name: "Workflow Steps", exact: true });
  const summary = (name) =>
    preview.locator("summary").filter({ has: page.getByText(name, { exact: true }) });
  const details = summary("Details");
  const review = summary("Review");
  const isOpen = (trigger) => trigger.evaluate((element) => element.parentElement.open);
  const task = preview.getByRole("textbox", { name: "Task name", exact: true });
  assert.equal(await isOpen(details), true);
  assert.equal(await isOpen(review), false);
  const next = preview.getByRole("button", { name: "Continue", exact: true });
  assert.equal(await next.isDisabled(), true);
  await task.fill("Plan a workshop");

  await review.press("Enter");
  assert.equal(await isOpen(review), true);
  assert.equal(await isOpen(details), true);
  await details.press("Space");
  await task.waitFor({ state: "hidden" });
  assert.equal(await isOpen(review), true);
  await details.press("Enter");
  assert.equal(await task.inputValue(), "Plan a workshop");

  await review.press("Space");
  await next.press("Enter");
  await task.waitFor({ state: "hidden" });
  assert.equal(await isOpen(details), false);
  assert.equal(await isOpen(review), true);
  assert.equal(await review.evaluate((trigger) => document.activeElement === trigger), true);
  const panel = preview.getByRole("region", { name: "Review", exact: true });
  assert.equal(await panel.innerText(), "Plan a workshop");
  assert.equal(await panel.evaluate((element) => getComputedStyle(element).animationName), "none");
  await details.click();
  assert.equal(await task.inputValue(), "Plan a workshop");
});
