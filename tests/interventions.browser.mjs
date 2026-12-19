import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:4617";
await test("the host and shared page limit control the width of the list, detail, edit and creation views", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const width of [1920, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 960 } });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const checkEdges = async () => {
      const edges = await page
        .locator(".showroom-transient-content > section")
        .evaluate((panel) => {
          const host = panel.parentElement.getBoundingClientRect();
          const box = panel.getBoundingClientRect();
          return [box.width, host.width, box.left - host.left, host.right - box.right];
        });
      assert.equal(edges[0], Math.min(edges[1], 1280));
      assert.ok(Math.abs(edges[2] - edges[3]) < 1);
    };
    await page.goto(base + "/interventions");
    await button("Create").waitFor();
    await checkEdges();
    await page.getByRole("button", { name: /^Technical visit/ }).click();
    await button("Edit").waitFor();
    await checkEdges();
    const actions = button("Intervention actions");
    await actions.press("Enter");
    await page.getByRole("menuitem", { name: "Delete intervention" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    await actions.and(page.locator(":focus")).waitFor();
    await button("Edit").click();
    assert.equal(await actions.count(), 0);
    await button("Save").waitFor();
    await checkEdges();
    await button("Cancel").click();
    await button("Interventions").click();
    await button("Create").click();
    await page.getByLabel("Title", { exact: true }).waitFor();
    await checkEdges();
    await page.close();
  }
});

await test("interventions use a table, keep planning edits and send only after explicit review", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/interventions");
  await page.getByRole("table", { name: "Interventions" }).waitFor();
  const headers = await page.getByRole("columnheader").allTextContents();
  assert.deepEqual(
    headers.map((value) => value.replace("Sort ascending", "").trim()),
    ["Title", "Start", "End", "Location", "Participants", "Open intervention"],
  );
  const rowTitle = page.getByRole("button", { name: /^Technical visit/ });
  const decoration = () =>
    rowTitle.evaluate((button) => getComputedStyle(button).textDecorationLine);
  const color = () => rowTitle.evaluate((button) => getComputedStyle(button).color);
  const rowColor = await rowTitle
    .locator("xpath=ancestor::tr")
    .evaluate((row) => getComputedStyle(row).color);
  assert.equal(await color(), rowColor);
  assert.equal(await decoration(), "none");
  await rowTitle.hover();
  assert.equal(await color(), rowColor);
  assert.equal(await decoration(), "underline");
  const open = page.getByRole("button", { name: /^Open intervention: Technical visit/ });
  await open.hover();
  assert.equal(await decoration(), "none");
  await open.press("Enter");
  assert.match(page.url(), /intervention=/);
  const detailUrl = page.url();
  const back = page.getByRole("button", { name: "Interventions", exact: true });
  const backLabel = back.getByText("Interventions");
  const checkReturnPosition = async () => {
    assert.ok(
      await back.evaluate((button) => {
        const header = button.nextElementSibling;
        const panel = header?.nextElementSibling;
        return (
          header?.querySelector("h1") &&
          panel?.querySelector("form") &&
          header.getBoundingClientRect().bottom <= panel.getBoundingClientRect().top &&
          button.getBoundingClientRect().bottom <= header.getBoundingClientRect().top
        );
      }),
    );
  };
  await page.getByRole("heading", { name: /^Technical visit/ }).waitFor();
  const people = page
    .getByRole("region", { name: "Participants", exact: true })
    .locator("tbody tr");
  await people.filter({ hasText: "Alex Martin" }).getByText("Lead", { exact: true }).waitFor();
  await people
    .filter({ hasText: "Camille Laurent" })
    .getByText("Employee", { exact: true })
    .waitFor();
  await checkReturnPosition();
  assert.ok(await backLabel.evaluate((label) => label.scrollWidth <= label.clientWidth));
  assert.equal(
    await page.locator(".showroom-transient-content h2 a[data-heading-link]").count(),
    0,
  );
  await page.getByRole("heading", { name: "Description", exact: true }).click();
  assert.equal(page.url(), detailUrl);
  for (const name of ["Title", "Start", "End", "Location", "Description"]) {
    const value = page.getByRole("button", { name, exact: true });
    assert.equal(await value.locator("svg").count(), 0);
    assert.ok(await value.getAttribute("aria-describedby"));
  }
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  assert.equal(await title.evaluate((input) => input === document.activeElement), true);
  for (const name of ["Start", "End", "Location", "Description"]) {
    assert.ok(await page.getByLabel(name, { exact: true }).isEditable());
  }
  const save = page.getByRole("button", { name: "Save", exact: true });
  const original = await title.inputValue();
  await title.fill("Temporary title");
  assert.ok(await save.isEnabled());
  await title.fill(original);
  assert.ok(await save.isDisabled());
  assert.equal(page.url(), detailUrl);
  assert.equal(await page.getByRole("dialog").count(), 0);
  assert.equal(await page.getByRole("button", { name: "Preview email" }).isDisabled(), true);
  assert.equal(await page.getByRole("spinbutton").count(), 0);
  await page
    .getByRole("textbox", { name: "Description", exact: true })
    .fill("Measurements checked. Arrange a follow-up.");
  await page.getByLabel("Simulate action failures").check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Could not save" }).waitFor();
  assert.match(
    await page.getByRole("textbox", { name: "Description", exact: true }).inputValue(),
    /Measurements checked/,
  );
  await page.getByLabel("Simulate action failures").uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).waitFor();
  assert.equal(await page.getByText("Invitation simulated · no email sent").count(), 0);
  const invitation = page.getByRole("region", { name: "Calendar invitation" });
  const organizer = page.getByRole("button", { name: "Camille Laurent · Employee" });
  const assign = page.getByRole("menuitemcheckbox", { name: "Organizer" });
  await organizer.press("Enter");
  await assign.waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Preview email" }).click();
  assert.match(
    await page.getByRole("table", { name: "Participants" }).innerText(),
    /taylor@example.test/,
  );
  assert.match(await invitation.textContent(), /alex@example.test/);
  assert.doesNotMatch(await invitation.textContent(), /Robin Lee|555 01 02|robin@example/);
  assert.match(await invitation.textContent(), /Measurements checked/);
  assert.doesNotMatch(await invitation.textContent(), /\d:\d{2}\s[AP]M/);
  assert.equal(
    await invitation.getByRole("link", { name: "Open intervention" }).getAttribute("href"),
    detailUrl,
  );
  await invitation.getByRole("button", { name: "Simulate sending" }).click();
  await page.getByRole("status").filter({ hasText: "no email sent" }).waitFor();
  const participants = page.getByRole("region", { name: "Participants", exact: true });
  assert.equal(await participants.getByText("Sent", { exact: true }).count(), 2);
  await organizer.click();
  await assign.click();
  const change = page.getByRole("dialog", { name: "Change organizer" });
  await change.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.match(
    await page.getByRole("table", { name: "Participants" }).innerText(),
    /taylor@example.test/,
  );
  await organizer.click();
  await assign.click();
  await change.getByRole("button", { name: "Cancel & re-invite" }).click();
  await change.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Camille Laurent · Organizer" }).waitFor();
  assert.match(
    await page.getByRole("table", { name: "Participants" }).innerText(),
    /camille@example.test/,
  );
  assert.equal(await participants.getByText("Sent", { exact: true }).count(), 1);
  await page.getByLabel("Simulated email status").selectOption("delivered");
  assert.equal(await participants.getByText("Delivered", { exact: true }).count(), 1);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Location", exact: true })
    .fill("14 Riverside Road, Lausanne");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).waitFor();
  assert.equal(await participants.getByText("Previous version", { exact: true }).count(), 1);
  assert.equal(await participants.getByText("Delivered", { exact: true }).count(), 0);
  await page.getByLabel("Read-only").check();
  assert.equal(await page.getByRole("button", { name: "Edit", exact: true }).count(), 0);
  assert.equal(await participants.getByText("Previous version", { exact: true }).count(), 1);
  await page.getByLabel("Read-only").uncheck();
  await page.getByRole("combobox", { name: /Participant/ }).selectOption("many");
  const addParticipant = page.getByRole("button", { name: "Add participants", exact: true });
  const expand = page.getByRole("button", { name: "Expand table" });
  await expand.click();
  await page.getByRole("button", { name: "Compact table" }).click();
  await addParticipant.click();
  const picker = page.getByRole("dialog", { name: "Add participants" });
  assert.equal(await picker.getByRole("checkbox", { disabled: true }).count(), 20);
  await page.keyboard.press("Escape");
  await picker.waitFor({ state: "hidden" });
  await addParticipant.and(page.locator(":focus")).waitFor();
  assert.equal(await page.getByRole("button", { name: "Save", exact: true }).count(), 0);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: /Remove participant/ }).count(), 21);
  await mkdir(".cache", { recursive: true });
  for (const [width, theme] of [
    [1440, "light"],
    [390, "light"],
    [390, "dark"],
  ]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.evaluate((theme) => {
      document.documentElement.classList.toggle("dark", theme === "dark");
      document.documentElement.classList.toggle("light", theme === "light");
      document.documentElement.style.colorScheme = theme;
    }, theme);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    await checkReturnPosition();
    if (width === 390) {
      assert.ok((await title.boundingBox()).x >= 16);
      assert.equal(
        await backLabel.evaluate((label) => getComputedStyle(label).whiteSpace),
        "nowrap",
      );
      assert.equal(
        await backLabel.evaluate((label) => getComputedStyle(label).textOverflow),
        "ellipsis",
      );
    }
    await page.screenshot({ path: `.cache/interventions-${width}-${theme}.png`, fullPage: true });
  }
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await back.press("Enter");
  await page.getByRole("table", { name: "Interventions" }).waitFor();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Title", { exact: false }).fill("Plant room inspection");
  assert.equal((await addParticipant.textContent()).trim(), "");
  await addParticipant.hover();
  const addHint = page.getByRole("tooltip", { name: "Add participants", exact: true });
  await addHint.waitFor();
  await addParticipant.press("Escape");
  await page.mouse.move(0, 0);
  await addParticipant.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await addHint.waitFor();
  await addParticipant.press("Enter");
  const search = picker.getByRole("searchbox", { name: "Search employees" });
  await search.and(page.locator(":focus")).waitFor();
  await search.fill("sam@");
  await picker.getByRole("checkbox", { name: /Sam Dubois.*sam@example/ }).waitFor();
  await picker.getByText("1 of 20 employees").waitFor();
  await picker.getByRole("checkbox").press("Space");
  await picker.getByRole("button", { name: "Add participants" }).click();
  await page.getByRole("button", { name: "Remove participant Sam Dubois" }).waitFor();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("heading", { name: "Plant room inspection", exact: true }).waitFor();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("textbox", { name: "Description", exact: true }).fill("Unsaved");
  await back.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Cancel", { exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal(
    await page.getByRole("textbox", { name: "Description", exact: true }).inputValue(),
    "Unsaved",
  );
  await page.goBack();
  await dialog.getByText("Cancel", { exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal(
    await page.getByRole("textbox", { name: "Description", exact: true }).inputValue(),
    "Unsaved",
  );
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Discard changes" }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  assert.equal(
    await page.getByRole("textbox", { name: "Description", exact: true }).inputValue(),
    "",
  );
  const longTitle = "W".repeat(180);
  await page.getByLabel("Title", { exact: false }).fill(longTitle);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).waitFor();
  const heading = page.getByRole("heading", { name: longTitle, exact: true });
  const titleLabel = heading.getByText(longTitle, { exact: true });
  const titleTruncates = () =>
    titleLabel.evaluate((label) => {
      const style = getComputedStyle(label);
      return (
        style.webkitLineClamp === "2" &&
        label.scrollHeight > label.clientHeight &&
        label.scrollWidth <= label.clientWidth
      );
    });
  assert.ok(await titleTruncates());
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByLabel("Read-only").check();
  await page.setViewportSize({ width: 390, height: 1000 });
  assert.ok(await titleTruncates());
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
});

await test("inline edits survive a concurrent revision and invitation failures never claim delivery", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(base + "/interventions");
  await page.getByRole("button", { name: /^Technical visit/ }).click();
  await page.getByRole("button", { name: "Description", exact: true }).press("Enter");
  const notes = page.getByRole("textbox", { name: "Description", exact: true });
  assert.equal(await notes.evaluate((input) => input === document.activeElement), true);
  await notes.fill("Keep this private draft");
  await page.getByRole("combobox", { name: /Participant sample/ }).selectOption("many");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "changed elsewhere" }).waitFor();
  assert.equal(
    await page.getByRole("textbox", { name: "Description", exact: true }).inputValue(),
    "Keep this private draft",
  );
  assert.equal(await page.getByRole("button", { name: "Preview email" }).isDisabled(), true);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Discard changes", exact: true }).click();
  await page.getByRole("heading", { name: "Participants (22)", exact: true }).waitFor();
  await page.getByLabel("Simulate action failures").check();
  await page.getByRole("button", { name: "Preview email" }).click();
  await page.getByRole("button", { name: "Simulate sending" }).click();
  await page.getByRole("alert").filter({ hasText: "Could not confirm delivery" }).waitFor();
  assert.equal(await page.getByRole("status").filter({ hasText: "no email sent" }).count(), 0);
  await page.getByLabel("Simulate action failures").uncheck();
  await page.getByRole("button", { name: "Simulate sending" }).click();
  await page.getByRole("status").filter({ hasText: "no email sent" }).waitFor();
});

await test("creation shows all fields inline and defaults the end to one hour until changed manually", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    timezoneId: "Europe/Zurich",
    viewport: { width: 1440, height: 1000 },
  });
  await page.goto(base + "/interventions");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Late inspection");
  await page.getByLabel("Start", { exact: true }).fill("2026-12-14T23:30");
  assert.equal(await page.getByLabel("End", { exact: true }).inputValue(), "2026-12-15T00:30");
  await page.getByLabel("Start", { exact: true }).fill("2026-12-14T23:59");
  assert.equal(
    await page.getByLabel("End", { exact: true }).getAttribute("min"),
    "2026-12-15T00:00",
  );
  await page.getByLabel("End", { exact: true }).fill("2026-12-15T03:30");
  await page.getByLabel("Start", { exact: true }).fill("2026-12-15T01:30");
  assert.equal(await page.getByLabel("End", { exact: true }).inputValue(), "2026-12-15T03:30");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("heading", { name: "Late inspection", exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Preview email" }).isDisabled(), true);
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    // Resizing moves the preview controls. Measure both rows in the same frame.
    const [start, end] = await page
      .getByRole("button", { name: /^(Start|End)$/ })
      .evaluateAll((rows) =>
        rows.map((row) => {
          const { x, y, height } = row.getBoundingClientRect();
          const hour = row.querySelector("time > span:last-child").getBoundingClientRect();
          return { x, y, height, hourX: hour.x };
        }),
      );
    assert.equal(Math.round(start.x), Math.round(end.x));
    assert.ok(end.y > start.y + start.height);
    assert.equal(Math.round(start.hourX), Math.round(end.hourX));
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
  }
  const currentUrl = page.url();
  await page.getByRole("button", { name: "Location", exact: true }).click();
  assert.equal(
    await page
      .getByLabel("Location", { exact: true })
      .evaluate((input) => input === document.activeElement),
    true,
  );
  await page.getByRole("textbox", { name: "Location", exact: true }).fill("Basement entrance");
  assert.equal(page.url(), currentUrl);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Location", exact: true }).waitFor();
  assert.match(
    await page.getByRole("button", { name: "Location", exact: true }).textContent(),
    /Basement entrance/,
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByLabel("Read-only").check();
  assert.equal(await page.getByRole("button", { name: "Location", exact: true }).count(), 0);
});

await test("invalid end dates stay beside End and Save returns focus without losing the input", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    timezoneId: "Europe/Zurich",
    viewport: { width: 390, height: 844 },
  });
  await page.goto(base + "/interventions");
  await page.getByRole("button", { name: /^Technical visit/ }).click();
  const detailUrl = page.url();
  await page.getByRole("button", { name: "End", exact: true }).click();
  await page.getByLabel("End", { exact: true }).fill("2026-12-14T08:30");
  await page.getByRole("textbox", { name: "Description", exact: true }).fill("Retain this draft.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const end = page.getByLabel("End", { exact: true });
  await end.waitFor();
  assert.equal(await end.inputValue(), "2026-12-14T08:30");
  assert.equal(await end.getAttribute("aria-invalid"), "true");
  assert.equal(await end.evaluate((input) => input === document.activeElement), true);
  const error = page.getByRole("alert").filter({ hasText: "The end must follow the start." });
  assert.equal(await end.getAttribute("aria-describedby"), await error.getAttribute("id"));
  const endBox = await end.boundingBox();
  const errorBox = await error.boundingBox();
  assert.ok(errorBox.y >= endBox.y + endBox.height);
  assert.ok(errorBox.y < endBox.y + endBox.height + 24);
  assert.equal(page.url(), detailUrl);
  assert.equal(await page.getByRole("button", { name: "Preview email" }).isDisabled(), true);
  await page.screenshot({ path: ".cache/interventions-invalid-date-mobile.png", fullPage: true });
  await end.fill("2026-12-14T11:30");
  assert.equal(
    await page.getByRole("textbox", { name: "Description", exact: true }).inputValue(),
    "Retain this draft.",
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Preview email" }).click();
  const invitation = page.getByRole("region", { name: "Calendar invitation" });
  assert.match(await invitation.textContent(), /Retain this draft/);
  assert.equal(await page.getByRole("alert").count(), 0);
});

await test("a project location is a starting value and external guests stay in the reviewed visit", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    timezoneId: "Europe/Zurich",
    viewport: { width: 1440, height: 940 },
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const field = (name) => page.getByLabel(name, { exact: true });
  const guestName = page.getByRole("textbox", { name: /Guest name/ });
  await page.goto(base + "/interventions?intervention=new");
  assert.equal(await field("Location").inputValue(), "12 Riverside Road, Lausanne");
  await field("Title").fill("Guest visit");
  await field("Location").fill("Side entrance 3");
  await field("Start").fill("2026-12-14T23:30");
  const add = button("Add participants");
  await add.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: /Alex Martin/ }).check();
  await dialog.getByRole("tab", { name: /Guests/ }).click();
  await guestName.fill("Jo Lee");
  await dialog.getByRole("textbox", { name: /Guest email/ }).fill("jo@example.test");
  await button("Add guest to selection").click();
  await dialog.getByRole("button", { name: "Add participants" }).click();
  const rows = page.getByRole("table", { name: "Participants" }).locator("tbody tr");
  await dialog.waitFor({ state: "detached" });
  const guestEmail = rows.getByRole("textbox", { name: "Guest email", exact: true });
  await guestEmail.fill("ALEX@example.test");
  await button("Create").click();
  await page.getByRole("alert").filter({ hasText: "This email is already on the list." }).waitFor();
  await guestEmail.and(page.locator(":focus")).waitFor();
  const address = "visitor-with-a-long-address-at-the-construction-site@example.test";
  await guestEmail.fill(address);
  await button("Create").click();
  await button("Edit").waitFor();
  const list = page.getByRole("region", { name: "Participants", exact: true });
  await list
    .getByRole("row")
    .filter({ hasText: "Jo Lee" })
    .getByText("Guest", { exact: true })
    .waitFor();
  const staff = list.getByText("Alex Martin", { exact: true });
  const email = list.getByText("alex@example.test", { exact: true });
  assert.ok(Math.abs((await staff.boundingBox()).y - (await email.boundingBox()).y) < 5);

  assert.equal(await list.getByText("Not sent").count(), 2);
  assert.match(await rows.first().textContent(), /Alex Martin/);
  assert.match(await rows.nth(1).textContent(), /Jo Lee/);
  assert.equal(await button("Preview email").locator("svg").count(), 1);
  await button("Edit").click();
  assert.ok(await field("Title").evaluate((e) => e === document.activeElement));
  assert.equal(await field("Location").inputValue(), "Side entrance 3");
  assert.equal(await guestEmail.inputValue(), address);
  await button("Cancel").click();
  await button("Preview email").click();
  const preview = page.getByRole("region", { name: "Invitation email" });
  await preview.waitFor();
  assert.match(await preview.textContent(), /Dec 14.+Dec 15/);
  assert.ok((await preview.textContent()).includes(address));
  assert.match(await preview.getByRole("listitem").first().textContent(), /alex@example.test/);
  assert.match(await preview.getByRole("listitem").last().textContent(), /Guest/);
  const card = preview.getByRole("article");
  assert.equal(await card.getByRole("heading").textContent(), "Guest visit");
  assert.match(await card.textContent(), /Side entrance 3/);
  assert.match(await card.textContent(), /Calendar file/);
  assert.ok(!(await card.textContent()).includes(address));
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 840 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.ok(await preview.evaluate((el) => el.scrollWidth <= el.clientWidth));
  }
  await button("Cancel").click();
  assert.equal(await list.getByText("Not sent").count(), 2);
  await add.click();
  assert.ok(await dialog.getByRole("checkbox", { name: /Alex Martin/ }).isDisabled());
  await dialog.getByRole("checkbox", { name: /Sam Dubois/ }).check();
  await dialog.getByRole("button", { name: "Add participants" }).click();
  await button("Remove participant Sam Dubois").click();
  await button("Remove participant Jo Lee").click();
  await button("Save").click();
  await button("Preview email").click();
  assert.ok(!(await preview.textContent()).includes(address));
  await button("Simulate sending").click();
  await button("Preview email").click();
  await page.getByText("Invitation up to date").waitFor();
  await button("Cancel").click();
  await button("Edit").click();
  await field("Location").fill("New location");
  await button("Save").click();
  await page.getByText("Update not sent").waitFor();
  await button("Preview email").click();
  await button("Send update").click();
  await page.getByText("Update not sent").waitFor({ state: "hidden" });
});

await test("customers join the visit as external guests and cannot be added twice", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 760 } });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(base + "/interventions?intervention=new");
  await page.getByLabel("Title", { exact: true }).fill("Customer visit");
  await button("Add participants").click();
  const picker = page.getByRole("dialog");
  await picker.getByRole("tab", { name: /Customers/ }).click();
  await picker.getByRole("searchbox").fill("morgan@");
  await picker.getByRole("checkbox", { name: /Morgan Park/ }).check();
  await picker.getByRole("tab", { name: /Employees/ }).click();
  await picker.getByRole("checkbox", { name: /Sam Dubois/ }).check();
  await picker.getByRole("button", { name: "Add participants" }).click();
  await page.getByLabel("Invitation · Morgan Park").selectOption("none");
  await button("Create").click();
  const row = page.getByRole("row").filter({ hasText: "Morgan Park" });
  await row.getByText("Customer", { exact: true }).waitFor();
  await button("Preview email").click();
  const preview = page.getByRole("region", { name: "Invitation email" });
  assert.doesNotMatch(await preview.innerText(), /morgan@/);
  assert.match(await preview.innerText(), /sam@/);
  await button("Cancel").click();
  await button("Add participants").click();
  await picker.getByRole("tab", { name: /Customers/ }).click();
  assert.ok(await picker.getByRole("checkbox", { name: /Morgan Park/ }).isDisabled());
});

await test("the participant dialog stays inside small touch screens", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 820 },
  });
  const add = page.getByRole("button", { name: "Add participants" });
  const picker = page.getByRole("dialog", { name: "Add participants" });
  const sam = page.getByRole("checkbox", { name: /Sam Dubois.*sam@example/ });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    await page.goto(base + "/interventions?intervention=20000000-0000-4000-8000-000000000001");
    await add.tap();
    await sam.waitFor();
    const { x, width: dialogWidth } = await picker.boundingBox();
    assert.ok(x >= 0 && x + dialogWidth <= width);
    await sam.tap();
    await picker.getByRole("button", { name: "Add participants" }).tap();
    await picker.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Remove participant Sam Dubois" }).waitFor();
    await add.tap();
    await picker.getByRole("tab", { name: /Guests/ }).tap();
    const guest = picker;
    await guest.getByRole("textbox", { name: /Guest name/ }).fill("Duplicate");
    await guest.getByRole("textbox", { name: /Guest email/ }).fill("SAM@example.test");
    await guest.getByRole("button", { name: "Add guest to selection" }).tap();
    await guest
      .getByRole("alert")
      .filter({ hasText: "This email is already on the list." })
      .waitFor();
    await guest.getByRole("button", { name: "Cancel" }).tap();
    await guest.waitFor({ state: "hidden" });
    assert.equal(await page.getByRole("textbox", { name: /Guest name/ }).count(), 0);
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("button", { name: "Discard changes" }).click();
    await page.getByRole("button", { name: "Edit", exact: true }).waitFor();
  }
});

await test("creation can open the saved invitation for review without sending", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const more = button("More creation options");
  const preview = page.getByRole("menuitem", { name: "Create & preview invitation" });
  const email = page.getByRole("region", { name: "Invitation email" });
  await page.goto(base + "/interventions?intervention=new");
  const connector = page.getByLabel("Invitation connector");
  await connector.uncheck();
  assert.equal(await more.count(), 0);
  await connector.check();
  await more.click();
  assert.ok(await preview.isDisabled());
  await page.keyboard.press("Escape");
  await page.getByLabel("Title", { exact: true }).fill("Visit to review");
  await button("Add participants").click();
  await page.getByRole("checkbox", { name: /Alex Martin/ }).check();
  await page.getByRole("dialog").getByRole("button", { name: "Add participants" }).click();
  await page.getByLabel("Simulate action failures").check();
  await more.click();
  await preview.click();
  await page.getByText(/Could not save/).waitFor();
  assert.equal(await email.count(), 0);
  await page.getByLabel("Simulate action failures").uncheck();
  await page.setViewportSize({ width: 390, height: 844 });
  await more.click();
  await preview.waitFor();
  assert.ok(
    await preview.evaluate((item) => {
      const range = document.createRange();
      range.selectNodeContents(item.lastChild);
      return (
        range.getClientRects().length === 1 &&
        item.getBoundingClientRect().right <= window.innerWidth
      );
    }),
  );
  await preview.click();
  await email.waitFor();
  assert.match(await email.textContent(), /Visit to review/);
  assert.match(await email.textContent(), /alex@example.test/);
  assert.equal(
    await page
      .getByRole("region", { name: "Participants", exact: true })
      .getByText("Not sent", { exact: true })
      .count(),
    1,
  );
  await button("Cancel").click();
  await button("Edit").click();
  await button("Cancel").click();
  await button("Preview email").waitFor();
  assert.equal(await email.count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
});

await test("phone-only guests are contacts excluded from invitations", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
  await page.goto(base + "/interventions?intervention=new");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.getByLabel("Title", { exact: true }).fill("Reception");
  await button("Add participants").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: /Guests/ }).click();
  await dialog.getByLabel("Guest name").fill("Casey");
  await dialog.getByLabel(/Phone/).fill("invalid");
  await button("Add guest to selection").click();
  await dialog.getByRole("alert").waitFor();
  await dialog.getByLabel(/Phone/).fill("+41 21 555 01 03");
  await button("Add guest to selection").click();
  await dialog.getByRole("button", { name: "Add participants" }).click();
  await button("Create").click();
  await button("Casey · On-site contact").waitFor();
  assert.equal(
    await page.locator("a[href^='tel:']").first().getAttribute("href"),
    "tel:+41215550103",
  );
  assert.ok(await button("Preview email").isDisabled());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

await test("a badge changes the saved lead without adding a participant", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(base + "/interventions?intervention=20000000-0000-4000-8000-000000000001");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const promote = async () => {
    await button("Camille Laurent · Employee").click();
    await page.getByRole("menuitemcheckbox", { name: "Lead" }).click();
  };
  await page.getByLabel("Simulate action failures").check();
  await promote();
  await page.getByRole("alert").filter({ hasText: "Could not save" }).waitFor();
  await button("Alex Martin · Employee").waitFor();
  await button("Cancel").click();
  await button("Discard changes").click();
  await button("Alex Martin · Lead").waitFor();
  await page.getByLabel("Simulate action failures").uncheck();
  await page.setViewportSize({ width: 390, height: 900 });
  await promote();
  await button("Camille Laurent · Lead").click();
  await page.getByRole("menuitemcheckbox", { name: "On-site contact" }).click();
  await button("Camille Laurent · Lead, On-site contact").waitFor();
  await button("Interventions").click();
  await page.getByRole("button", { name: /^Technical visit/ }).click();
  await button("Camille Laurent · Lead, On-site contact").waitFor();
  await button("Alex Martin · Employee").waitFor();
  assert.equal(
    await page
      .getByRole("region", { name: "Participants", exact: true })
      .locator("tbody tr")
      .count(),
    4,
  );
});

await test("only editable visits offer confirmed deletion and failures allow retry", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(base + "/interventions");
  const visit = page.getByRole("button", { name: /^Technical visit/ });
  await visit.click();
  const actions = page.getByRole("button", { name: "Intervention actions" });
  await actions.waitFor();
  await page.getByLabel("Read-only").check();
  await actions.waitFor({ state: "hidden" });
  await page.getByLabel("Read-only").uncheck();
  const fail = page.getByLabel("Simulate action failures");
  await fail.check();
  await actions.click();
  await page.getByRole("menuitem", { name: "Delete intervention" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete intervention" });
  const confirm = dialog.getByRole("button", { name: "Delete", exact: true });
  await confirm.click();
  await dialog.getByRole("alert").waitFor();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await fail.uncheck();
  await actions.click();
  await page.getByRole("menuitem", { name: "Delete intervention" }).click();
  await confirm.click();
  await page.getByRole("button", { name: "Create", exact: true }).waitFor();
  assert.equal(await visit.count(), 0);
});

await test("inline contacts, calendar copies and the preview toggle stay independent", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(6000);
  await page.goto(base + "/interventions?intervention=20000000-0000-4000-8000-000000000001");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const row = page.getByRole("row").filter({ hasText: "Robin Lee" });
  const select = row.getByRole("combobox");
  const preview = page.getByRole("region", { name: "Invitation email" });
  const open = button("Preview email");
  await row.locator('a[href="mailto:robin@example.test"]').waitFor();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  for (const text of ["Robin Lee", "robin@example.test", "+41 21 555 01 02"]) {
    await button("Copy · " + text).click();
    await row.getByText("Copied", { exact: true }).first().waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), text);
    assert.equal(await row.getByRole("textbox").count(), 0);
  }
  await button("Edit · Robin Lee · Name").click();
  await page.keyboard.type("Robin Lee Jr");
  await page.keyboard.press("Enter");
  await button("Copy · Robin Lee Jr").waitFor();
  await open.and(page.locator("button:enabled")).waitFor();
  const cell = row.getByRole("cell").filter({ hasText: "+41 21 555 01 02" });
  await cell.click({ position: { x: 3, y: 10 } });
  const phone = row.getByRole("textbox");
  await phone.fill("+41 21 555 22 33");
  await phone.press("Enter");
  await row.locator('a[href="tel:+41215552233"]').waitFor();
  await select.selectOption("to");
  await open.click();
  await preview.getByText(/robin@example.test/).waitFor();
  await button("Cancel").click();
  for (const mode of ["bcc", "cc", "none"]) {
    await select.selectOption(mode);
    await open.click();
    await preview.waitFor();
    if (mode === "cc") assert.match(await preview.innerText(), /CC \(1\) · robin@example.test/);
    else assert.doesNotMatch(await preview.innerText(), /robin@example.test/);
    if (mode === "bcc") {
      assert.equal(await preview.getByRole("link", { name: "Open intervention" }).count(), 0);
      const received = page.waitForEvent("download");
      await button("Add to my calendar").click();
      const file = await readFile(await (await received).path(), "utf8");
      assert.match(file, /BEGIN:VEVENT/);
      assert.doesNotMatch(file, /ATTENDEE|METHOD:|ORGANIZER|@example.test|URL:/);
    }
    await button("Cancel").click();
    assert.equal(await select.inputValue(), mode);
  }
  await button("Edit · Robin Lee Jr · Email").click();
  await row.getByRole("textbox").fill("draft@example.test");
  await row.getByRole("textbox").press("Escape");
  await row.locator('a[href="mailto:robin@example.test"]').waitFor();
  await button("Edit · Robin Lee Jr · Email").click();
  await page.keyboard.type("robin.new@example.test");
  await page.keyboard.press("Enter");
  await button("Copy · robin.new@example.test").waitFor();
  await open.and(page.locator("button:enabled")).waitFor();
  await open.scrollIntoViewIfNeeded();
  await open.focus();
  const before = await open.boundingBox();
  await open.press("Enter");
  const after = await button("Cancel").boundingBox();
  assert.equal(before.x, after.x);
  assert.equal(before.y, after.y);
});
