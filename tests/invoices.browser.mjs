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
  const unit = page.getByRole("textbox", { name: "Unit 1", exact: true });
  await unit.fill("u".repeat(64));
  await unit.press("End");
  await unit.pressSequentially("x");
  assert.equal(await unit.inputValue(), "u".repeat(64));
  await discount.fill("");
  await discount.pressSequentially("1.5");
  assert.equal(await discount.inputValue(), "1.5");
  await page.getByRole("button", { name: /Save/ }).click();
  await page.getByRole("row", { name: /Document discount/ }).waitFor();
  await page.getByRole("link", { name: "Edit", exact: true }).click();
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
      await table.getByRole("columnheader", { name: "Unit price (CHF)", exact: true }).waitFor();
      assert.equal(
        await table.getByRole("columnheader", { name: "Net (CHF)", exact: true }).count(),
        1,
      );
      const position = table
        .getByRole("columnheader", { name: "Position", exact: true })
        .locator("span");
      assert.ok((await position.boundingBox()).width <= 1, "position label is visually hidden");
      assert.doesNotMatch(await table.locator("tbody").textContent(), /CHF/);
      assert.match(await table.locator("tfoot").textContent(), /CHF/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
  }
});

await test("Invoice actions sit beside the document on desktop and stack on mobile", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1800, height: 900 } });
  await page.goto(base + "/en/accounting/invoices/delivery");
  const actions = page.getByRole("complementary", { name: "Actions", exact: true });
  const toggle = page.getByRole("button", { name: "Actions", exact: true });
  const invoice = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Website delivery" }) });
  const panel = await actions.boundingBox();
  const document = await invoice.boundingBox();
  assert.ok(panel.x >= document.x + document.width, "actions appear to the right of the invoice");
  assert.equal(panel.y, document.y);
  const heading = await actions
    .getByRole("heading", { name: "Actions", exact: true })
    .boundingBox();
  const remove = await actions.getByRole("button", { name: "Delete invoice" }).boundingBox();
  assert.ok(remove.x >= heading.x + heading.width);
  assert.ok(remove.y <= heading.y && remove.y + remove.height >= heading.y + heading.height);
  assert.equal(
    await actions.getByRole("button", { name: "Refresh customer details", exact: true }).count(),
    0,
  );
  for (const [role, name] of [
    ["link", "Edit"],
    ["button", "Preview"],
    ["button", "Download"],
    ["button", "Send"],
  ]) {
    const row = actions.getByRole(role, { name, exact: true });
    const style = await row.evaluate((element) => {
      const css = getComputedStyle(element);
      return [css.justifyContent, css.borderTopWidth];
    });
    assert.deepEqual(style, ["flex-start", "0px"], name);
  }

  // A blocked preview can be retried using the same controls.
  await page.evaluate(() => {
    const open = window.open;
    window.open = () => {
      window.open = open;
      return null;
    };
  });
  await actions.getByRole("button", { name: "Preview", exact: true }).click();
  await actions.getByRole("alert").waitFor();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    actions.getByRole("button", { name: "Download", exact: true }).click(),
  ]);
  assert.equal(download.suggestedFilename(), "INV-00001.pdf");
  await actions.getByRole("alert").waitFor({ state: "hidden" });

  await toggle.click();
  await page.reload();
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.ok((await invoice.boundingBox()).width > document.width);
  await toggle.click();
  await page.reload();
  await actions.waitFor();

  await page.setViewportSize({ width: 390, height: 844 });
  const mobilePanel = await actions.boundingBox();
  assert.ok(mobilePanel.y + mobilePanel.height <= (await invoice.boundingBox()).y);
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
  assert.ok(await page.getByRole("complementary", { name: "Actions", exact: true }).isVisible());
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
  const settle = page
    .getByRole("complementary", { name: "Actions" })
    .getByRole("button", { name: "Settled" });
  await settle.click();
  await page.getByText("Paid", { exact: true }).waitFor();
  assert.ok(await settle.isDisabled());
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
  await page.getByRole("button", { name: "Accept", exact: true }).click();
  await page.getByRole("button", { name: "Create invoice", exact: true }).click();
  await page.getByRole("heading", { name: "INV-00002", exact: true }).waitFor();
  assert.equal(await invoices.getAttribute("aria-current"), "page");
  const converted = page.url();
  await page.goBack();
  await page.getByRole("button", { name: "Open invoice", exact: true }).click();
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
  await page.getByRole("button", { name: "Entry", exact: true }).press("Enter");
  await page.getByLabel("Description 1", { exact: true }).fill("Delivery");
  await page.getByLabel("Unit price 1", { exact: true }).fill("690");
  await page.getByLabel("Tax (%) 1", { exact: true }).fill("8.1");
  const adjustment = page.getByRole("row", { name: /Rounding adjustment/ });
  assert.match(await adjustment.innerText(), /\+.*0\.01/);
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  const paymentsTab = page.getByRole("tab", { name: "Payments" });
  assert.ok(await paymentsTab.isDisabled());
  await page.getByRole("button", { name: "Issue", exact: true }).click();
  await page.getByRole("button", { name: "Preview", exact: true }).waitFor();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page
    .getByRole("complementary", { name: "Actions", exact: true })
    .getByText("Sent", { exact: true })
    .waitFor();
  await paymentsTab.click();
  await page.getByRole("button", { name: "Add payment", exact: true }).click();
  await page.getByLabel("Amount", { exact: true }).fill("200.00");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.getByText("Partially paid", { exact: true }).waitFor();
  await page.getByRole("link", { name: "Edit", exact: true }).click();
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
  await page.getByRole("button", { name: "Delete invoice", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await page.waitForURL("**/accounting/invoices");
});
