import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";
const base = process.env.TEST_BASE_URL ?? "http://localhost:3000";
await test("Offers share the customer directory, preserve URL filters and issue priced lines on mobile", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(base + "/en/accounting/offers");
  const table = page.getByRole("table", { name: "Offers", exact: true });
  await table.getByText("#of-1", { exact: true }).waitFor();
  await table.getByText("#of-2", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Search offers" }).click();
  const search = page.getByRole("searchbox", { name: "Search offers" });
  await search.fill("#of-2");
  await table.getByText("#of-1", { exact: true }).waitFor({ state: "hidden" });
  await table.getByText("#of-2", { exact: true }).waitFor();
  await search.fill("");
  await table.getByText("#of-1", { exact: true }).waitFor();
  await table.getByRole("button", { name: "Number" }).focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(/offersSort=/);
  const filter = page.getByRole("button", { name: /^Filter by status/ });
  const chooseStatus = async (name) => {
    await filter.click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
  };
  await chooseStatus("Pending");
  await page.waitForURL(/status=pending/);
  await page.reload();
  await page.getByRole("button", { name: "Filter by status: Pending", exact: true }).waitFor();
  assert.equal(await table.getByText("Printed materials").count(), 0);
  await chooseStatus("Draft");
  await page.waitForURL(/status=draft/);
  await page.goBack();
  await table.getByText("Studio website").waitFor();
  await page.goForward();
  await table.getByText("Printed materials").waitFor();
  assert.equal(
    await table.locator("thead th:last-child").evaluate((el) => getComputedStyle(el).position),
    "sticky",
  );
  await page.goto(base + "/en/customers/acme/accounting/offers");
  assert.equal(await table.getByRole("columnheader", { name: "Customer", exact: true }).count(), 0);
  await page.getByRole("link", { name: "Create", exact: true }).click();
  assert.equal(
    await page.getByRole("combobox", { name: "Customer", exact: true }).inputValue(),
    "acme",
  );
  const sender = page.getByRole("heading", { name: "Sender", exact: true });
  await sender.waitFor();
  assert.equal(await page.locator("form img").count(), 0);
  assert.ok(
    (await sender.boundingBox()).y <
      (await page.getByRole("combobox", { name: "Customer", exact: true }).boundingBox()).y,
  );
  await page.getByLabel("Title", { exact: true }).fill("Sample order");
  const addLine = page.getByRole("button", { name: "Add line", exact: true });
  await addLine.press("Enter");
  const productDialog = page.getByRole("dialog", { name: "Add line", exact: true });
  const notebook = productDialog.getByRole("button", { name: /^Linen notebook\b/ });
  await productDialog.getByRole("combobox", { name: /Search or browse/ }).click();
  await productDialog.getByRole("button", { name: /^Maple ruler\b/ }).waitFor();
  const description = notebook.getByText("A clothbound notebook with unlined pages.", {
    exact: true,
  });
  assert.ok(
    await description.evaluate(
      (element) =>
        getComputedStyle(element).textOverflow === "ellipsis" &&
        element.scrollWidth > element.clientWidth,
    ),
  );
  await notebook.press("Enter");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await productDialog.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Save draft" }).click();
  const actions = page.locator("article footer");
  const pdfHeading = actions.getByRole("heading", { name: "PDF", exact: true });
  await pdfHeading.waitFor();
  await actions.getByRole("button", { name: "Download", exact: true }).waitFor();
  await page.getByRole("button", { name: "Actions", exact: true }).click();
  for (const name of ["Accept", "Decline"])
    assert.equal(await page.getByRole("button", { name, exact: true }).count(), 0);
  await page.keyboard.press("Escape");
  await actions.getByRole("button", { name: "Issue", exact: true }).click();
  await actions.getByRole("button", { name: "Preview", exact: true }).waitFor();
  const sendPdf = actions.getByRole("button", { name: "Send", exact: true });
  const sentBadge = actions.getByText("Sent", { exact: true });
  assert.equal(await page.getByText("Unsent", { exact: true }).count(), 0);
  assert.equal(await sentBadge.count(), 0);
  await sendPdf.click();
  await sentBadge.waitFor();
  assert.equal(await sendPdf.count(), 0);
  const panel = await actions.boundingBox();
  assert.equal(await page.getByRole("heading", { name: "Sender", exact: true }).count(), 0);
  assert.equal(await page.getByRole("heading", { name: "Recipient", exact: true }).count(), 0);
  const lineItems = page.getByRole("table", { name: "Line items" });
  const lines = await lineItems.boundingBox();
  assert.ok(panel.y >= lines.y + lines.height);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await actions.getByRole("button", { name: "Decline", exact: true }).waitFor();
  await actions.getByRole("button", { name: "Accept", exact: true }).click();
  await page.getByText("Accepted", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  const save = page.getByRole("button", { name: "Save draft", exact: true });
  const cancel = page.getByRole("button", { name: "Cancel", exact: true });
  assert.equal(await save.count(), 0);
  const net = lineItems.locator("tbody tr").first().getByRole("cell").nth(-2);
  const initialNet = await net.textContent();
  const quantity = lineItems.getByRole("button", { name: /^Quantity 1:/ });
  await quantity.click();
  const quantityInput = lineItems.getByRole("textbox", { name: "Quantity 1", exact: true });
  await quantityInput.fill("0");
  await save.click();
  await page
    .getByRole("alert")
    .getByText(/Check the required fields/)
    .waitFor();
  await quantity.click();
  await quantityInput.fill("2");
  assert.notEqual(await net.textContent(), initialNet);
  const toggle = page.getByRole("button", { name: "Actions", exact: true });
  await toggle.click();
  assert.ok(await actions.isVisible());
  assert.notEqual(await net.textContent(), initialNet);
  await toggle.click();
  await actions.waitFor();
  await cancel.click();
  assert.equal(await net.textContent(), initialNet);
  assert.equal(await save.count(), 0);
  await page.getByRole("button", { name: "Title: Sample order", exact: true }).click();
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("Updated order");
  await save.click();
  await page.getByRole("heading", { name: /Updated order/ }).waitFor();
  await actions.getByRole("button", { name: "Reissue" }).click();
  await page.getByRole("button", { name: "Actions", exact: true }).click();
  await page.getByRole("button", { name: "Decline", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  assert.ok(await sendPdf.isEnabled());
  assert.equal(await sentBadge.count(), 0);
  const offersLink = page
    .getByRole("navigation", { name: "Offers", exact: true })
    .getByRole("link", { name: "Offers", exact: true });
  assert.equal(await offersLink.locator("svg").count(), 0);
  await offersLink.click();
  await table.getByText("Updated order").waitFor();
});

await test("Contenteditable offer fields keep column widths stable across viewports", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();

  for (const width of [1600, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + "/en/accounting/offers/studio");
    const table = page.getByRole("table", { name: "Line items" });
    const columnWidths = () =>
      table
        .getByRole("columnheader")
        .evaluateAll((headers) => headers.map((header) => header.getBoundingClientRect().width));
    await table.getByRole("button", { name: /^Unit price excl. tax 1:/ }).waitFor();
    const before = await columnWidths();

    await table.getByRole("button", { name: /^Unit price excl. tax 1:/ }).click();
    const price = table.getByRole("textbox", { name: "Unit price excl. tax 1", exact: true });
    assert.equal(await price.getAttribute("contenteditable"), "plaintext-only");
    assert.equal(await price.getAttribute("inputmode"), "decimal");
    assert.deepEqual(await columnWidths(), before);
    await price.fill("1234567.89");
    assert.deepEqual(await columnWidths(), before);
    await price.press("Escape");
    const priceTrigger = table.getByRole("button", { name: /^Unit price excl. tax 1: 1,490/ });
    assert.ok(await priceTrigger.evaluate((element) => element === document.activeElement));
    await priceTrigger.press("Enter");
    await price.fill("1500.00");
    await price.press("Enter");
    await table.getByRole("button", { name: /^Unit price excl. tax 1: 1,500/ }).waitFor();
    assert.deepEqual(await columnWidths(), before);

    await table.getByRole("button", { name: "Add line", exact: true }).click();
    await page.getByLabel("Description", { exact: true }).fill("Draft");
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await table.getByRole("button", { name: /Description 4:/ }).click();
    const description = table.getByRole("textbox", { name: "Description 4", exact: true });
    assert.equal(await description.getAttribute("contenteditable"), "plaintext-only");
    assert.equal(await description.getAttribute("aria-multiline"), "true");
    const firstLine = "Extended description ".repeat(15).trim();
    await description.fill(firstLine);
    await description.press("Enter");
    await page.keyboard.insertText("Second line");
    await description.press("Tab");
    const descriptionTrigger = table.getByRole("button", { name: /^Description 4: Extended/ });
    assert.equal(await descriptionTrigger.textContent(), firstLine + "\nSecond line");
    assert.ok(
      await descriptionTrigger
        .locator("span")
        .first()
        .evaluate(
          (node) =>
            getComputedStyle(node).textOverflow === "ellipsis" &&
            node.scrollWidth > node.clientWidth,
        ),
    );

    await table.getByRole("button", { name: "Unit 1: project", exact: true }).click();
    const unit = table.getByRole("textbox", { name: "Unit 1", exact: true });
    const maxLengthUnit = "u".repeat(64);
    await unit.fill(maxLengthUnit);
    await unit.press("Home");
    await page.keyboard.insertText("x");
    assert.equal(await unit.textContent(), maxLengthUnit);
    await unit.press("Escape");
    assert.deepEqual(await columnWidths(), before);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
});

await test("Offer actions use the title menu and support keyboard decisions", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1600, height: 900 },
    reducedMotion: "reduce",
  });
  const pdfImageGate = Promise.withResolvers();
  t.after(() => pdfImageGate.resolve());
  let requests = 0;
  await page.route("**/showroom/offers/sender-logo.png", async (route) => {
    requests++;
    await pdfImageGate.promise;
    await route.continue();
  });
  await page.goto(base + "/en/accounting/offers/studio", { waitUntil: "domcontentloaded" });
  const offerDocument = page.getByRole("region", { name: "Studio website", exact: true });
  await offerDocument.getByRole("heading", { name: "Studio website", exact: true }).waitFor();
  assert.equal(await offerDocument.getByRole("textbox").count(), 0);
  const breadcrumb = page.getByRole("navigation", { name: "Offers", exact: true });
  const parent = await breadcrumb.getByRole("link", { name: "Offers" }).boundingBox();
  const slash = await breadcrumb.getByText("/", { exact: true }).boundingBox();
  const reference = await breadcrumb.locator('[aria-current="page"]').boundingBox();
  assert.equal(await breadcrumb.locator('[aria-current="page"]').innerText(), "#of-1");
  assert.ok(parent.x + parent.width <= slash.x && slash.x + slash.width <= reference.x);
  assert.ok(parent.y < reference.y + reference.height && reference.y < parent.y + parent.height);
  const status = await page.getByText("Pending", { exact: true }).boundingBox();
  const documentPanel = await offerDocument.boundingBox();
  assert.ok(reference.y + reference.height <= documentPanel.y);
  assert.ok(status.y + status.height <= documentPanel.y);
  const lineItems = offerDocument.getByRole("table", { name: "Line items" });
  assert.deepEqual(await lineItems.locator("tbody th").allTextContents(), ["1", "2", "3"]);
  await page
    .getByText(/2,116.60/)
    .first()
    .waitFor();
  assert.equal(await lineItems.getByRole("columnheader").last().textContent(), "Actions");
  const actions = page.locator("article footer");
  const preview = actions.getByRole("button", { name: "Preview", exact: true });
  const downloadButton = actions.getByRole("button", { name: "Download", exact: true });
  const loading = actions.getByRole("status").filter({ hasText: "Preparing PDF…" });
  const sendWhilePreparing = actions.getByRole("button", { name: "Send", exact: true });
  assert.equal(requests, 0);
  assert.equal(await loading.count(), 0);
  let downloads = 0;
  page.on("download", () => downloads++);
  await preview.click();
  try {
    await loading.waitFor({ state: "attached" });
    const spinner = loading.locator("svg");
    await spinner.waitFor();
    assert.equal(
      await spinner.evaluate((element) => getComputedStyle(element).animationName),
      "none",
    );
    for (const name of ["Preview", "Download", "Send"]) {
      const button = actions.getByRole("button", { name, exact: true });
      assert.ok(await button.isVisible());
      assert.ok(await button.isDisabled());
    }
  } finally {
    pdfImageGate.resolve();
  }
  await page
    .getByRole("dialog", { name: "Preview" })
    .locator("[data-rendered-page]")
    .first()
    .waitFor();
  assert.equal(downloads, 0);
  await page.keyboard.press("Escape");
  await preview.waitFor();
  await loading.waitFor({ state: "detached" });
  assert.ok(await sendWhilePreparing.isEnabled());
  const [download] = await Promise.all([page.waitForEvent("download"), downloadButton.click()]);
  assert.equal(download.suggestedFilename(), "offer-1.pdf");
  const bytes = await readFile(await download.path());
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  assert.match(bytes.toString("latin1"), /\/Subtype \/Image\b/);
  assert.ok((await actions.boundingBox()).y > (await lineItems.boundingBox()).y);
  await page.getByRole("button", { name: "Actions", exact: true }).click();
  const accept = page.getByRole("button", { name: "Accept", exact: true });
  const decline = page.getByRole("button", { name: "Decline", exact: true });
  const deleteOffer = page.getByRole("button", { name: "Delete offer", exact: true });
  await decline.focus();
  await page.keyboard.press("Tab");
  assert.ok(await accept.evaluate((button) => button === document.activeElement));
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await page.getByText("Declined", { exact: true }).waitFor();
  assert.equal(await accept.count(), 0);
  assert.equal(await decline.count(), 0);
  await preview.waitFor();
  await deleteOffer.click();
  const confirmation = page.getByRole("dialog", { name: "Delete offer", exact: true });
  await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
  await confirmation.waitFor({ state: "hidden" });
  if (!(await deleteOffer.isVisible()))
    await page.getByRole("button", { name: "Actions", exact: true }).click();
  await deleteOffer.click();
  await confirmation.getByRole("button", { name: "Delete", exact: true }).click();
  await page.waitForURL(/\/en\/accounting\/offers$/);
  assert.equal(await page.getByRole("link", { name: "#of-1", exact: true }).count(), 0);
});

await test("Offer lines can be reordered by pointer and keyboard and removed from the right", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.goto(base + "/en/accounting/offers/studio");
  const table = page.getByRole("table", { name: "Line items", exact: true });
  const rows = table.locator("tbody tr");
  const descriptions = () => rows.locator("td:nth-child(2)").allTextContents();
  const first = table.getByRole("button", { name: "Reorder line 1", exact: true });
  const third = table.getByRole("button", { name: "Reorder line 3", exact: true });
  await first.waitFor();
  await table.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await rows.first().getByRole("button", { name: "Edit 1", exact: true }).waitFor();
  const date = page.getByRole("button", { name: "Offer date: 2026-11-11", exact: true });
  assert.equal(await date.locator("svg").evaluate((icon) => getComputedStyle(icon).opacity), "0");
  await date.hover();
  assert.equal(await date.locator("svg").evaluate((icon) => getComputedStyle(icon).opacity), "1");
  await date.click();
  const dateInput = page.locator('input[type="date"][aria-label="Offer date"]');
  await dateInput.fill("2026-11-12");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await date.waitFor();
  assert.equal(await page.getByRole("button", { name: "Save draft", exact: true }).count(), 0);
  const addLine = table.getByRole("button", { name: "Add line", exact: true });
  const productDialog = page.getByRole("dialog", { name: "Add line", exact: true });
  const notebook = productDialog.getByRole("button", { name: /^Linen notebook\b/ });
  assert.equal(await notebook.count(), 0);
  await addLine.press("Enter");
  await productDialog.locator(":focus").waitFor();
  await page.keyboard.press("Escape");
  await addLine.and(page.locator(":focus")).waitFor();

  await addLine.click();
  await productDialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await productDialog.waitFor({ state: "hidden" });
  await addLine.and(page.locator(":focus")).waitFor();
  assert.equal(await rows.count(), 3);

  await addLine.press("Enter");
  await productDialog.getByRole("combobox", { name: /Search or browse/ }).click();
  await notebook.waitFor();
  await page.keyboard.press("Escape");
  await notebook.waitFor({ state: "hidden" });
  await page.keyboard.press("Escape");
  await productDialog.waitFor({ state: "hidden" });
  await addLine.and(page.locator(":focus")).waitFor();

  await addLine.click();
  await productDialog.getByRole("combobox", { name: /Search or browse/ }).click();
  await notebook.click();
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await rows
    .last()
    .getByRole("button", { name: /Description 4: Linen notebook/ })
    .waitFor();
  await productDialog.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Cancel", exact: true }).click();

  await addLine.click();
  await page.getByLabel("Description", { exact: true }).fill("Temporary line");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await rows.last().getByRole("button", { name: "Edit 4" }).click();
  await page.getByRole("button", { name: "Remove line" }).click();
  const up = (row) => row.getByRole("button", { name: "Move line up", exact: true });
  const down = (row) => row.getByRole("button", { name: "Move line down", exact: true });
  const opacity = (button) => button.evaluate((el) => getComputedStyle(el.parentElement).opacity);
  const original = ["Website delivery", "Monthly hosting", "Additional service"];
  await page.getByRole("heading", { name: /Studio website/ }).hover();
  assert.equal(await opacity(down(rows.first())), "0");
  await first.hover();
  assert.equal(await opacity(down(rows.first())), "1");
  assert.equal(await opacity(down(rows.nth(1))), "0");
  assert.ok(await up(rows.first()).isDisabled());
  assert.ok(await down(rows.last()).isDisabled());
  await down(rows.first()).click();
  assert.deepEqual(await descriptions(), [
    "Monthly hosting",
    "Website delivery",
    "Additional service",
  ]);
  await rows.nth(1).getByRole("rowheader").hover();
  await up(rows.nth(1)).click();
  assert.deepEqual(await descriptions(), original);
  await page.getByRole("heading", { name: /Studio website/ }).hover();
  assert.equal(await opacity(down(rows.nth(1))), "0");
  await first.focus();
  await page.keyboard.press("Tab");
  assert.ok(await down(rows.first()).evaluate((button) => button === document.activeElement));
  assert.equal(await opacity(down(rows.first())), "1");
  await down(rows.first()).blur();

  const start = await first.getByText("1", { exact: true }).boundingBox();
  const end = await third.getByText("3", { exact: true }).boundingBox();
  async function drag() {
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2 + 8, { steps: 8 });
  }
  await drag();
  assert.deepEqual(await descriptions(), original);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  assert.deepEqual(await descriptions(), original);
  await drag();
  await page.mouse.up();
  assert.deepEqual(await descriptions(), [
    "Monthly hosting",
    "Additional service",
    "Website delivery",
  ]);

  await third.press("ArrowUp");
  assert.deepEqual(await descriptions(), [
    "Monthly hosting",
    "Website delivery",
    "Additional service",
  ]);
  await page.setViewportSize({ width: 390, height: 844 });
  const touch = await page.context().newCDPSession(page);
  await touch.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await table.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await third.focus();
  assert.equal(await opacity(up(rows.last())), "1");
  const touchStart = await third.getByText("3", { exact: true }).boundingBox();
  const touchEnd = await first.getByText("1", { exact: true }).boundingBox();
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: touchStart.x + touchStart.width / 2, y: touchStart.y + touchStart.height / 2 },
    ],
  });
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: touchEnd.x + touchEnd.width / 2, y: touchEnd.y + touchEnd.height / 2 - 8 }],
  });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  assert.deepEqual(await descriptions(), [
    "Additional service",
    "Monthly hosting",
    "Website delivery",
  ]);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await rows.nth(1).getByRole("button", { name: "Edit 2" }).click();
  await page.getByRole("button", { name: "Remove line", exact: true }).click();
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await page.waitForURL(/\/offers\/studio$/);
  await table.getByText("Additional service", { exact: true }).waitFor();
  assert.deepEqual(await rows.locator("td:nth-child(2)").allTextContents(), [
    "Additional service",
    "Website delivery",
  ]);
});

await test("Inline document discount retains decimal input and cancels without changing the offer", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(base + "/en/accounting/offers/studio");
  const discount = page.getByLabel("Document discount (%)", { exact: true });
  await discount.fill("");
  await discount.pressSequentially("1.5");
  assert.equal(await discount.inputValue(), "1.5");
  await discount.press("Enter");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.equal(await discount.inputValue(), "0");
  await discount.fill("1.5");
  await discount.press("Enter");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await page.getByRole("button", { name: "Save draft", exact: true }).waitFor({ state: "hidden" });
  assert.equal(await discount.inputValue(), "1.5");
});

await test("A time entry keeps the collaborator and rate exceptions across save", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(base + "/en/accounting/offers/studio");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Add line").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Description", { exact: true }).fill("Inspection");
  await dialog.getByRole("button", { name: "Per hour" }).click();
  const unit = dialog.getByLabel("Unit", { exact: true });
  await unit.selectOption("h");
  const duration = dialog.getByLabel("Duration", { exact: true });
  assert.equal(await duration.inputValue(), "1");
  await duration.fill("1.5");
  await unit.selectOption("min");
  assert.equal(await duration.inputValue(), "90");
  const collaborator = dialog.getByLabel("Collaborator", { exact: true });
  await collaborator.selectOption("alex");
  await button("Per unit").click();
  const quantity = dialog.getByLabel("Quantity", { exact: true });
  await quantity.fill("2.5");
  await unit.selectOption("kg");
  await button("Per hour").click();
  assert.equal(await duration.inputValue(), "90");
  assert.equal(await collaborator.inputValue(), "alex");
  await button("Per unit").click();
  assert.equal(await quantity.inputValue(), "2.5");
  assert.equal(await unit.inputValue(), "kg");
  await button("Per hour").click();
  await duration.fill("60");
  const groupPicker = dialog.getByLabel("Group", { exact: true });
  assert.equal(await groupPicker.inputValue(), "");
  await groupPicker.selectOption("new");
  await dialog.getByLabel("New group", { exact: true }).fill("Checks");
  await dialog.getByLabel("Unit price excl. tax (CHF/h)", { exact: true }).fill("120");
  await dialog.getByLabel("Discount (%)", { exact: true }).fill("10");
  await dialog.getByLabel("Tax rate (%)", { exact: true }).fill("2.6");
  await button("Apply").click();
  const person = page.getByLabel("Collaborator 4", { exact: true });
  await person.selectOption("sam");
  const rate = page.getByLabel("Default tax (%)", { exact: true });
  await rate.fill("7");
  await rate.blur();
  await button("Save draft").click();
  await button("Save draft").waitFor({ state: "hidden" });
  assert.equal(await person.inputValue(), "sam");
  await page.getByText("Tax 2.6 %", { exact: true }).waitFor();
  await page.getByText("Tax 7 %", { exact: true }).waitFor();
  const group = page.getByRole("button", { name: /Checks.*108/ });
  await group.click();
  assert.ok(await person.isHidden());
  await page.emulateMedia({ media: "print" });
  assert.ok(await person.isHidden());
  assert.ok(await page.getByText("Inspection", { exact: true }).isVisible());
});

await test("Offer recipient changes stay local until saved and appear in draft PDFs", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(base + "/en/accounting/offers/studio");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.getByRole("button", { name: /^Recipient / }).click();
  await button("Manual entry").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/Name or company/).fill("Manual recipient");
  await dialog.getByLabel(/Street/).fill("Test Street");
  await dialog.getByLabel(/City/).fill("Sion");
  await button("Apply recipient").click();
  await button("Recipient Manual recipient").waitFor();
  const [download] = await Promise.all([page.waitForEvent("download"), button("Download").click()]);
  assert.match(download.suggestedFilename(), /-draft.pdf$/);
  assert.equal(await button("Send").count(), 0);
  await button("Cancel").click();
  assert.equal(await button("Recipient Manual recipient").count(), 0);
});
