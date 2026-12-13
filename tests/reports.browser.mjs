import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";

await test("Reports approves the reviewed version and preserves it when the draft changes", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(base + "/workflow-steps");
  const report = page.getByRole("figure", { name: "Reports", exact: true });
  const draft = report.getByRole("region", { name: "Draft", exact: true });
  const versions = report.getByRole("region", { name: "Versions", exact: true });
  const approval = report.getByRole("region", { name: "Approval", exact: true });
  const text = draft.getByRole("textbox", { name: "Overview" });
  const write = draft.getByRole("button", { name: "Save draft" });
  const first = "The handover checklist was reviewed.";
  const revised = "The handover checklist was signed.";

  assert.equal(await draft.getByRole("button", { name: "Continue" }).isDisabled(), true);
  await text.fill(first);
  await draft.getByRole("button", { name: "Continue" }).click();
  await versions.getByRole("button", { name: "Create version" }).click();
  await approval.getByText(first, { exact: false }).waitFor();
  const approve = approval.getByRole("button", { name: "Approve version" });
  await approve.click();
  await approve.waitFor({ state: "hidden" });

  await report
    .locator("summary")
    .filter({ has: page.getByText("Draft", { exact: true }) })
    .click();
  await text.fill(revised);
  await write.click();
  await approval.getByText("Create a version of the saved draft to review.").waitFor();
  await draft.getByRole("button", { name: "Continue" }).click();
  await versions.getByRole("button", { name: "Create version" }).click();
  await report
    .locator("summary")
    .filter({ has: page.getByText("Versions", { exact: true }) })
    .click();
  const original = versions.getByRole("listitem").filter({ hasText: "Version 1" });
  await original.locator("summary").click();
  await original.getByText("Approved", { exact: true }).waitFor();
  await original.getByText(first, { exact: false }).waitFor();
  await versions.getByRole("button", { name: "Continue" }).click();
  await approval.getByRole("heading", { name: "Version 2" }).waitFor();
  await approval.getByText(revised, { exact: false }).waitFor();
  assert.equal(await approve.isEnabled(), true);
});
