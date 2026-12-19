import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "playwright";
import { createServer } from "vite";

await test("Accounting document editors", async (t) => {
  const server = await createServer({
    configFile: false,
    optimizeDeps: { entries: ["tests/fixtures/accounting-editor.html"] },
    cacheDir: "node_modules/.vite-accounting-editor",
    resolve: { tsconfigPaths: true },
    server: { host: "127.0.0.1", port: 0 },
  });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (error) => t.diagnostic(error.message));
  await page.goto(server.resolvedUrls.local[0] + "tests/fixtures/accounting-editor.html");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await t.test("Refreshing before typing exits the previous inline field", async () => {
    await button("Description 1: A").click();
    const field = page.getByRole("textbox", { name: "Description 1", exact: true });
    await field.waitFor();
    await page.evaluate(() => window.renderDetail(true));
    await button("Description 2: A").waitFor();
    assert.equal(await field.count(), 0);
    await button("Description 1: B").waitFor();
    assert.equal(await button("Save draft").count(), 0);
  });
  await t.test("A refreshed offer cannot apply or remove a stale line by position", async () => {
    await page.evaluate(() => window.renderDetail(false));
    await button("Description 2: B").waitFor();
    await button("Edit 1").click();
    const dialog = page.getByRole("dialog");
    const description = dialog.getByRole("textbox", { name: "Description", exact: true });
    assert.equal(await description.inputValue(), "A");
    await description.fill("A changed");
    await page.evaluate(() => window.renderDetail(true));
    await page.locator('button[aria-label="Description 1: B"]').waitFor({ state: "attached" });
    assert.equal(await description.inputValue(), "A changed");
    assert.ok(await button("Apply").isDisabled());
    assert.ok(await button("Remove line").isDisabled());
    await dialog.getByRole("alert").waitFor();
    await dialog.locator("form").evaluate((form) => form.requestSubmit());
    await button("Cancel").press("Enter");
    assert.equal(await button("Save draft").count(), 0);
    await button("Description 1: B").waitFor();
    await button("Description 2: A").waitFor();
    await button("Edit 2").click();
    await description.fill("A changed");
    await button("Apply").press("Enter");
    await button("Description 1: B").waitFor();
    await button("Description 2: A changed").waitFor();
    const region = page.getByRole("region", { name: "Offer title" });
    assert.match(await region.getAttribute("aria-labelledby"), /^factory-/);
  });
  await t.test(
    "Refreshing during a recipient edit prevents applying the previous address",
    async () => {
      await page.reload();
      await button("Description 1: A").waitFor();
      await page.getByRole("button", { name: /^Recipient/ }).click();
      const dialog = page.getByRole("dialog");
      const email = dialog.locator('input[type="email"]');
      await email.fill("modified@example.test");
      await page.evaluate(() => window.renderDetail(true));
      await dialog.getByRole("alert").waitFor();
      assert.equal(await email.inputValue(), "modified@example.test");
      assert.ok(await button("Apply recipient").isDisabled());
      await dialog.locator("form").evaluate((form) => form.requestSubmit());
      await page.keyboard.press("Escape");
      await button("Description 1: B").waitFor();
      assert.equal(await button("Save draft").count(), 0);
    },
  );
  await t.test("Offers and converted invoices show their own recipient and currency", async () => {
    await page.evaluate(() => window.renderEditors());
    await page.locator("form").nth(1).waitFor();
    for (const form of await page.locator("form").all()) {
      assert.match(await form.locator("address").innerText(), /Other recipient\s+Other street 5/);
      assert.equal(await form.locator('a[href="/owner"]').count(), 0);
      assert.equal(await form.getByLabel("Default tax (%)").inputValue(), "0");
    }
  });
  await t.test(
    "Catalog selection inherits the current tax and respects explicit zero",
    async () => {
      await page.evaluate(() => window.renderCHF());
      const rate = page.getByLabel("Default tax (%)");
      await rate.fill("7");
      await rate.press("Enter");
      await button("Add line").click();
      const dialog = page.getByRole("dialog");
      for (const [name, tax] of [
        ["Standard", 7],
        ["Exempt", 0],
      ]) {
        await dialog.getByRole("combobox", { name: /Search or browse/ }).press("ArrowDown");
        await button(name).press("Enter");
        assert.equal(
          Number(await dialog.getByLabel("Tax rate (%)", { exact: true }).inputValue()),
          tax,
        );
      }
      await button("Cancel").press("Enter");
    },
  );
  await t.test(
    "Both lists link the owner and display a different recipient as plain text",
    async () => {
      await page.evaluate(() => window.renderLists());
      await page.getByRole("table").nth(1).waitFor();
      for (const table of await page.getByRole("table").all()) {
        assert.equal(await table.locator('a[href="/owner"]').innerText(), "Original customer");
        assert.equal(await table.getByRole("link", { name: "Other recipient" }).count(), 0);
        assert.match(await table.innerText(), /Other recipient/);
      }
    },
  );
  await t.test("Enter applies the default tax without submitting the form", async () => {
    await page.evaluate(() => window.renderCHF());
    const rate = page.getByLabel("Default tax (%)");
    await page.getByText("Tax 8.1 %", { exact: true }).waitFor();
    await page.getByLabel("Title", { exact: true }).fill("Updated");
    await rate.fill("7");
    await rate.press("Enter");
    assert.equal(await page.evaluate(() => window.saves.length), 0);
    await page.getByText("Tax 7 %", { exact: true }).waitFor();
    await button("Save draft").click();
    await page.waitForFunction(() => window.saves.length === 1);
    const [owner, input] = await page.evaluate(() => window.saves[0]);
    assert.equal(owner, "owner");
    assert.equal(input.pricing.defaultTaxBps, 700);
    assert.deepEqual(
      input.lines.map((line) => line.taxBps),
      [700, 700],
    );
  });
  await t.test(
    "A missing recipient email blocks delivery even when the owner has an email",
    async () => {
      await page.evaluate(() => window.renderIssued());
      assert.ok(await button("Send").isDisabled());
      await page.getByText("Email is required only for sending.").waitFor();
    },
  );
});
