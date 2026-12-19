import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "playwright";

import { openPreviewControls } from "./showroom-helpers.mjs";
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3111";
async function until(read, check) {
  for (let i = 0; i < 100; i++) {
    const value = await read();
    if (check(value)) return value;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail("Expected confirmed state, last value: " + JSON.stringify(await read()));
}
const rows = (page) =>
  page.evaluate(() =>
    (JSON.parse(localStorage.getItem("forge-demo-time-v1"))?.entries ?? []).filter(
      (e) => e.employeeId === "user",
    ),
  );
await test("drafts survive reload and failures and stopping preserves short work", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  page.setDefaultTimeout(8000);
  await page.goto(base + "/en/time/tracking");
  await page.locator('[data-preview-ready="true"]').waitFor();
  const timer = page.getByRole("form", { name: "Time tracking", exact: true });
  const task = timer.getByRole("textbox", { name: "Task name" });
  await task.waitFor();
  assert.equal(await timer.getByText("Saved", { exact: true }).count(), 0);
  await task.fill("  Unstarted draft  ");
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  await until(
    () => task.inputValue(),
    (v) => v === "  Unstarted draft  ",
  );
  await timer.getByText("Recovered draft. Review before saving.").waitFor();
  assert.equal((await rows(page)).filter((e) => e.end === null).length, 0);
  await timer.getByRole("button", { name: "Start timer", exact: true }).click();
  const first = (
    await until(
      () => rows(page),
      (r) => r.some((e) => e.end === null),
    )
  ).find((e) => e.end === null);
  assert.equal(await timer.getByRole("button", { name: "Pause timer" }).count(), 0);
  await timer.getByRole("button", { name: "Stop timer", exact: true }).click();
  const completed = (
    await until(
      () => rows(page),
      (r) => r.find((e) => e.id === first.id)?.end !== null,
    )
  ).find((e) => e.id === first.id);
  assert.ok(completed.end - completed.start < 60000);
  assert.equal(completed.taskName, "  Unstarted draft  ");
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  const start = timer.getByRole("button", { name: "Start timer", exact: true });
  await start.waitFor();
  assert.equal(await task.inputValue(), "");
  assert.equal(await timer.getByRole("timer").textContent(), "00:00:00");
  assert.equal(await timer.getByRole("button", { name: "Resume timer" }).count(), 0);
  await task.fill(first.taskName);
  await start.click();
  const second = (
    await until(
      () => rows(page),
      (r) => r.some((e) => e.end === null),
    )
  ).find((e) => e.end === null);
  assert.notEqual(second.id, first.id);
  assert.ok(second.start > completed.end);
  assert.equal(second.taskName, first.taskName);
  await openPreviewControls(page);
  await page.getByRole("checkbox", { name: "Simulate action failures" }).check();
  await task.fill("  Failed edit survives  ");
  await task.press("Enter");
  await timer.getByRole("alert").waitFor();
  const persisted = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("forge:time-tracking:draft:showroom%3Auser:timer")),
  );
  assert.equal(persisted.draft.taskName, "  Failed edit survives  ");
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  await until(
    () => task.inputValue(),
    (v) => v === "  Failed edit survives  ",
  );
  await timer.getByText("Recovered draft. Review before saving.").waitFor();
  assert.equal((await rows(page)).find((e) => e.id === second.id).taskName, first.taskName);
  await timer.getByRole("button", { name: "Save", exact: true }).click();
  await until(
    () => rows(page),
    (r) => r.find((e) => e.id === second.id).taskName === "  Failed edit survives  ",
  );
  await timer.getByRole("button", { name: "Stop timer", exact: true }).click();
  await until(
    () => rows(page),
    (r) => !r.some((e) => e.end === null),
  );
  const inline = page
    .getByRole("form", { name: "Edit entry" })
    .filter({ has: page.locator('input[value="  Failed edit survives  "]') });
  await inline.getByRole("textbox", { name: "Task name" }).fill("Completed draft on reload");
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  await page.getByRole("textbox", { name: "Task name" }).filter({ visible: true }).last().waitFor();
  await page.getByText("Recovered draft. Review before saving.").waitFor();
  const restored = page
    .getByRole("form", { name: "Edit entry" })
    .filter({ has: page.locator('input[value="Completed draft on reload"]') });
  await restored.getByRole("button", { name: "Save", exact: true }).click();
  await until(
    () => rows(page),
    (r) => r.some((e) => e.taskName === "Completed draft on reload"),
  );
  await page.getByRole("button", { name: "Add time entry" }).click();
  const manual = page.getByRole("dialog", { name: "Manual entry", exact: true });
  await manual.getByRole("textbox", { name: "Task name" }).fill("Manual draft on reload");
  await manual.getByLabel("Start", { exact: true }).fill("08:00:01");
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  await manual.waitFor();
  assert.equal(
    await manual.getByRole("textbox", { name: "Task name" }).inputValue(),
    "Manual draft on reload",
  );
  assert.equal(await manual.getByLabel("Start", { exact: true }).inputValue(), "08:00:01");
  await page.keyboard.press("Escape");
  await openPreviewControls(page);
  await page.getByLabel("Preview role").selectOption("admin");
  assert.equal(await timer.getByRole("textbox", { name: "Task name" }).inputValue(), "");
});
await test("storage denial leaves editing usable and reports unavailable recovery", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.addInitScript(() => {
    const set = Object.getOwnPropertyDescriptor(Storage.prototype, "setItem").value;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("forge:time-tracking:draft:")) throw Error("Denied");
      return set.call(this, key, value);
    };
  });
  await page.goto(base + "/en/time/tracking");
  await page.locator('[data-preview-ready="true"]').waitFor();
  const timer = page.getByRole("form", { name: "Time tracking", exact: true });
  await timer.getByRole("textbox", { name: "Task name" }).fill("Still editable");
  await timer.getByText("Local recovery is unavailable. Save before closing this page.").waitFor();
  await timer.getByRole("button", { name: "Start timer", exact: true }).click();
  await until(
    () => rows(page),
    (r) => r.some((e) => e.taskName === "Still editable" && e.end === null),
  );
});
