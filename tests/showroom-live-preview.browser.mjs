import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";
const demos = {
  "/action-toast": ["action-toast"],
  "/buttons": ["buttons", "cta-button", "share-button"],
  "/cookie-banner": ["cookie-banner", "manage-cookies-button"],
  "/copy-email-button": ["copy-email-button"],
  "/en/time/categories": ["category-editor"],
  "/fr/time/categories": ["category-editor"],
  "/icon-tooltip": ["icon-tooltip"],
  "/image-crop": ["image-crop"],
  "/native-select": ["native-select"],
  "/newsletter": ["newsletter"],
  "/section-anchor": ["section-anchor"],
  "/status": ["status", "status-picker"],
  "/subpage-sidebar": ["subpage-sidebar"],
  "/table-pagination": [
    "data-table",
    "table-pagination",
    "table-search",
    "table-sort",
    "table-status-filter",
    "table-selection",
  ],
  "/table-search": ["table-search", "data-table", "table-sort"],
};

await test("each component preview has one install item and copies its own command on mobile", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);

  for (const [path, items] of Object.entries(demos)) {
    await page.goto(base + path);
    const captions = page.locator("figure > figcaption").filter({ hasText: "Live preview" });
    assert.deepEqual(
      await captions.locator("code").allTextContents(),
      items.map((item) => `pnpm dlx shadcn add @forge/${item}`),
      path,
    );
    assert.ok(
      await captions.evaluateAll((elements) =>
        elements.every((element) => element.scrollWidth <= element.clientWidth),
      ),
      path,
    );
    if (path === "/buttons" || path === "/table-pagination") {
      for (const [index, item] of items.entries()) {
        await captions
          .nth(index)
          .getByRole("button", { name: /^Copy install command/ })
          .click();
        await page.waitForFunction(
          async (command) => (await navigator.clipboard.readText()) === command,
          `pnpm dlx shadcn add @forge/${item}`,
        );
      }
    }
  }
});
