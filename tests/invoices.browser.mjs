import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";
import { openShowroomPlugin } from "./showroom-helpers.mjs";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";

await test("Invoice document discount survives save and Swiss QR preview renders both pages", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(base + "/en/accounting/invoices/delivery/edit");
  const discount = page.getByLabel("Document discount (%)", { exact: true });
  await discount.fill("");
  await discount.pressSequentially("1.5");
  assert.equal(await discount.inputValue(), "1.5");
  await page.getByRole("button", { name: /Save/ }).click();
  await page
    .locator("dl")
    .getByText(/Document discount/)
    .waitFor();

  assert.equal(await page.getByLabel("Document discount (%)", { exact: true }).inputValue(), "1.5");
  await page.goto(base + "/connectors/accounting-swiss-qr");
  await page.getByRole("heading", { name: "Accounting–Swiss QR", exact: true }).waitFor();
  await page
    .getByRole("region", { name: "Swiss QR invoice example" })
    .getByRole("button", { name: "Next PDF page", exact: true })
    .waitFor();
  assert.equal(await page.locator("canvas").count(), 2);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

await test("The preview sidebar follows the active plugin", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const navigation = page.getByRole("navigation", { name: "Preview navigation" });
  await page.goto(base + "/en/accounting");
  assert.deepEqual(await navigation.getByRole("link").allTextContents(), ["Offers", "Invoices"]);
  const driveIntegration = page.getByRole("checkbox", { name: "Drive integration", exact: true });
  await driveIntegration.uncheck();

  for (const [name, link] of [
    ["Customers", "Customer directory"],
    ["Projects", "Project directory"],
    ["Drive", "Drive directory"],
  ]) {
    await openShowroomPlugin(page, name);
    await navigation.getByRole("link", { name: link, exact: true }).waitFor();
    assert.deepEqual(await navigation.getByRole("link").allTextContents(), [link]);
    assert.equal(await driveIntegration.isChecked(), false);
  }

  await page.goBack();
  await navigation.getByRole("link", { name: "Project directory", exact: true }).waitFor();
  await page.goForward();
  await navigation.getByRole("link", { name: "Drive directory", exact: true }).waitFor();

  await page.goto(base + "/connectors/accounting-products");
  await page.getByRole("complementary", { name: "Preview controls" }).waitFor();
  assert.equal(await navigation.count(), 0);
});

await test("Accounting line tables put currency in headers and retain it in totals", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  for (const width of [1600, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of [
      "offers/studio",
      "offers/new",
      "invoices/delivery",
      "invoices/delivery/edit",
    ]) {
      await page.goto(base + "/en/accounting/" + route);
      const table = page.getByRole("table", { name: "Line items", exact: true });
      await table
        .getByRole("columnheader", { name: "Unit price excl. tax (CHF)", exact: true })
        .waitFor();
      assert.equal(
        await table.getByRole("columnheader", { name: "Net excl. tax (CHF)", exact: true }).count(),
        1,
      );
      const position = table
        .getByRole("columnheader", { name: "Position", exact: true })
        .locator("span")
        .first();
      assert.ok((await position.boundingBox()).width <= 1, "position label is visually hidden");
      assert.doesNotMatch(await table.locator("tbody").textContent(), /CHF/);
      assert.match(await page.locator('dl[aria-label="Totals"]').textContent(), /CHF/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
  }
});

await test("Invoice summary follows the document and is excluded from print", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(base + "/en/accounting/invoices/delivery");
  for (const width of [1600, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const summary = page.getByText("Outstanding", { exact: true });
    const table = page.getByRole("table", { name: "Line items" });
    assert.ok((await summary.boundingBox()).y > (await table.boundingBox()).y);
    await page.getByRole("button", { name: "Reorder line 1" }).waitFor();
    await page.emulateMedia({ media: "print" });
    assert.ok(await summary.isHidden());
    await page.emulateMedia({ media: "screen" });
  }
});
await test("Payments use the same inline controls for adding and editing", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1800, height: 900 } });
  await page.goto(base + "/en/accounting/invoices/delivery");
  const sections = page.getByRole("tablist", { name: "Invoice sections" });
  const linesTab = sections.getByRole("tab", { name: "Line items" });
  const paymentsTab = sections.getByRole("tab", { name: "Payments" });
  const lines = page.getByRole("tabpanel", { name: "Line items" });
  const payments = page.getByRole("tabpanel", { name: "Payments" });
  const article = page.getByRole("article");
  assert.equal(await linesTab.getAttribute("aria-selected"), "true");
  assert.ok(await lines.getByRole("table").isVisible());
  assert.equal(await payments.count(), 0);
  const sectionBox = await sections.boundingBox();
  assert.ok(sectionBox.y + sectionBox.height <= (await article.boundingBox()).y);

  await linesTab.press("ArrowRight");
  await paymentsTab.press("Enter");
  await page.waitForURL("**/invoices/delivery?section=payments");
  await payments.waitFor();
  await lines.waitFor({ state: "hidden" });
  assert.ok(await article.getByRole("heading", { name: "Website delivery" }).isVisible());
  assert.ok(await article.getByText("Outstanding", { exact: true }).isVisible());
  assert.ok(await page.getByRole("button", { name: "Actions", exact: true }).isVisible());
  await page.reload();
  await payments.waitFor();
  await page.goBack();
  await lines.waitFor();
  await page.goForward();
  await payments.waitFor();
  const add = payments.getByRole("button", { name: "Add payment" });
  const rows = payments.getByRole("listitem");
  const existing = rows.first();
  const edit = existing.getByRole("button", { name: "Edit payment" });
  const remove = existing.getByRole("button", { name: "Remove payment" });
  const original = await existing.innerText();
  const removeBox = await remove.boundingBox();

  await add.click();
  assert.equal(await rows.count(), 2);
  assert.ok((await add.isVisible()) && (await add.isDisabled()));
  assert.ok((await edit.isDisabled()) && (await remove.isDisabled()));
  const added = rows.last();
  const amount = added.getByLabel("Amount", { exact: true });
  assert.equal(await amount.inputValue(), "545.90");
  const amountBox = await amount.boundingBox();
  const saveBox = await added.getByRole("button", { name: "Save changes" }).boundingBox();
  const cancel = added.getByRole("button", { name: "Cancel" });
  assert.ok(amountBox.x > (await added.getByLabel("Payment date").boundingBox()).x);
  assert.ok(Math.abs(amountBox.x + amountBox.width - saveBox.x) <= 10);
  assert.equal((await cancel.boundingBox()).x, removeBox.x);
  await cancel.click();
  assert.equal(await rows.count(), 1);

  await edit.click();
  assert.equal(await rows.count(), 1);
  assert.ok((await add.isVisible()) && (await add.isDisabled()));
  assert.equal(await remove.count(), 0);
  const edited = existing.getByLabel("Amount", { exact: true });
  assert.equal(await edited.inputValue(), "200.00");
  await edited.fill("90");
  await linesTab.click();
  await page.waitForURL("**/invoices/delivery");
  await paymentsTab.click();
  assert.equal(await edited.inputValue(), "90");
  await existing.getByRole("button", { name: "Cancel" }).press("Enter");
  await edit.waitFor();
  assert.equal(await existing.innerText(), original);
  assert.ok((await add.isEnabled()) && (await remove.isEnabled()));

  await linesTab.click();
  const settle = page.getByRole("button", { name: "Settled" });
  await settle.click();
  await page.getByText("Paid", { exact: true }).waitFor();
  assert.equal(await settle.count(), 0);
  await page.keyboard.press("Escape");
  await paymentsTab.click();
  assert.equal(await rows.count(), 2);
  await payments.getByText(/CHF\s*545\.90/).waitFor();
  assert.ok(await add.isDisabled());
});

await test("Accounting groups offers and invoices and converts the accepted offer once", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(base + "/en/accounting");
  const sidebar = page.getByRole("navigation", { name: "Preview navigation" });
  await sidebar.getByRole("heading", { name: "Accounting", exact: true }).waitFor();
  assert.equal(await sidebar.getByRole("link", { name: "Accounting", exact: true }).count(), 0);
  const subpages = sidebar.getByRole("list", { name: "Accounting" });
  const offers = subpages.getByRole("link", { name: "Offers", exact: true });
  const invoices = subpages.getByRole("link", { name: "Invoices", exact: true });
  assert.equal(await offers.getAttribute("aria-current"), "page");
  await invoices.click();
  await page.waitForURL("**/en/accounting/invoices");
  assert.equal(await invoices.getAttribute("aria-current"), "page");
  assert.equal(await offers.getAttribute("aria-current"), null);
  await offers.click();
  await page.waitForURL("**/en/accounting/offers");
  const nav = page.getByRole("navigation", { name: "Accounting", exact: true });
  await nav.getByRole("link", { name: "Invoices", exact: true }).click();
  const filter = page.getByRole("button", { name: /^Filter by status/ });
  await filter.click();
  await page.getByRole("menuitemradio", { name: "Partially paid", exact: true }).click();
  await page.waitForURL(/invoicesStatus=partial/);
  await page.reload();
  await page.getByRole("link", { name: "INV-00001", exact: true }).waitFor();
  await filter.click();
  await page.getByRole("menuitemradio", { name: "Paid", exact: true }).click();
  await page.getByText("No invoices found.").waitFor();
  await page.goBack();
  await page.getByRole("link", { name: "INV-00001", exact: true }).waitFor();
  await page.goto(base + "/en/accounting/offers/studio");
  await page.getByRole("button", { name: "Actions", exact: true }).click();
  await page.getByRole("button", { name: "Accept", exact: true }).click();
  await page.getByRole("button", { name: "Create invoice", exact: true }).click();
  await page.getByRole("heading", { name: "INV-00002", exact: true }).waitFor();
  assert.equal(await invoices.getAttribute("aria-current"), "page");
  const converted = page.url();
  await page.goBack();
  await page
    .locator("article footer")
    .getByRole("button", { name: "Open invoice", exact: true })
    .click();
  await page.waitForURL(converted);
});
await test("Customer invoice on mobile supports issue, correction, explicit resend and settlement", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(base + "/en/customers/acme/accounting/invoices");
  const directory = page.getByRole("table", { name: "Invoices", exact: true });
  assert.equal(
    await directory.getByRole("columnheader", { name: "Customer", exact: true }).count(),
    0,
  );
  await page.getByRole("link", { name: "Create", exact: true }).click();
  assert.equal(
    await page.getByRole("combobox", { name: "Customer", exact: true }).inputValue(),
    "acme",
  );
  await page.getByLabel("Title", { exact: true }).fill("Installation");
  await page.getByRole("button", { name: "Add line", exact: true }).press("Enter");
  await page.getByLabel("Description", { exact: true }).fill("Delivery");
  await page.getByLabel("Unit price excl. tax (CHF)", { exact: true }).fill("690");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  const adjustment = page.getByText("Rounding adjustment", { exact: true }).locator("..");
  assert.match(await adjustment.innerText(), /\+.*0\.01/);
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  const paymentsTab = page.getByRole("tab", { name: "Payments" });
  assert.ok(await paymentsTab.isDisabled());
  await page.getByRole("button", { name: "Issue", exact: true }).click();
  await page.getByRole("button", { name: "Preview", exact: true }).waitFor();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page.locator("article footer").getByText("Sent", { exact: true }).waitFor();
  await paymentsTab.click();
  await page.getByRole("button", { name: "Add payment", exact: true }).click();
  await page.getByLabel("Amount", { exact: true }).fill("200.00");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.getByText("Partially paid", { exact: true }).waitFor();
  await page.getByRole("tab", { name: "Line items" }).click();
  await page.getByRole("button", { name: "Title: Installation" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Corrected installation");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.getByRole("heading", { name: "Corrected installation", exact: true }).waitFor();
  await page.getByRole("button", { name: "Download", exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Send", exact: true }).isEnabled(), true);
  await paymentsTab.click();
  await page.getByRole("button", { name: "Edit payment", exact: true }).click();
  await page.getByLabel("Amount", { exact: true }).fill("745.90");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.getByText("Paid", { exact: true }).waitFor();
  assert.ok(await page.getByRole("button", { name: "Add payment", exact: true }).isDisabled());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.getByRole("button", { name: "Remove payment", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByText("No payments recorded.").waitFor();
  await page.getByRole("button", { name: "Actions", exact: true }).click();
  await page.getByRole("button", { name: "Delete invoice", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await page.waitForURL("**/accounting/invoices");
});

await test("A converted offer keeps its recipient until edited and cannot send without email", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(base + "/en/accounting/offers/studio");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: /^Recipient / }).click();
  await button("Manual entry").click();
  await dialog.getByLabel(/Name or company/).fill("Quoted contact");
  await dialog.getByLabel(/Street/).fill("Test Street");
  await dialog.getByLabel(/City/).fill("Sion");
  await button("Apply recipient").click();
  await button("Save draft").click();
  await button("Reissue").click();
  await button("Send").waitFor();
  await button("Actions").click();
  await button("Accept").click();
  await button("Create invoice").click();
  await page.getByRole("heading", { name: "INV-00002", exact: true }).waitFor();
  await button("Recipient Quoted contact").click();
  await dialog.getByLabel(/Name or company/).fill("Billed contact");
  await dialog.getByLabel("Email", { exact: true }).fill("");
  await button("Apply recipient").click();
  await button("Save changes").click();
  await button("Issue").click();
  await button("Recipient Billed contact").waitFor();
  await button("Send").waitFor();
  assert.ok(await button("Send").isDisabled());
  assert.equal(await page.locator("article footer").getByText("Sent", { exact: true }).count(), 0);
});
