import assert from "node:assert/strict";
import { test } from "node:test";

import { actionToast } from "./action-toast-helpers.mjs";
import { chromium } from "./showroom-browser.mjs";
import { directoryState } from "./showroom-helpers.mjs";

await test("an administrator can toggle website visibility directly in an employee row", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`${process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100"}/en/employees`);
  await page.locator('[data-preview-ready="true"]').waitFor();
  const row = page.getByRole("row").filter({ hasText: "Sam Rivera" });
  const toggle = row.getByRole("button", { name: "Website: Sam Rivera", exact: true });
  const failures = page.getByLabel("Simulate action failures", { exact: true });
  const error = row.getByRole("alert").filter({ hasText: "Could not change website visibility" });

  await failures.check();
  await toggle.click();
  await row.getByRole("button", { name: "Website: Sam Rivera", pressed: true }).waitFor();
  assert.equal(await toggle.isDisabled(), true);
  await error.waitFor();
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");

  await failures.uncheck();
  await toggle.press("Space");
  await actionToast(page, "Website visibility updated.");
  await row.getByText("Visible", { exact: true }).waitFor();
  await error.waitFor({ state: "hidden" });
  await toggle.click();
  await actionToast(page, "Website visibility updated.");
  await row.getByText("Hidden", { exact: true }).waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Website: Alex Morgan" }).getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(await page.getByRole("dialog", { name: "Edit employee" }).count(), 0);
});

await test("website visibility saves immediately, preserves account drafts and rolls back failures", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`${process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100"}/en/employees`);
  await page.locator('[data-preview-ready="true"]').waitFor();
  const row = page.getByRole("row", { includeHidden: true }).filter({ hasText: "Alex Morgan" });
  const edit = page.getByRole("region", { name: "Edit employee", exact: true });
  const toggle = edit.getByRole("button", { name: "Website", exact: true });

  await page.getByLabel("Simulate action failures", { exact: true }).check();
  await row.getByRole("link", { name: "Edit Alex Morgan", exact: true }).click();
  await edit.getByRole("textbox", { name: "Name", exact: true }).fill("Unsaved name");
  await toggle.press("Space");
  await edit.getByRole("button", { name: "Website", pressed: false }).waitFor();
  assert.equal(await toggle.isDisabled(), true);
  await edit
    .getByRole("alert")
    .filter({ hasText: "Could not change website visibility" })
    .waitFor();
  assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  assert.equal(
    await edit.getByRole("textbox", { name: "Name", exact: true }).inputValue(),
    "Unsaved name",
  );
  await edit.getByRole("link", { name: "Employees", exact: true }).click();
  await row.getByText("Visible", { exact: true }).waitFor();

  await page.getByLabel("Simulate action failures", { exact: true }).uncheck();
  await row.getByRole("link", { name: "Edit Alex Morgan", exact: true }).click();
  await edit.getByRole("textbox", { name: "Name", exact: true }).fill("Unsaved name");
  await toggle.click();
  await actionToast(page, "Website visibility updated.");
  assert.equal(
    await edit.getByRole("textbox", { name: "Name", exact: true }).inputValue(),
    "Unsaved name",
  );
  await edit.getByRole("link", { name: "Employees", exact: true }).click();
  await row.getByText("Hidden", { exact: true }).waitFor();

  await row.getByRole("link", { name: "Edit Alex Morgan", exact: true }).click();
  assert.equal(
    await edit.getByRole("textbox", { name: "Name", exact: true }).inputValue(),
    "Alex Morgan",
  );
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  await toggle.press("Enter");
  await actionToast(page, "Website visibility updated.");
  await edit.getByRole("link", { name: "Employees", exact: true }).click();
  await row.getByText("Visible", { exact: true }).waitFor();
});

await test("employee edit URLs support direct entry, reload and directory history", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ locale: "en" });
  page.setDefaultTimeout(10000);
  const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
  const editor = page.getByRole("region", { name: "Edit employee" });
  await page.goto(base + "/employees/admin");
  await page.waitForURL("**/en/employees/admin");
  assert.equal(
    await editor.getByRole("textbox", { name: "Name", exact: true }).inputValue(),
    "Alex Morgan",
  );
  assert.equal(await editor.getByLabel("Role", { exact: true }).isDisabled(), true);
  await page.reload();
  await editor.getByRole("heading", { name: "Alex Morgan", level: 1 }).waitFor();
  await page.getByLabel("Preview as").selectOption("employee");
  await editor.waitFor({ state: "hidden" });

  await page.goto(base + "/en/employees?employeesSearch=Sam");
  const link = page.getByRole("link", { name: "Edit Sam Rivera" });
  await link.click();
  await page.waitForURL("**/employees/user?employeesSearch=Sam");
  await page.goBack();
  await link.waitFor();
  await page.goForward();
  const name = editor.getByRole("textbox", { name: "Name", exact: true });
  const save = editor.getByRole("button", { name: "Save", exact: true });
  assert.equal(await save.isDisabled(), true);
  await name.press("Control+Enter");
  assert.equal(await name.inputValue(), "Sam Rivera");
  for (const [field, original, changed] of [
    [name, "Sam Rivera", "Updated Sam"],
    [
      editor.getByRole("textbox", { name: "Email", exact: true }),
      "sam@example.test",
      "sam.new@example.test",
    ],
  ]) {
    await field.fill(changed);
    assert.equal(await save.isEnabled(), true);
    await field.fill(original);
    assert.equal(await save.isDisabled(), true);
  }
  for (const [label, changed] of [
    ["Role", "admin"],
    ["Function", "senior"],
  ]) {
    const field = editor.getByLabel(label, { exact: true });
    const original = await field.inputValue();
    await field.selectOption(changed);
    assert.equal(await save.isEnabled(), true);
    await field.selectOption(original);
    assert.equal(await save.isDisabled(), true);
  }
  await name.fill("Updated Sam");
  await page.getByLabel("Simulate action failures").check();
  await save.click();
  await editor.getByRole("alert").waitFor();
  assert.equal(await name.inputValue(), "Updated Sam");
  await page.getByLabel("Simulate action failures").uncheck();
  await save.click();
  await page.waitForURL("**/en/employees?employeesSearch=Sam");
  await page.getByRole("link", { name: "Edit Updated Sam" }).waitFor();

  await page.goto(base + "/en/employees/missing");
  await page.getByText("Employee not found.", { exact: true }).waitFor();
  assert.equal(await editor.getByRole("button", { name: "Save", exact: true }).count(), 0);
  await editor.getByRole("link", { name: "Employees", exact: true }).click();
  await page.getByRole("table").waitFor();
});

await test("employee profiles keep account edits across About and an addressable Time tab", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ permissions: ["clipboard-read", "clipboard-write"] });
  page.setDefaultTimeout(10000);
  const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
  await page.goto(base + "/en/employees/admin?employeesSearch=Alex");
  const editor = page.getByRole("region", { name: "Edit employee" });
  const header = editor.locator("header");
  await header.getByRole("heading", { level: 1, name: "Alex Morgan" }).waitFor();
  assert.equal(await header.getByText("Admin", { exact: true }).count(), 1);
  assert.equal(await header.getByText(/email verified/i).count(), 0);
  const linkedin = header.getByRole("link", { name: /LinkedIn profile/ });
  assert.equal(
    await linkedin.getAttribute("href"),
    "https://www.linkedin.com/in/forge-demo-alex-morgan/",
  );
  assert.equal(await linkedin.getAttribute("target"), "_blank");
  const email = header.getByRole("link", { name: "alex@example.test", exact: true });
  assert.equal(await email.getAttribute("href"), "mailto:alex@example.test");
  const copy = header.getByRole("button", { name: "Copy email address" });
  const copyOpacity = () => copy.evaluate((button) => getComputedStyle(button).opacity);
  assert.equal(await copyOpacity(), "0");
  await email.hover();
  assert.equal(await copyOpacity(), "1");
  await header.getByRole("heading", { level: 1 }).hover();
  assert.equal(await copyOpacity(), "0");
  await header.getByRole("button", { name: "Upload photo" }).press("Tab");
  assert.equal(await email.evaluate((link) => link.matches(":focus-visible")), true);
  assert.equal(await copyOpacity(), "1");
  await page.keyboard.press("Tab");
  assert.equal(await copy.evaluate((button) => button.matches(":focus-visible")), true);
  assert.equal(await copyOpacity(), "1");
  await page.keyboard.press("Enter");
  await header.getByRole("status").filter({ hasText: "Email address copied" }).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "alex@example.test");
  const about = editor.getByRole("tab", { name: "About" });
  const time = editor.getByRole("tab", { name: "Time" });
  const name = editor.getByRole("textbox", { name: "Name", exact: true });
  await name.fill("Unsaved profile edit");
  await about.focus();
  await about.press("ArrowRight");
  await time.press("Enter");
  await page.waitForURL("**/employees/admin?employeesSearch=Alex&tab=time");
  const panel = editor.getByRole("tabpanel", { name: "Time" });
  await panel.waitFor();
  assert.match(
    await panel.getByRole("link", { name: "Timesheet", exact: true }).getAttribute("href"),
    /time\/tracking.*employee=admin/,
  );
  assert.equal(await name.isVisible(), false);
  await page.goBack();
  assert.equal(await name.inputValue(), "Unsaved profile edit");
  await page.goForward();
  await page.reload();
  await panel.waitFor();
  assert.equal(await time.getAttribute("aria-selected"), "true");
  await editor.getByRole("link", { name: "Employees", exact: true }).click();
  await page.waitForURL("**/en/employees?employeesSearch=Alex");
  await page.goto(base + "/en/employees/user?tab=unknown");
  await editor.getByRole("tabpanel", { name: "About" }).waitFor();
  assert.equal(await header.getByRole("link", { name: /LinkedIn/ }).count(), 0);
});

await test("the profile and tracker share entries and only the owner can edit", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
  await page.clock.install({ time: new Date("2026-12-02T13:00:00Z") });
  const profile = base + "/en/employees/admin?tab=time";
  await page.goto(profile);
  const panel = page.getByRole("tabpanel", { name: "Time" });
  await panel.getByText("No time recorded this week.").waitFor();
  async function add(container, task) {
    await container.getByRole("button", { name: "Add time entry" }).click();
    const dialog = page.getByRole("dialog", { name: "Manual entry" });
    await dialog.getByLabel("Task name").fill(task);
    await dialog.getByRole("button", { name: /^Project:/ }).click();
    await page.getByRole("option", { name: "Studio website" }).click();
    await dialog.getByLabel("Start", { exact: true }).fill("09:00:00");
    await dialog.getByLabel("End", { exact: true }).fill("10:30:00");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    await container.locator(`li input[value="${task}"]`).waitFor();
  }
  await add(panel, "Alex workshop");
  await panel.getByRole("link", { name: "Timesheet", exact: true }).click();
  const row = page
    .getByRole("listitem")
    .filter({ has: page.locator('input[value="Alex workshop"]') });
  await row.getByRole("button", { name: "Edit entry" }).click();
  const edit = page.getByRole("dialog", { name: "Edit entry" });
  await edit.getByLabel("Task name").fill("Alex review");
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  await edit.waitFor({ state: "hidden" });
  await page.goBack();
  await page.reload();
  await panel.locator('li input[value="Alex review"]').waitFor();
  await page.goto(base + "/en/time/tracking");
  await add(page, "Sam workshop");
  await page.goto(base + "/en/employees/user?tab=time");
  await panel.getByText("Sam workshop", { exact: true }).waitFor();
  assert.equal(await panel.getByText("Alex review").count(), 0);
  assert.equal(await panel.getByRole("button", { name: "Add time entry" }).count(), 0);
  assert.equal(await panel.getByRole("button", { name: "Edit entry" }).count(), 0);
});

await test("employee pages show content only to administrators", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100"}/en/employees`);
  await page.locator('[data-preview-ready="true"]').waitFor();
  await page.getByRole("table").waitFor();
  for (const [name, status] of [
    ["Alex Morgan", "Visible"],
    ["Sam Rivera", "Hidden"],
  ]) {
    const row = page.getByRole("row").filter({ hasText: name });
    await row.getByText(status, { exact: true }).waitFor();
    const editor = page.getByRole("region", { name: "Edit employee", exact: true });
    for (const [width, theme] of [
      [1440, "light"],
      [390, "dark"],
    ]) {
      await page.setViewportSize({ width, height: 900 });
      const statusBadge = row.getByText("Active", { exact: true });
      const visibility = row.getByRole("button", { name: `Website: ${name}`, exact: true });
      const badgeBox = await statusBadge.boundingBox();
      const toggleBox = await visibility.boundingBox();
      assert.ok(badgeBox && toggleBox);
      assert.equal(toggleBox.height, badgeBox.height, `${status} at ${width}px`);
      const toggle = page.shell.getByRole("button", { name: "Dark mode", exact: true });
      if ((await toggle.getAttribute("aria-pressed")) !== String(theme === "dark")) {
        await toggle.click();
      }
      await row.getByRole("link", { name: `Edit ${name}`, exact: true }).click();
      await editor.getByText(status, { exact: true }).waitFor();
      const header = editor.locator("header");
      const breadcrumb = header.getByRole("navigation", { name: "Employees", exact: true });
      assert.equal(await breadcrumb.locator('[aria-current="page"]').textContent(), name);
      const [back, publication, title, profile] = await Promise.all([
        breadcrumb.getByRole("link", { name: "Employees", exact: true }).boundingBox(),
        header.getByRole("button", { name: "Website", exact: true }).boundingBox(),
        header.getByRole("heading", { name, level: 1 }).boundingBox(),
        header.boundingBox(),
      ]);
      assert.ok(back && publication && title && profile);
      assert.ok(publication.x >= back.x + back.width);
      assert.ok(Math.abs(publication.y + publication.height / 2 - back.y - back.height / 2) < 1);
      assert.ok(publication.y + publication.height < title.y);
      assert.ok(Math.abs(publication.x + publication.width - (profile.x + profile.width)) < 1);

      const roleField = await editor.getByLabel("Role", { exact: true }).boundingBox();
      const functionField = await editor.getByLabel("Function", { exact: true }).boundingBox();
      assert.ok(roleField && functionField);
      if (width === 1440) {
        assert.equal(functionField.y, roleField.y);
        assert.ok(functionField.x > roleField.x + roleField.width);
      } else {
        assert.equal(functionField.x, roleField.x);
        assert.ok(functionField.y > roleField.y + roleField.height);
      }
      assert.equal(
        await editor.getByText(/changing their email requires verification/i).count(),
        0,
      );
      assert.equal(await editor.getByRole("checkbox").count(), 0);
      assert(await editor.evaluate((node) => node.scrollWidth <= node.clientWidth));
      if (process.env.TEST_CAPTURE_DIR) {
        await page.screenshot({
          path: `${process.env.TEST_CAPTURE_DIR}/${name.split(" ")[0]}-${width}.png`,
        });
      }
      await editor.getByRole("link", { name: "Employees", exact: true }).click();
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  if (process.env.TEST_CAPTURE_DIR) {
    await page.screenshot({ path: `${process.env.TEST_CAPTURE_DIR}/table.png` });
  }
  for (const label of ["Email verified", "Email not verified"]) {
    const indicator = page.getByRole("button", { name: label, exact: true });
    assert.equal(await indicator.textContent(), "");
    await indicator.hover();
    const tooltip = page.getByRole("tooltip", { name: label, exact: true });
    await tooltip.waitFor();
    await page.keyboard.press("Escape");
    await tooltip.waitFor({ state: "hidden" });
    await page.mouse.move(0, 0);
    await indicator.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    assert.equal(await indicator.evaluate((node) => node === document.activeElement), true);
    await tooltip.waitFor();
    await page.keyboard.press("Escape");
    await tooltip.waitFor({ state: "hidden" });
  }
  for (const role of ["unknown", "customer", "employee", ""]) {
    await page.getByLabel("Preview as").selectOption(role);
    await page.getByRole("table").waitFor({ state: "hidden" });
    assert.equal(await page.getByText("alex@example.test", { exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Invite", exact: true }).count(), 0);
  }
  await page.getByLabel("Preview as").selectOption("admin");
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Invite employee", exact: true });
  await dialog.getByRole("textbox", { name: "Email", exact: true }).waitFor();
  assert.equal(new URL(page.url()).hash, "");
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill("Taylor Jordan");
  await dialog.getByRole("textbox", { name: "Email", exact: true }).fill("taylor@example.test");
  assert.equal(await dialog.locator('input[type="password"]').count(), 0);
  const inviteRole = dialog.getByLabel("Role", { exact: true });
  assert.deepEqual(await inviteRole.locator("option").allTextContents(), [
    "Unknown",
    "Customer",
    "Employee",
    "Admin",
  ]);
  assert.equal(await inviteRole.inputValue(), "employee");
  await inviteRole.selectOption("customer");
  const inviteFunction = dialog.getByLabel("Function", { exact: true });
  assert.deepEqual(await inviteFunction.locator("option").allTextContents(), [
    "Unassigned",
    "Apprentice",
    "Junior",
    "Senior",
  ]);
  await inviteFunction.selectOption("apprentice");
  await dialog.getByRole("button", { name: "Send invitation", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByText("taylor@example.test", { exact: true }).waitFor();
  await page.getByRole("link", { name: "Edit Taylor Jordan", exact: true }).click();
  const edit = page.getByRole("region", { name: "Edit employee", exact: true });
  await edit.getByText("Hidden", { exact: true }).waitFor();
  const editRole = edit.getByLabel("Role", { exact: true });
  assert.equal(await editRole.inputValue(), "customer");
  await edit.getByText("Customer", { exact: true }).filter({ visible: true }).waitFor();
  await editRole.selectOption("unknown");
  const editFunction = edit.getByLabel("Function", { exact: true });
  assert.equal(await editFunction.inputValue(), "apprentice");
  await editFunction.selectOption("senior");
  await edit.getByRole("textbox", { name: "Name", exact: true }).fill("Taylor Lee");
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  await edit.waitFor({ state: "hidden" });
  await actionToast(page, "Employee updated.");
  await page
    .getByRole("row")
    .filter({ hasText: "Taylor Lee" })
    .getByText("Hidden", { exact: true })
    .waitFor();
  await page
    .getByRole("row")
    .filter({ hasText: "Taylor Lee" })
    .getByText("Unknown", { exact: true })
    .waitFor();
  await page.getByRole("link", { name: "Edit Taylor Lee", exact: true }).click();
  await editFunction.waitFor();
  assert.equal(await editFunction.inputValue(), "senior");
  await edit.getByRole("link", { name: "Employees", exact: true }).click();
  await page.getByRole("button", { name: "Resend invitation to Taylor Lee", exact: true }).click();
  await actionToast(page, "Invitation sent.");
  assert.deepEqual(errors, []);
});

await test("a delivery failure keeps the account available for resend without repeating creation", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`${process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100"}/en/employees`);
  await page.locator('[data-preview-ready="true"]').waitFor();
  await page.getByLabel("Simulate invitation delivery failure", { exact: true }).check();
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Invite employee", exact: true });
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill("Pending invitee");
  await dialog.getByRole("textbox", { name: "Email", exact: true }).fill("pending@example.test");
  await dialog.getByRole("button", { name: "Send invitation", exact: true }).click();
  await dialog.getByRole("alert").filter({ hasText: "The account was created" }).waitFor();
  assert.equal(await dialog.locator("form").count(), 0);
  await dialog
    .locator("[data-dialog-footer]")
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await dialog.waitFor({ state: "hidden" });
  const rows = page.getByRole("row").filter({ hasText: "pending@example.test" });
  assert.equal(await rows.count(), 1);
  await rows
    .getByRole("button", { name: "Resend invitation to Pending invitee", exact: true })
    .click();
  await actionToast(page, "Invitation sent.");
});

await test("employee row actions stay aligned when verification or self-deletion is unavailable", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100"}/en/employees`);
  await page.locator('[data-preview-ready="true"]').waitFor();
  const self = page.getByRole("row").filter({ hasText: "Alex Morgan" });
  const other = page.getByRole("row").filter({ hasText: "Sam Rivera" });
  const actions = (row) => row.locator("td:last-child :is(button, a)");
  const selfDelete = self.getByRole("button", { name: "Delete Alex Morgan", exact: true });
  const selfSend = self.getByRole("button", {
    name: "Send verification email to Alex Morgan",
    exact: true,
  });
  const otherDelete = other.getByRole("button", { name: "Delete Sam Rivera", exact: true });
  const neutralAction = page.getByRole("button", { name: /^Delete selected items \(/ });
  const colors = (control) =>
    control.evaluate(async (button) => {
      await Promise.allSettled(button.getAnimations().map((animation) => animation.finished));
      const style = getComputedStyle(button);
      return { color: style.color, background: style.backgroundColor, opacity: style.opacity };
    });
  assert.equal(await selfDelete.isDisabled(), true);
  assert.equal(await selfSend.isDisabled(), true);
  assert.equal(await otherDelete.isEnabled(), true);
  assert.equal(await actions(other).first().isEnabled(), true);
  await selfDelete.evaluate((button) => button.click());
  await selfSend.evaluate((button) => button.click());
  assert.equal(await page.getByRole("dialog").count(), 0);

  for (const dark of [false, true]) {
    const toggle = page.shell.getByRole("button", { name: "Dark mode", exact: true });
    if ((await toggle.getAttribute("aria-pressed")) !== String(dark)) await toggle.click();
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await selfDelete.scrollIntoViewIfNeeded();
      for (const row of [self, other]) assert.equal(await actions(row).count(), 3);
      const boxes = async (row) =>
        actions(row).evaluateAll((buttons) =>
          buttons.map((button) => {
            const { x, width, height } = button.getBoundingClientRect();
            return { x, width, height };
          }),
        );
      assert.deepEqual(await boxes(self), await boxes(other));
      assert.deepEqual(await colors(selfDelete), await colors(neutralAction));
      assert.deepEqual(await colors(selfSend), await colors(neutralAction));
      assert.notEqual((await colors(otherDelete)).color, (await colors(neutralAction)).color);
      await selfDelete.hover();
      assert.deepEqual(await colors(selfDelete), await colors(neutralAction));
      assert.equal(
        await selfDelete.evaluate((button) => getComputedStyle(button).cursor),
        "not-allowed",
      );
      await self.getByRole("link", { name: "Edit Alex Morgan", exact: true }).hover();
      const tooltip = page.getByRole("tooltip", { name: "Edit Alex Morgan", exact: true });
      await tooltip.waitFor();
      await self.getByRole("link", { name: "Edit Alex Morgan", exact: true }).press("Escape");
      await tooltip.waitFor({ state: "hidden" });
      await self.locator("td:last-child").scrollIntoViewIfNeeded();
      if (process.env.TEST_CAPTURE_DIR) {
        await page.screenshot({
          path: `${process.env.TEST_CAPTURE_DIR}/employee-actions-${width}-${dark ? "dark" : "light"}.png`,
        });
      }
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await directoryState(page, "Loading").click();
  for (const row of [self, other]) {
    assert.equal(await actions(row).count(), 3);
    for (const button of await actions(row).all()) assert.equal(await button.isDisabled(), true);
  }
  await directoryState(page, "Ready").click();
  await otherDelete.focus();
  await otherDelete.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Delete employee", exact: true });
  await dialog.waitFor();
  assert.equal(
    await page.getByRole("row", { includeHidden: true }).filter({ hasText: "Sam Rivera" }).count(),
    1,
  );
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  await other.waitFor();
  assert.deepEqual(errors, []);
});

await test("employee picker in the directory and profile preview controls", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
  for (const path of ["/en/employees", "/en/employees/admin"]) {
    await page.goto(base + path);
    await page.locator('[data-preview-ready="true"]').waitFor();
    const controls = page.getByRole("complementary", { name: "Preview controls" });
    const trigger = controls.getByRole("button", { name: "Select employee", exact: true });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Select employee" });
    const surface = await dialog.evaluate((element) => {
      const style = getComputedStyle(element);
      const pixel = document.createElement("canvas").getContext("2d");
      pixel.fillStyle = style.backgroundColor;
      pixel.fillRect(0, 0, 1, 1);
      return { alpha: pixel.getImageData(0, 0, 1, 1).data[3], blur: style.backdropFilter };
    });
    assert.deepEqual(surface, { alpha: 255, blur: "none" });
    await dialog.getByRole("textbox").fill("sam@example");
    await dialog.getByRole("button", { name: /Sam Rivera/ }).press("Enter");
    await dialog.waitFor({ state: "hidden" });
    await controls.getByText("Sam Rivera", { exact: true }).waitFor();
    await trigger.click();
    await dialog.getByRole("button", { name: /Sam Rivera/, pressed: true }).waitFor();
    await dialog.getByRole("button", { name: /None/ }).click();
    await controls.getByText("Sam Rivera", { exact: true }).waitFor({ state: "hidden" });
    await page.getByLabel("Preview as").selectOption("employee");
    await trigger.waitFor({ state: "hidden" });
  }
});

await test("French employee roles are searchable and match the directory, picker and profile", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
  await page.goto(base + "/fr/employees?employeesSearch=" + encodeURIComponent("Employé·e"));
  await page.getByRole("heading", { name: "Employé·e·s", level: 1 }).waitFor();
  const row = page.getByRole("row", { name: /Sam Rivera/ });
  await row.getByRole("cell", { name: "Employé·e", exact: true }).waitFor();
  assert.equal(await page.getByRole("row", { name: /Alex Morgan/ }).count(), 0);

  const picker = "Sélectionner un·e employé·e";
  await page.getByRole("button", { name: picker }).click();
  const dialog = page.getByRole("dialog", { name: picker });
  await dialog.getByRole("textbox", { name: "Rechercher des employé·e·s" }).fill("Sam");
  await dialog.getByText("1 sur 2 employé·e·s").waitFor();
  await dialog.getByRole("button", { name: /Sam Rivera/ }).click();

  await row.getByRole("link", { name: "Modifier Sam Rivera" }).click();
  const profile = page.getByRole("region", { name: "Modifier l’employé·e" });
  await profile.getByRole("link", { name: "Employé·e·s" }).waitFor();
  await profile
    .getByRole("option", { name: "Employé·e", exact: true })
    .waitFor({ state: "attached" });
});
