import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "playwright";

import { openPreviewControls } from "./showroom-helpers.mjs";

await test("the tracker hides pairing on return and restores it after toolbar disconnect", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
  for (const [width, colorScheme] of [
    [390, "dark"],
    [1440, "light"],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 850 }, colorScheme });
    page.setDefaultTimeout(10000);
    await page.addInitScript(() => {
      window.chrome ??= {};
      Object.defineProperty(window.chrome, "runtime", {
        value: {
          sendMessage: async (_, { type }) => {
            if (type === "forge-time-tracking:connection-status")
              return { connected: window.paired === true };
          },
        },
      });
    });
    await page.goto(base + "/en/time/dashboard");
    await page.locator('[data-preview-ready="true"]').waitFor();
    await page.getByRole("button", { name: "Accept all", exact: true }).click();
    const button = page.getByRole("button", { name: "Connect browser extension" });
    await button.waitFor();
    await page.evaluate(() => {
      window.paired = true;
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    await button.waitFor({ state: "detached" });
    await page.getByRole("timer").waitFor();
    await page.evaluate(() => {
      window.paired = false;
      window.dispatchEvent(new Event("focus"));
    });
    await button.press("Enter");
    await page.getByRole("link", { name: "Open Chrome Web Store" }).waitFor();
    await page.close();
  }
});

await test("time entry deletion confirms, recovers from stale data and removes the whole interval", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const now = Date.parse("2026-12-03T12:00:00Z");
  await page.clock.setFixedTime(now);
  await page.addInitScript((now) => {
    if (localStorage.getItem("forge-demo-time-v1")) return;
    localStorage.setItem(
      "forge-demo-time-v1",
      JSON.stringify({
        entries: [
          {
            id: "overnight",
            employeeId: "user",
            projectId: "website",
            taskName: "Overnight work",
            start: Date.parse("2026-12-01T22:00:00Z"),
            end: Date.parse("2026-12-02T01:00:00Z"),
          },
          {
            id: "running",
            employeeId: "user",
            projectId: "website",
            taskName: "Active work",
            start: now - 3600000,
            end: null,
          },
          {
            id: "other",
            employeeId: "manager",
            projectId: "website",
            taskName: "Other employee",
            start: now - 7200000,
            end: now - 3600000,
          },
        ],
      }),
    );
  }, now);
  page.setDefaultTimeout(10000);
  const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
  await page.goto(base + "/en/time/tracking?week=2026-11-30");
  await page.locator('[data-preview-ready="true"]').waitFor();
  await page.getByRole("button", { name: "Accept all", exact: true }).click();
  await page.getByRole("button", { name: "Connect browser extension" }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Install or update Forge Time Tracking" })
    .waitFor();
  assert.equal(
    await page.getByRole("link", { name: "Open Chrome Web Store" }).getAttribute("href"),
    "https://chromewebstore.google.com/detail/cendminghofpnifmgijgjjighmidoiao",
  );
  const entries = page.locator('section[aria-label="Time entries"]');
  const overnight = entries
    .getByRole("listitem")
    .filter({ has: page.locator('input[value="Overnight work"]') });
  assert.equal(await overnight.count(), 2);
  const editBounds = await overnight
    .first()
    .getByRole("button", { name: "Edit entry" })
    .boundingBox();
  const deleteBounds = await overnight
    .first()
    .getByRole("button", { name: "Delete entry" })
    .boundingBox();
  assert.equal(editBounds.y, deleteBounds.y);
  assert.equal(
    await entries
      .getByRole("listitem")
      .filter({ hasText: "Active work" })
      .getByRole("button", { name: "Delete entry" })
      .isDisabled(),
    true,
  );
  await page.locator("dl").first().getByText("04:00:00", { exact: true }).waitFor();
  const remove = overnight.first().getByRole("button", { name: "Delete entry" });
  await remove.click();
  const dialog = page.getByRole("dialog", { name: "Delete entry", exact: true });
  await dialog.getByText(/entire entry, including any time on other days/).waitFor();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  await remove.and(page.locator(":focus")).waitFor();
  assert.equal(await overnight.count(), 2);
  await remove.click();
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("forge-demo-time-v1"));
    data.entries.find((entry) => entry.id === "overnight").taskName = "Updated overnight work";
    localStorage.setItem("forge-demo-time-v1", JSON.stringify(data));
    window.dispatchEvent(new Event("forge-time-change"));
  });
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await dialog.getByRole("alert").waitFor();
  const updated = entries
    .getByRole("listitem", { includeHidden: true })
    .filter({ has: page.locator('input[value="Updated overnight work"]') });
  assert.equal(await updated.count(), 2);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  await updated.first().getByRole("button", { name: "Delete entry" }).click();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  await entries.and(page.locator(":focus")).waitFor();
  assert.equal(await updated.count(), 0);
  await page.locator("dl").first().getByText("01:00:00", { exact: true }).waitFor();
  await page.locator("dl").first().getByText("-39:00:00", { exact: true }).waitFor();
  const stored = await page.evaluate(
    () => JSON.parse(localStorage.getItem("forge-demo-time-v1")).entries,
  );
  assert.deepEqual(
    stored.map((entry) => entry.id),
    ["running", "other"],
  );
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  await entries.getByText("Active work", { exact: true }).waitFor();
  assert.equal(await updated.count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.goto(base + "/fr/time/tracking?week=2026-11-30&role=admin&employee=manager");
  await page.getByText("Other employee", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Supprimer la saisie" }).count(), 0);
});

await test("employees switch projects, confirm trimmed time and request manager-reviewed vacation", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
  await page.goto(base + "/time?week=2020-05-18");
  await page.waitForURL("**/en/time/dashboard?week=2020-05-18");
  await page.locator('[data-preview-ready="true"]').waitFor();
  await page.getByRole("button", { name: "Accept all", exact: true }).click();
  const timeNav = page.getByRole("navigation", { name: "Time", exact: true });
  assert.deepEqual(await timeNav.getByRole("link").allTextContents(), [
    "Dashboard",
    "Tracking",
    "Vacations",
    "Public holidays",
  ]);
  assert.equal(await timeNav.evaluate((nav) => nav.scrollWidth <= nav.clientWidth), true);
  const bar = page.getByRole("form", { name: "Time tracking" });
  async function chooseProject(container, query, name) {
    await container.getByRole("button", { name: /^Project:/ }).click();
    await page.getByRole("combobox", { name: "Search projects or customers" }).fill(query);
    await page.getByRole("listbox").getByRole("option", { name }).click();
  }
  const task = bar.getByLabel("Task name");
  const startTimer = bar.getByRole("button", { name: "Start timer" });
  assert.equal(await task.evaluate((field) => field.required), false);
  assert.equal(await startTimer.isDisabled(), false);
  const trigger = bar.getByRole("button", { name: /^Project:/ });
  await trigger.click();
  const picker = page.getByRole("dialog", { name: "Choose a project" });
  const search = picker.getByRole("combobox", { name: "Search projects or customers" });
  await search.and(page.locator(":focus")).waitFor();
  await search.fill("a missing project");
  await page.getByText("No matching projects").waitFor();
  await search.press("Escape");
  await picker.waitFor({ state: "hidden" });
  await trigger.and(page.locator(":focus")).waitFor();
  await task.fill("Client workshop");
  const vacations = timeNav.getByRole("link", { name: "Vacations", exact: true });
  await vacations.click();
  await page.getByRole("heading", { name: "Vacations · 2020" }).waitFor();
  assert.equal(await bar.getByLabel("Task name").inputValue(), "Client workshop");
  const timerBounds = await bar.boundingBox();
  assert.ok(timerBounds.y + timerBounds.height <= (await timeNav.boundingBox()).y);
  assert.equal(await page.getByLabel("Week of").isVisible(), false);
  await chooseProject(bar, "studio", "Studio website");
  const timerBillable = bar.getByRole("button", { name: "Billable" });
  assert.equal(await timerBillable.getAttribute("aria-pressed"), "true");
  await timerBillable.click();
  await startTimer.click();
  await bar.getByRole("button", { name: "Stop timer" }).waitFor();
  await timeNav.getByRole("link", { name: "Public holidays" }).click();
  await bar.getByRole("button", { name: "Stop timer" }).waitFor();
  await timeNav.getByRole("link", { name: "Tracking", exact: true }).click();
  await bar.getByRole("button", { name: "Stop timer" }).and(page.locator(":enabled")).waitFor();
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  await bar.getByRole("button", { name: "Stop timer" }).waitFor();
  await bar.locator('input[value="Client workshop"]').waitFor();
  assert.equal(await timerBillable.getAttribute("aria-pressed"), "false");
  await chooseProject(bar, "Our company", "Team meetings");
  assert.equal(await timerBillable.isDisabled(), true);
  assert.equal(await timerBillable.getAttribute("aria-pressed"), "false");
  await bar.getByLabel("Task name").fill("Weekly sync");
  await bar.getByLabel("Task name").press("Enter");
  await page.waitForFunction(
    (billable) =>
      JSON.parse(localStorage.getItem("forge-demo-time-v1")).entries.some(
        (entry) =>
          entry.employeeId === "user" &&
          entry.end === null &&
          entry.taskName === "Weekly sync" &&
          entry.billable === billable,
      ),
    false,
  );
  await bar.getByRole("button", { name: "Stop timer" }).waitFor();
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  await bar.locator('input[value="Weekly sync"]').waitFor();
  await chooseProject(bar, "studio", "Studio website");
  assert.equal(await timerBillable.getAttribute("aria-pressed"), "true");
  await bar.getByLabel("Task name").press("Enter");
  await page.waitForFunction(
    (billable) =>
      JSON.parse(localStorage.getItem("forge-demo-time-v1")).entries.some(
        (entry) =>
          entry.employeeId === "user" &&
          entry.end === null &&
          entry.taskName === "Weekly sync" &&
          entry.billable === billable,
      ),
    true,
  );
  await bar.getByRole("button", { name: "Stop timer" }).waitFor();
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  await bar.locator('input[value="Weekly sync"]').waitFor();
  assert.equal(await timerBillable.getAttribute("aria-pressed"), "true");
  await bar.getByRole("button", { name: "Stop timer" }).click();
  await startTimer.waitFor();
  assert.equal(await startTimer.isDisabled(), false);
  assert.equal(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("forge-demo-time-v1")).entries.some(
        (entry) =>
          entry.employeeId === "user" &&
          ["Client workshop", "Weekly sync"].includes(entry.taskName),
      ),
    ),
    true,
  );
  const manual = page.getByRole("dialog", { name: "Manual entry", exact: true });
  const addEntry = page.getByRole("button", { name: "Add time entry" });
  assert.equal(await manual.count(), 0);
  await addEntry.click();
  await manual.getByLabel("Task name").fill("Discard this draft");
  await page.keyboard.press("Escape");
  await manual.waitFor({ state: "hidden" });
  await addEntry.and(page.locator(":focus")).waitFor();
  await addEntry.click();
  assert.equal(await manual.getByLabel("Task name").inputValue(), "");
  async function fill(id, start, end) {
    const name = id === "website" ? "Studio website" : "Team meetings";
    await chooseProject(manual, name, name);
    await manual.getByLabel("Start").fill(start);
    await manual.getByLabel("End").fill(end);
  }
  assert.equal(await manual.getByPlaceholder("00:00:00", { exact: true }).count(), 2);
  assert.equal(await manual.getByText("Start", { exact: true }).count(), 0);
  assert.equal(await manual.getByText("End", { exact: true }).count(), 0);
  await fill("website", "09:00", "08:00");
  await manual.getByRole("button", { name: "Save", exact: true }).click();
  await manual
    .getByRole("alert")
    .getByText(/end after the start/)
    .waitFor();
  await manual.getByLabel("End").fill("09:00:59");
  await manual.getByLabel("Task name").fill("Keep short entry");
  await manual.getByRole("button", { name: "Save", exact: true }).click();
  await manual.waitFor({ state: "hidden" });
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  assert.equal(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("forge-demo-time-v1")).entries.some(
        (entry) => entry.taskName === "Keep short entry",
      ),
    ),
    true,
  );
  await addEntry.click();
  await fill("website", "09:00", "12:00");
  await manual.getByLabel("Task name").fill("Design review");
  const manualBillable = manual.getByRole("button", { name: "Billable" });
  assert.equal(await manualBillable.getAttribute("aria-pressed"), "true");
  await manual.getByRole("button", { name: "Save", exact: true }).click();
  if (await manual.getByRole("button", { name: "Save and trim overlaps" }).isVisible())
    await manual.getByRole("button", { name: "Save and trim overlaps" }).click();
  const entries = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Time entries", exact: true }) })
    .last();
  await entries.getByRole("button", { name: "Project: Studio website", exact: true }).waitFor();
  await manual.waitFor({ state: "hidden" });
  await addEntry.click();
  await fill("team-meetings", "10:00", "10:30");
  assert.equal(await manualBillable.getAttribute("aria-pressed"), "false");
  await manual.getByRole("button", { name: "Save", exact: true }).click();
  await manual.getByRole("alert").waitFor();
  await manual.getByRole("button", { name: "Save and trim overlaps" }).click();
  await page.waitForFunction(
    () => document.querySelectorAll('button[aria-label="Edit entry"]').length === 3,
  );
  assert.equal(await page.locator("dl").first().getByText("03:00:00", { exact: true }).count(), 1);
  assert.equal(await entries.locator('input[value="Design review"]').count(), 2);
  assert.equal(await entries.locator("li").getByText("Billable", { exact: true }).count(), 2);
  await entries.getByRole("button", { name: "Edit entry" }).first().click();
  const edit = page.getByRole("dialog", { name: "Edit entry", exact: true });
  assert.equal(await edit.getByLabel("Task name").inputValue(), "Design review");
  const end = edit.getByLabel("End");
  assert.equal(await end.inputValue(), "12:00:00");
  await end.fill("11:15:00");
  await edit.getByLabel("Task name").fill("Revised review");
  await edit.getByRole("button", { name: "Billable" }).click();
  await end.press("Control+Enter");
  await edit.waitFor({ state: "hidden" });
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  await entries.locator('input[value="Revised review"]').waitFor();
  await entries
    .getByRole("listitem")
    .filter({ has: page.locator('input[value="Revised review"]') })
    .getByText("45:00", { exact: true })
    .waitFor();
  assert.equal(await entries.locator("li").getByText("Billable", { exact: true }).count(), 1);
  await addEntry.click();
  assert.equal(await manualBillable.getAttribute("aria-pressed"), "false");
  await manual.getByRole("button", { name: "Cancel" }).click();
  assert.equal(await page.getByRole("button", { name: "Request vacation" }).count(), 0);
  await vacations.click();
  await page.waitForURL("**/en/time/vacations?week=2020-05-18");
  await page.getByRole("heading", { level: 1, name: "Vacations · 2020" }).waitFor();
  assert.equal(await vacations.getAttribute("aria-current"), "page");
  await bar.getByRole("button", { name: "Start timer" }).waitFor();
  await page.getByLabel("First day").fill("2020-05-21");
  await page.getByLabel("Last day").fill("2020-05-22");
  await page.getByLabel("Vacation days").fill("1.5");
  await page.getByRole("button", { name: "Request vacation" }).click();
  const request = page.getByRole("listitem").filter({ hasText: "1.5 days" });
  await request.getByText("Pending", { exact: true }).waitFor();
  await openPreviewControls(page);
  await page.getByLabel("Preview role").selectOption("manager");
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await page.getByLabel("Preview role").selectOption("employee");
  await request.getByText("Approved", { exact: true }).waitFor();
  await page.getByText("18.5", { exact: true }).waitFor();
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  await page.getByText("18.5", { exact: true }).waitFor();
  await page.getByRole("link", { name: "Tracking", exact: true }).click();
  await page.getByLabel("Week of").fill("2020-05-28");
  await page.waitForURL("**/time/tracking?week=2020-05-25");
  await page.goBack();
  await page.getByRole("button", { name: "Edit entry" }).first().waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );
});

await test("public holidays have a shareable route with admin-only calendar controls", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
  await page.goto(base + "/en/time-tracking?week=2020-05-18&role=admin");
  await page.locator('[data-preview-ready="true"]').waitFor();
  const overview = page.getByRole("link", { name: "Tracking", exact: true });
  const holidays = page.getByRole("link", { name: "Public holidays", exact: true });
  const calendar = page.getByRole("region", { name: "Public holidays" });
  assert.equal(await overview.getAttribute("aria-current"), "page");
  assert.equal(await page.getByRole("button", { name: "Save holiday" }).count(), 0);
  await page.getByRole("link", { name: "Vacations", exact: true }).click();
  await page.getByRole("button", { name: "Save allowance" }).waitFor();
  await page.getByLabel("Vacation days").fill("2");
  await holidays.focus();
  await page.keyboard.press("Enter");
  await calendar.waitFor();
  assert.equal(await holidays.getAttribute("aria-current"), "page");
  await page.getByRole("button", { name: "Request vacation" }).waitFor({ state: "hidden" });
  const url = new URL(page.url());
  assert.equal(url.pathname, "/en/time/public-holidays");
  assert.equal(url.searchParams.get("week"), "2020-05-18");
  assert.equal(url.searchParams.get("role"), "admin");
  await calendar.getByLabel("Holiday date").fill("2020-05-21");
  await calendar.getByLabel("Holiday name").fill("Ascension");
  await calendar.getByRole("button", { name: "Save holiday" }).click();
  await calendar.getByText("Ascension", { exact: false }).waitFor();
  await page.goBack();
  await page.waitForURL("**/en/time/vacations?**");
  assert.equal(await page.getByLabel("Vacation days").inputValue(), "2");
  await page.goForward();
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  await calendar.getByText("Ascension", { exact: false }).waitFor();
  await openPreviewControls(page);
  await page.getByLabel("Preview role").selectOption("employee");
  await calendar.getByRole("button", { name: "Remove" }).waitFor({ state: "hidden" });
  assert.equal(await calendar.getByRole("button").count(), 0);
  await calendar.getByText("Ascension", { exact: false }).waitFor();
  await overview.click();
  await page.getByRole("heading", { name: "Time tracking" }).waitFor();
  assert.equal(new URL(page.url()).searchParams.has("tab"), false);
  await page.goto(base + "/fr/time-tracking?week=2020-05-18&tab=public-holidays");
  await page
    .getByRole("region", { name: "Jours fériés" })
    .getByText("Ascension", { exact: false })
    .waitFor();
  await page.goto(base + "/fr/time/vacations?week=2020-05-18");
  await page.getByRole("heading", { level: 1, name: "Vacances · 2020" }).waitFor();
  await page.goto(base + "/time/vacations");
  await page.waitForURL("**/en/time/vacations");
  await page.getByRole("button", { name: "Request vacation" }).waitFor();
  await page.goto(base + "/en/time-tracking?tab=unknown");
  await page.getByRole("heading", { name: "Time tracking" }).waitFor();
});

await test("Time entries accept categories and old category links open the shared manager", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  page.setDefaultTimeout(10000);
  const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
  await page.goto(base + "/time/categories?role=admin&week=2020-05-18");
  await page.waitForURL(base + "/categories/new");
  await page.goto(base + "/en/time/tracking?role=admin&week=2020-05-18");
  await page.locator('[data-preview-ready="true"]').waitFor();
  await page.getByRole("button", { name: "Accept all", exact: true }).click();
  assert.equal(await page.getByRole("link", { name: "Categories", exact: true }).count(), 0);
  const form = page.getByRole("dialog", { name: "Manual entry", exact: true });
  await page.getByRole("button", { name: "Add time entry" }).click();
  const project = form.getByRole("button", { name: /^Project:/ });
  await project.click();
  const picker = page.getByRole("dialog", { name: "Choose a project" });
  await picker.getByRole("button", { name: "Close", exact: true }).click();
  await project.click();
  const search = picker.getByRole("combobox");
  await search.fill("studio");
  await search.press("Enter");
  await form.getByRole("button", { name: "Project: Studio website" }).waitFor();
  await form.getByRole("button", { name: /^Category:/ }).click();
  const categories = page.getByRole("dialog", { name: "Category", exact: true });
  const planning = categories.getByRole("option", { name: "Client work / Planning" });
  await categories.getByRole("option", { name: "Client work", exact: true }).click();
  await form.getByRole("button", { name: "Category: Client work", exact: true }).click();
  await planning.click();
  await form
    .getByRole("button", { name: "Category: Client work / Planning" })
    .and(page.locator(":focus"))
    .waitFor();
  await form.getByRole("button", { name: "Billable" }).click();
  await form.getByRole("button", { name: /^Entry dates:/ }).click();
  const dates = page.getByRole("dialog", { name: "Entry dates" });
  await dates.getByLabel("Start").fill("2020-05-19");
  assert.equal(await dates.getByLabel("End").inputValue(), "2020-05-19");
  await dates.getByLabel("End").fill("2020-05-20");
  await page.keyboard.press("Escape");
  await form.getByLabel("Start").fill("230510");
  await form.getByLabel("End").fill("01:20:25");
  assert.equal(await form.getByLabel("Start").inputValue(), "23:05:10");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  const saved = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Category: Client work / Planning" }) });
  await saved.first().getByText("Non-billable", { exact: true }).waitFor();
  assert.equal(await saved.count(), 2);
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  const editEntry = saved.first().getByRole("button", { name: "Edit entry" });
  await editEntry.click();
  const edited = page.getByRole("dialog", { name: "Edit entry", exact: true });
  assert.equal(await edited.getByLabel("Start").inputValue(), "23:05:10");
  assert.equal(await edited.getByLabel("End").inputValue(), "01:20:25");
  await edited.getByRole("button", { name: "Entry dates: 2020-05-19 – 2020-05-20" }).waitFor();
  await edited.getByRole("button", { name: "Category: Client work / Planning" }).click();
  assert.equal(await planning.getAttribute("aria-selected"), "true");
  await categories.getByRole("button", { name: "Uncategorized" }).click();
  await edited.getByRole("button", { name: "Category: Uncategorized" }).waitFor();
  await edited.getByRole("button", { name: "Close", exact: true }).click();
  await edited.waitFor({ state: "hidden" });
  await editEntry.and(page.locator(":focus")).waitFor();
  await page.goto(base + "/fr/time/categories#time");
  await page.waitForURL(
    (url) => url.pathname === "/categories/new" && url.searchParams.get("lang") === "fr",
  );
  await page.getByRole("heading", { name: "Catégories", exact: true }).waitFor();
});

await test("team dashboard reports shared hours and confirms switching a personal timer on the same project", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const now = Date.parse("2026-12-03T12:00:00Z"),
    hour = 3600000;
  await page.clock.setFixedTime(now);
  await page.addInitScript(
    ({ now, hour }) => {
      if (localStorage.getItem("forge-demo-time-v1")) return;
      const entries = [
        {
          id: "shared",
          employeeId: "manager",
          projectId: "website",
          taskName: "Review",
          start: now - 3 * hour,
          end: now - hour,
          billable: true,
        },
        {
          id: "mine",
          employeeId: "user",
          projectId: "website",
          taskName: "",
          start: now - hour,
          end: null,
          billable: false,
        },
      ];
      localStorage.setItem("forge-demo-time-v1", JSON.stringify({ entries }));
    },
    { now, hour },
  );
  await page.goto((process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100") + "/en/time");
  await page.waitForURL("**/en/time/dashboard");
  await page.locator('[data-preview-ready="true"]').waitFor();
  await page.getByRole("button", { name: "Accept all", exact: true }).click();
  const dashboard = page.getByRole("region", { name: "Dashboard", exact: true });
  const report = dashboard.getByRole("table", { name: "This week · Project / task" });
  await report.getByRole("row", { name: /Total 03:00:00 02:00:00/ }).waitFor();
  await report.getByRole("button", { name: "Studio website" }).click();
  await report.getByRole("row", { name: /Review 02:00:00 02:00:00/ }).waitFor();
  assert.equal(await dashboard.getByRole("button", { name: /Start my timer/ }).count(), 1);
  const play = dashboard.getByRole("button", {
    name: /Start my timer · Review · Studio website · Jordan Lee/,
  });
  await play.click();
  const dialog = page.getByRole("dialog", { name: "Switch your timer?" });
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  const snapshot = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("forge-demo-time-v1")).entries);
  assert.equal((await snapshot()).length, 2);
  await play.click();
  await dialog.getByRole("button", { name: "Switch timer", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  const entries = await snapshot();
  assert.equal(entries.length, 3);
  assert.equal(entries.find((e) => e.id === "shared").end, now - hour);
  assert.equal(entries.at(-1).employeeId, "user");
  assert.equal(entries.at(-1).taskName, "Review");
  assert.equal(entries.at(-1).start, entries.find((e) => e.id === "mine").end);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await dashboard.evaluate((e) => e.scrollWidth <= e.clientWidth));
  }
  await page.getByRole("link", { name: "Tracking", exact: true }).click();
  await page.goBack();
  await dashboard.waitFor();
  await page.reload();
  await page.locator('[data-preview-ready="true"]').waitFor();
  await dashboard.getByRole("button", { name: /Review · Studio website · Sam Rivera/ }).waitFor();
});

await test("Time dashboard reflows within the showroom device preview", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.clock.install({ time: new Date("2026-12-07T12:00:00Z") });
  page.setDefaultTimeout(10000);
  const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
  await page.goto(base + "/en/time/dashboard");
  await page.locator('[data-preview-ready="true"]').waitFor();
  await page.getByRole("button", { name: "Accept all", exact: true }).click();

  const recent = page.getByRole("heading", { name: "Recent time entries" });
  const days = page.getByRole("heading", { name: "Last 7 days" });
  const activity = page.getByRole("heading", { name: "Team activity" });
  assert.equal((await recent.boundingBox()).y, (await activity.boundingBox()).y);

  const preview = page.getByRole("button", { name: /preview — switch to/ });
  await preview.click();
  assert.ok((await recent.boundingBox()).y < (await days.boundingBox()).y);
  assert.ok((await days.boundingBox()).y < (await activity.boundingBox()).y);
  const nav = page.getByRole("navigation", { name: "Time", exact: true });
  assert.ok(await nav.evaluate((node) => node.scrollWidth <= node.clientWidth));
  const heatmap = page.getByRole("table", { name: "Team activity" });
  assert.deepEqual(await heatmap.locator("thead abbr").allTextContents(), [
    "M",
    "T",
    "W",
    "T",
    "F",
    "S",
    "S",
  ]);
  const weeks = heatmap.locator("tbody tr");
  assert.equal(await weeks.count(), 12);
  const months = await weeks.locator('th [aria-hidden="true"]').allTextContents();
  assert.deepEqual(months.filter(Boolean), ["Sep", "Oct", "Nov", "Dec"]);
  const currentWeek = weeks.last().getByRole("cell");
  assert.equal(await currentWeek.count(), 7);
  assert.match(await currentWeek.first().getAttribute("title"), /Monday.*7.*2026/);
  assert.equal(await currentWeek.nth(1).getAttribute("title"), null);
  const form = page.getByRole("form", { name: "Time tracking" });
  const project = form.getByRole("button", { name: /^Project:/ });
  const billable = form.getByRole("button", { name: "Billable", exact: true });
  const timer = form.getByRole("timer");
  async function assertTimerRow(action) {
    const bounds = await form.boundingBox();
    const controls = [
      project,
      form.getByRole("button", { name: /^Category:/ }),
      billable,
      form.getByRole("button", { name: action, exact: true }),
      timer,
    ];
    const boxes = await Promise.all(controls.map((control) => control.boundingBox()));
    const center = boxes[0].y + boxes[0].height / 2;
    for (const [index, box] of boxes.entries()) {
      assert.ok(Math.abs(box.y + box.height / 2 - center) <= 2, "timer controls share one row");
      assert.ok(box.x >= bounds.x && box.x + box.width <= bounds.x + bounds.width);
      if (index > 0) assert.ok(box.x >= boxes[index - 1].x + boxes[index - 1].width + 3);
    }
    assert.equal(await timer.evaluate((node) => getComputedStyle(node).fontSize), "12px");
    assert.ok(boxes[2].width < 40);
  }
  const settings = page.getByRole("button", { name: "Settings", exact: true });
  await assertTimerRow("Start timer");
  await settings.click();
  await assertTimerRow("Start timer");
  await settings.click();
  assert.ok(await page.evaluate(() => innerWidth === 1440));

  await preview.click();
  assert.equal((await recent.boundingBox()).y, (await days.boundingBox()).y);
  assert.ok((await days.boundingBox()).y < (await activity.boundingBox()).y);

  await page.setViewportSize({ width: 320, height: 900 });
  await settings.click();
  await assertTimerRow("Start timer");
  assert.equal(await project.getAttribute("aria-label"), "Project: No project");
  await project.click();
  await page.getByRole("combobox", { name: "Search projects or customers" }).fill("studio");
  await page.getByRole("listbox").getByRole("option", { name: "Studio website" }).click();
  const task = form.getByLabel("Task name");
  const start = form.getByRole("button", { name: "Start timer", exact: true });
  await task.fill("   ");
  assert.equal(await start.isDisabled(), false);
  await task.press("Enter");
  await form.getByRole("button", { name: "Stop timer", exact: true }).waitFor();
  await assertTimerRow("Stop timer");
});
