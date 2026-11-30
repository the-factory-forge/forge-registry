import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://localhost:3000";
let browser;
before(async () => {
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
});

for (const {
  path,
  key,
  status,
  option,
  column = "Status",
  cell = option,
  label = "Filter by status",
  clear = "All statuses",
  paged = false,
} of [
  { path: "/en/customers", key: "customers", status: "verified", option: "Verified" },
  { path: "/en/projects", key: "projects", status: "production", option: "Production" },
  {
    path: "/en/customers/acme/projects",
    key: "projects",
    status: "production",
    option: "Production",
  },
  { path: "/en/employees", key: "employees", status: "active", option: "Active", paged: true },
  {
    path: "/en/admin/products",
    key: "products",
    status: "private",
    option: "Private",
    paged: true,
  },
  {
    path: "/en/admin/blogs",
    key: "blog",
    status: "published",
    option: "Published",
    column: "Languages",
    cell: /Published/,
    paged: true,
  },
  { path: "/en/account?tab=security", key: "keys", status: "expired", option: "Expired" },
  {
    path: "/en/admin/menus/items",
    key: "menuVisibility",
    status: "hidden",
    option: "Hidden",
    column: "Visible on menu",
    cell: "No",
    label: "Filter by visibility",
    clear: "All visibility states",
  },
  {
    path: "/en/admin/menus/items",
    key: "menuAvailability",
    status: "available",
    option: "Available",
    column: "Sold out",
    cell: "No",
    label: "Filter by availability",
    clear: "All availability states",
  },
]) {
  void test(`filters ${column} in ${path} with URL history`, async (t) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    t.after(() => page.close());
    page.setDefaultTimeout(7000);
    const url = new URL(path, base);
    const param = key + "Status";
    url.searchParams.set(param, "unknown");
    if (paged) url.searchParams.set(key + "Page", "2");
    url.searchParams.set("keep", "notes");
    url.hash = "records";
    await page.goto(url.href);
    const trigger = (name) => page.getByRole("button", { name, exact: true });
    const menuItem = (name) => page.getByRole("menuitemradio", { name, exact: true });
    await trigger(label).press("Enter");
    assert.equal(await menuItem(clear).getAttribute("aria-checked"), "true");
    await menuItem(option).press("Enter");
    await page.waitForURL((next) => next.searchParams.get(param) === status);
    await trigger(`${label}: ${option}`).waitFor();
    const current = new URL(page.url());
    assert.equal(current.searchParams.get("keep"), "notes");
    assert.equal(current.hash, "#records");
    if (paged) assert.equal(current.searchParams.has(key + "Page"), false);

    const heading = page.getByRole("columnheader", { name: column, exact: true }).first();
    const columnNumber = await heading.evaluate((node) => node.cellIndex + 1);
    const cells = heading
      .locator("xpath=ancestor::table")
      .locator(`tbody tr:visible td:nth-child(${columnNumber})`);
    await cells.first().waitFor();
    for (const text of await cells.allTextContents()) {
      if (typeof cell === "string") assert.equal(text.trim(), cell);
      else assert.match(text, cell);
    }
    await page.reload();
    await trigger(`${label}: ${option}`).click();
    assert.equal(await menuItem(option).getAttribute("aria-checked"), "true");
    await menuItem(clear).click();
    await page.waitForURL((next) => !next.searchParams.has(param));
    await page.goBack();
    await trigger(`${label}: ${option}`).waitFor();
    await page.goForward();
    await trigger(label).waitFor();
  });
}
