import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
const path = "/multilingual-layout";
const opacity = (control) => control.evaluate((element) => getComputedStyle(element).opacity);

async function preview(t, mobile = false) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: mobile ? 390 : 1280, height: 900 },
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  return page;
}

await test("pinning detaches the active tab, keeps drafts and restores its order and focus", async (t) => {
  const page = await preview(t);
  await page.goto(base);
  const link = page
    .getByRole("region", { name: "Examples", exact: true })
    .locator(`a[href="${path}"]`);
  await link.waitFor();
  await page.getByRole("button", { name: "Layout", exact: true }).click();
  await link.click();
  await page.getByRole("heading", { name: "Multilingual layout" }).waitFor();
  await page.getByRole("button", { name: "Dark mode", exact: true }).click();
  const tabs = page.getByRole("tab");
  const english = page.getByRole("tab", { name: "English" });
  const standardWidth = (await english.boundingBox()).width;
  const french = page.getByRole("tab", { name: "Français" });
  const pin = page.getByRole("button", { name: "Pin Français", exact: true });
  const unpin = page.getByRole("button", { name: "Unpin Français" });
  const title = (code) => page.locator(`input[lang="${code}"]`);
  await french.hover();
  assert.equal(await pin.count(), 0);
  await french.click();
  await title("fr").fill("Carnet");
  await english.hover();
  assert.equal(await opacity(pin), "0");
  const tab = await french.boundingBox();
  await french.hover();
  assert.equal(await opacity(pin), "1");
  assert.deepEqual(await french.boundingBox(), tab);
  const badge = await pin.locator("svg").boundingBox();
  assert.equal(badge.x + badge.width, tab.x + tab.width);
  assert.equal(badge.y, tab.y);
  await pin.click();
  await unpin.waitFor();
  assert.equal((await english.boundingBox()).width, standardWidth);
  assert.deepEqual(await tabs.allTextContents(), ["English", "Deutsch"]);
  await page.getByRole("tab", { name: "Deutsch", selected: true }).waitFor();
  assert.equal(await title("fr").inputValue(), "Carnet");

  await title("de").fill("Notizen");
  const left = await title("fr").boundingBox();
  const right = await title("de").boundingBox();
  assert.ok(left.x + left.width < right.x);
  assert.equal(left.y, right.y);
  assert.equal(await opacity(unpin), "1");
  await english.click();
  await title("en").waitFor();
  assert.equal(await title("fr").inputValue(), "Carnet");
  await page.goBack();
  assert.equal(await title("de").inputValue(), "Notizen");
  await page.goForward();
  await title("en").waitFor();
  await page.reload();
  await title("en").waitFor();
  await title("fr").waitFor();

  await unpin.click();
  await french.waitFor();
  assert.deepEqual(await tabs.allTextContents(), ["English", "Français", "Deutsch"]);
  assert.equal(await french.getAttribute("aria-selected"), "true");
  assert.equal(await french.getAttribute("tabindex"), "0");
  assert.ok(await french.evaluate((element) => document.activeElement === element));
  assert.equal(await title("en").count(), 0);
  await page.keyboard.press("Tab");
  assert.equal(await opacity(pin), "1");
  await page.keyboard.press("Enter");
  await unpin.waitFor();
  await title("de").waitFor();
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await title("en").waitFor();
});

await test("touch users can pin without hover and compare stacked translations", async (t) => {
  const page = await preview(t, true);
  await page.goto(base + path + "?active=unknown&pinned=unknown");
  const pin = page.getByRole("button", { name: "Pin English" });
  assert.equal(await opacity(pin), "1");
  await pin.tap();
  await page.getByRole("tab", { name: "Français", selected: true }).waitFor();
  const top = await page.locator('textarea[lang="en"]').boundingBox();
  const bottom = await page.locator('input[lang="fr"]').boundingBox();
  assert.ok(top.y + top.height < bottom.y);
  assert.equal(top.x, bottom.x);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.getByRole("button", { name: "Unpin English" }).tap();
  await pin.waitFor();
  assert.equal(new URL(page.url()).search, "");
});
