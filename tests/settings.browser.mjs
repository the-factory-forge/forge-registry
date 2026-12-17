import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";

await test("company edits stay inline and payment confirmation belongs to the issuer", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  await page.goto((process.env.TEST_BASE_URL ?? "http://127.0.0.1:4617") + "/settings");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const field = (name) => page.getByRole("textbox", { name, exact: true });
  const save = async () => {
    await button("Save").click();
    await page.getByText("Changes saved.").waitFor();
  };
  await button("Edit").click();
  await field("City").fill("Bern");
  await button("Cancel").click();
  assert.equal(await field("City").inputValue(), "Lausanne");
  await field("City").fill("Sion");
  await save();
  await button("Accounting").click();
  await page.getByText(/1000 Sion/).waitFor();
  await field("IBAN").fill("CH00");
  await field("Payment terms").fill("30 days");
  await page.getByRole("checkbox").check();
  await button("Save").click();
  await page.getByRole("alert").waitFor();
  await field("IBAN").fill("CH93 0076 2011 6238 5295 7");
  assert.equal(await page.getByRole("checkbox").isChecked(), false);
  await page.getByRole("checkbox").check();
  await save();
  await page.getByText("Payee and IBAN confirmed.").waitFor();
  await field("Payment terms").fill("60 days");
  await button("Cancel").click();
  assert.equal(await field("Payment terms").inputValue(), "30 days");
  await button("Contact").click();
  await field("City").fill("Basel");
  await save();
  await button("Accounting").click();
  await page.getByRole("checkbox").waitFor();
  await page.setViewportSize({ width: 320, height: 740 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});
