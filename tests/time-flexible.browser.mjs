import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "playwright";

import { openPreviewControls } from "./showroom-helpers.mjs";
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
async function until(read, check) {
  for (let i = 0; i < 100; i++) {
    const value = await read();
    if (check(value)) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail("Expected state was not saved");
}
async function rows(page) {
  return page.evaluate(() =>
    (JSON.parse(localStorage.getItem("forge-demo-time-v1"))?.entries ?? []).filter(
      (e) => e.employeeId === "user",
    ),
  );
}
for (const width of [390, 1280])
  await test(`start without a project, edit inline and retain failed drafts at ${width}px`, async (t) => {
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(8000);
    await page.goto(base + "/en/time/tracking");
    await page.locator('[data-preview-ready="true"]').waitFor();
    await page.getByRole("button", { name: "Accept all", exact: true }).click();
    const timer = page.getByRole("form", { name: "Time tracking", exact: true });
    const task = timer.getByRole("textbox", { name: "Task name" });
    const start = timer.getByRole("button", { name: "Start timer", exact: true });
    assert.equal(await start.isDisabled(), false);
    assert.equal(await task.inputValue(), "");
    await task.press("Enter");
    await timer.getByRole("button", { name: "Stop timer", exact: true }).waitFor();
    const first = (
      await until(
        () => rows(page),
        (rows) => rows.some((e) => e.end === null),
      )
    ).find((e) => e.end === null);
    assert.equal(first.projectId, null);
    await task.fill("  Exact text & spaces  ");
    await task.press("Enter");
    await until(
      () => rows(page),
      (rows) => rows.find((e) => e.id === first.id)?.taskName === "  Exact text & spaces  ",
    );
    await timer.getByRole("button", { name: "Project: No project" }).click();
    await page.getByRole("listbox").getByRole("option", { name: "Studio website" }).click();
    await until(
      () => rows(page),
      (rows) => rows.find((e) => e.id === first.id)?.projectId === "website",
    );
    await timer.getByRole("button", { name: /^Categories:/ }).click();
    const categories = page.getByRole("dialog", { name: "Categories", exact: true });
    const search = categories.getByRole("combobox", { name: "Search categories" });
    await search.and(page.locator(":focus")).waitFor();
    await search.fill("no such category");
    await categories.getByText("No matching categories").waitFor();
    await search.fill("");
    const client = categories.getByRole("option", { name: "Client work", exact: true });
    await client.click();
    assert.equal(await client.getAttribute("aria-selected"), "true");
    await until(
      () => rows(page),
      (rows) => rows.find((e) => e.id === first.id)?.categoryIds?.length === 1,
    );
    await search.fill("planning");
    await categories.getByRole("option", { name: "Client work / Planning" }).waitFor();
    await search.press("Enter");
    await search.fill("");
    await page.keyboard.press("Escape");
    const saved = (
      await until(
        () => rows(page),
        (rows) => rows.find((e) => e.id === first.id)?.categoryIds?.length === 2,
      )
    ).find((e) => e.id === first.id);
    assert.equal(saved.start, first.start);
    await page.reload();
    await page.locator('[data-preview-ready="true"]').waitFor();
    await until(
      () => task.inputValue(),
      (value) => value === "  Exact text & spaces  ",
    );
    await openPreviewControls(page);
    await page.getByRole("checkbox", { name: "Simulate action failures" }).check();
    await task.fill("Keep this failed edit");
    await task.press("Enter");
    await timer.getByRole("alert").waitFor();
    assert.equal(await task.inputValue(), "Keep this failed edit");
    assert.equal(
      (await rows(page)).find((e) => e.id === first.id).taskName,
      "  Exact text & spaces  ",
    );
    await page.getByRole("checkbox", { name: "Simulate action failures" }).uncheck();
    await timer.getByRole("button", { name: "Retry" }).click();
    await until(
      () => rows(page),
      (rows) => rows.find((e) => e.id === first.id)?.taskName === "Keep this failed edit",
    );
    await timer.getByRole("button", { name: "Project: Studio website" }).click();
    await page.getByRole("textbox", { name: "Create project" }).fill("Internal research");
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await until(
      () => rows(page),
      (rows) => rows.find((e) => e.id === first.id)?.projectId !== "website",
    );
    await timer.getByRole("button", { name: /^Categories:/ }).click();
    const categoryName = categories.getByRole("textbox", { name: "Create category" });
    await categoryName.fill("Client work");
    await categoryName.press("Enter");
    await categories.getByRole("alert").waitFor();
    assert.equal(await categoryName.inputValue(), "Client work");
    assert.equal(await categories.getByRole("option", { selected: true }).count(), 2);
    await categoryName.fill("Exploration");
    await categories.getByRole("button", { name: "Create", exact: true }).click();
    await categories.getByRole("option", { name: "Exploration", selected: true }).waitFor();
    await categories.getByRole("button", { name: "Close", exact: true }).click();
    await until(
      () => rows(page),
      (rows) => rows.find((e) => e.id === first.id)?.categoryIds?.length === 3,
    );
    await page.screenshot({ path: `/private/tmp/time-tracker-${width}.png`, fullPage: true });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await timer.getByRole("button", { name: "Stop timer", exact: true }).click();
    await until(
      () => rows(page),
      (rows) => !rows.some((e) => e.end === null),
    );
    await task.fill("  Quick start  ");
    await task.press("Enter");
    const quick = (
      await until(
        () => rows(page),
        (rows) => rows.some((e) => e.end === null),
      )
    ).find((e) => e.end === null);
    assert.equal(quick.taskName, "  Quick start  ");
    await timer.getByRole("button", { name: "Stop timer", exact: true }).click();
    await until(
      () => rows(page),
      (rows) => !rows.some((e) => e.end === null),
    );
    await task.fill("  Click start exactly  ");
    await timer.getByRole("button", { name: "Start timer", exact: true }).click();
    await task.fill("  Newer text while starting  ");
    const clicking = (
      await until(
        () => rows(page),
        (rows) => rows.some((e) => e.end === null),
      )
    ).find((e) => e.end === null);
    assert.equal(clicking.taskName, "  Click start exactly  ");
    await until(
      () => rows(page),
      (rows) =>
        rows.find((e) => e.id === clicking.id)?.taskName === "  Newer text while starting  ",
    );
    await page.reload();
    await page.locator('[data-preview-ready="true"]').waitFor();
    await until(
      () => task.inputValue(),
      (value) => value === "  Newer text while starting  ",
    );
    await page.evaluate((id) => {
      const data = JSON.parse(localStorage.getItem("forge-demo-time-v1"));
      data.entries.find((e) => e.id === id).start -= 120000;
      localStorage.setItem("forge-demo-time-v1", JSON.stringify(data));
    }, clicking.id);
    await page.reload();
    await page.locator('[data-preview-ready="true"]').waitFor();
    await timer.getByRole("button", { name: "Project: No project" }).click();
    await page.getByRole("listbox").getByRole("option", { name: "Studio website" }).click();
    await timer.getByRole("button", { name: "Stop timer", exact: true }).click();
    const stopped = (
      await until(
        () => rows(page),
        (rows) => rows.find((e) => e.id === clicking.id)?.end !== null,
      )
    ).find((e) => e.id === clicking.id);
    assert.equal(stopped.projectId, "website");
    assert.equal(stopped.taskName, "  Newer text while starting  ");
  });

await test("a timer survives immediate reload and a ten-second entry counts as worked", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  // Tuesday keeps the demo entry from two days ago outside this week.
  await page.clock.setFixedTime(new Date("2026-12-15T12:00:00Z"));
  await page.goto(base + "/en/time/tracking");
  await page.locator('[data-preview-ready="true"]').waitFor();
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Accept all").click();
  const task = page.getByRole("form", { name: "Time tracking" }).getByLabel("Task name");
  await task.fill("Review");
  await button("Start timer").click();
  assert.ok((await rows(page)).some((e) => e.end === null));
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  await button("Stop timer").waitFor();
  await page.clock.setFixedTime(new Date("2026-12-15T12:00:10.789Z"));
  await task.clear();
  assert.equal(await task.evaluate((field) => field.required), false);
  await button("Stop timer").click();
  const entry = (await rows(page)).find((e) => e.start === Date.parse("2026-12-15T12:00:00Z"));
  assert.equal(entry.end - entry.start, 10789);
  await page
    .locator("dd")
    .filter({ hasText: /^-39:59:50$/ })
    .waitFor();
  await page
    .locator("dd")
    .filter({ hasText: /^00:10$/ })
    .first()
    .waitFor();
});
