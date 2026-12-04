import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";
import { openPreviewControls } from "./showroom-helpers.mjs";

const baseURL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";
const plugins = [
  {
    route: "/en/admin/blogs",
    control: "Directory state",
    search: "Search posts",
    pagination: true,
  },
  {
    route: "/en/employees",
    control: "Directory state",
    search: "Search employees",
    pagination: true,
  },
  { route: "/en/customers", control: "Directory state", search: "Search customers" },
  {
    route: "/en/admin/products",
    control: "List state",
    search: "Search products",
    pagination: true,
  },
  { route: "/en/projects", control: "Directory state", search: "Search projects" },
  {
    route: "/en/admin/menus/items",
    control: "Directory state",
    search: "Search menu items",
    replacesClient: true,
  },
];

void test("plugin tables retain headers, loaded rows and paging through loading, empty and error states", async (t) => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const plugin of plugins) {
    await page.goto(baseURL + plugin.route);
    await page.locator('[data-preview-ready="true"]').waitFor();
    await openPreviewControls(page);
    const table = page.locator("main table").first();
    const state = page.getByRole("group", { name: plugin.control, exact: true });
    const changeState = (name) => state.getByRole("button", { name, exact: true }).click();
    assert.deepEqual(await state.getByRole("button", { pressed: true }).allTextContents(), [
      "Ready",
    ]);
    await table.locator("tbody tr").first().waitFor();
    await page.waitForFunction(
      () => document.querySelector("main table")?.getAttribute("aria-busy") !== "true",
    );
    const headers = await table.getByRole("columnheader").allTextContents();
    const rows = await table.locator("tbody tr").allTextContents();
    const tableHandle = await table.elementHandle();
    const headerTop = () =>
      table.locator("thead").evaluate((element) => element.getBoundingClientRect().top + scrollY);
    assert.ok(headers.length >= 3);
    for (const dark of [false, true]) {
      const toggle = page.shell.getByRole("button", { name: "Dark mode", exact: true });
      if ((await toggle.getAttribute("aria-pressed")) !== String(dark)) await toggle.click();
      for (const width of [1440, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        const headerY = await headerTop();
        await changeState("Loading");
        await page.locator('main table[aria-busy="true"]').waitFor();
        if (plugin.replacesClient) {
          // A new client is a new data scope; its predecessor's rows must not leak.
          assert.equal(await table.locator("tbody td[colspan]").count(), 1);
          assert.match(await table.locator("tbody").innerText(), /Loading/);
        } else {
          assert.deepEqual(await table.locator("tbody tr").allTextContents(), rows, plugin.route);
        }
        assert.equal(await headerTop(), headerY, `${plugin.route} at ${width}px`);
        const mutations = table.getByRole("button", {
          name: /Delete|Remove|Send verification|Reorder|Publication status/,
        });
        for (const button of await mutations.all())
          assert.equal(await button.isDisabled(), true, plugin.route);
        if (plugin.pagination)
          assert.equal(await page.locator("main nav button:not(:disabled)").count(), 0);
        await changeState("Error");
        await table.getByRole("alert").first().locator('svg[aria-hidden="true"]').waitFor();
        assert.deepEqual(await table.getByRole("columnheader").allTextContents(), headers);
        assert.equal(await headerTop(), headerY, `${plugin.route} at ${width}px`);
        await changeState("Ready");
        await table.getByRole("alert").waitFor({ state: "hidden" });
        await page.waitForFunction(
          () => document.querySelector("main table")?.getAttribute("aria-busy") !== "true",
        );
        await page.getByRole("button", { name: plugin.search, exact: true }).click();
        const search = page.getByRole("searchbox", { name: plugin.search, exact: true });
        await search.fill("no-matching-record-123");
        assert.deepEqual(await table.getByRole("columnheader").allTextContents(), headers);
        assert.equal(await table.locator("tbody tr").count(), 1, plugin.route);
        assert.equal(await table.locator("tbody td[colspan]").count(), 1);
        assert.equal(await tableHandle.evaluate((node) => node.isConnected), true);
        await changeState("Loading");
        await page.locator('main table[aria-busy="true"]').waitFor();
        assert.equal(await table.locator("tbody").getByRole("row").count(), 1);
        await table
          .getByRole("status")
          .filter({ hasText: /Loading/ })
          .locator('svg[aria-hidden="true"]')
          .waitFor();
        assert.deepEqual(await table.getByRole("columnheader").allTextContents(), headers);
        await changeState("Ready");
        await page.waitForFunction(
          () => document.querySelector("main table")?.getAttribute("aria-busy") !== "true",
        );
        if (plugin.pagination)
          assert.equal(
            await page
              .locator("main nav")
              .filter({ has: page.getByRole("button", { name: "Next", exact: true }) })
              .count(),
            1,
          );
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
        );
        if (plugin.route === "/en/admin/blogs")
          await page.screenshot({
            path: `/private/tmp/persistent-blogs-${dark ? "dark" : "light"}-${width}.png`,
            fullPage: true,
            animations: "disabled",
          });
        await search.fill("");
        await search.blur();
      }
    }
    if (plugin.route === "/en/employees") {
      await page.getByLabel("Preview as").selectOption("employee");
      assert.equal(await page.locator("main table").count(), 0);
    }
    if (plugin.route === "/en/admin/menus/items") {
      await changeState("Empty");
      assert.deepEqual(await state.getByRole("button", { pressed: true }).allTextContents(), [
        "Empty",
      ]);
      await page.waitForFunction(
        () => document.querySelector("main table")?.getAttribute("aria-busy") !== "true",
      );
      assert.equal(await table.locator("tbody tr").count(), 1);
      assert.match(await table.innerText(), /No menu items/);
      await changeState("Error");
      await table.getByRole("button", { name: "Retry", exact: true }).click();
      await table.getByRole("alert").waitFor();
      assert.equal(await tableHandle.evaluate((node) => node.isConnected), true);
    }
  }
  assert.deepEqual(errors, []);
});
