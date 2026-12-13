import assert from "node:assert/strict";
import { test } from "node:test";

import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";

await test("workflow steps preserve drafts across independent toggles and focus the next step", async (t) => {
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
  const brief = summary("Brief");
  const review = summary("Review");
  const isOpen = (trigger) => trigger.evaluate((element) => element.parentElement.open);
  const notes = preview.getByRole("textbox", { name: "Overview", exact: true });
  assert.equal(await isOpen(brief), true);
  assert.equal(await isOpen(review), false);
  const sections = preview.getByRole("group", { name: "Report sections" });
  for (const name of ["1 Overview", "2 Findings", "3 Next steps"]) {
    await sections.getByRole("button", { name, exact: true }).waitFor();
  }
  await notes.fill("Keep the customer's draft");

  await review.press("Enter");
  assert.equal(await isOpen(review), true);
  assert.equal(await isOpen(brief), true);
  await brief.press("Space");
  await notes.waitFor({ state: "hidden" });
  assert.equal(await isOpen(review), true);
  await brief.press("Enter");
  assert.equal(await notes.inputValue(), "Keep the customer's draft");

  await review.press("Space");
  await preview.getByRole("button", { name: "Continue", exact: true }).press("Enter");
  await notes.waitFor({ state: "hidden" });
  assert.equal(await isOpen(brief), false);
  assert.equal(await isOpen(review), true);
  assert.equal(await review.evaluate((trigger) => document.activeElement === trigger), true);
  const panel = preview.getByRole("region", { name: "Review", exact: true });
  assert.equal(await panel.evaluate((element) => getComputedStyle(element).animationName), "none");
  await brief.click();
  assert.equal(await notes.inputValue(), "Keep the customer's draft");
});
