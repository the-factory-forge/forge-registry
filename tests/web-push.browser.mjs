import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";

void test("notification preview is keyboard accessible and never registers a device", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const [width, theme] of [
    [390, "light"],
    [1280, "dark"],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.addInitScript((value) => {
      localStorage.setItem("forge:showroom:appearance:theme", value);
      window.calls = [];
      Notification.requestPermission = () => window.calls.push("permission");
      navigator.serviceWorker.register = () => window.calls.push("worker");
    }, theme);
    await page.goto(base + "/?category=Core");
    await page.locator('a[href="/notifications"]').first().click();
    await page.waitForURL("**/notifications");
    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Enable", exact: true }).press("Enter");
    await main.getByText("Enabled on this device.").waitFor();
    await main.getByRole("button", { name: "Disable", exact: true }).press("Space");
    await main.getByText("Off on this device.").waitFor();
    assert.deepEqual(await page.evaluate(() => window.calls), []);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    await page.close();
  }
});
