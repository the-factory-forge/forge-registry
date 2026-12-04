import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://localhost:3000";
const legacy = "90000000-0000-4000-8000-000000000001";
const stationery = "00000000-0000-4000-8000-000000000001";
const studio = "b1000000-0000-4000-8000-000000000012";

await test("the shared manager replaces used categories across Blogs, Products and Time Tracking", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.addInitScript((id) => {
    if (localStorage.getItem("forge-demo-time-v1")) return;
    localStorage.setItem(
      "forge-demo-time-v1",
      JSON.stringify({
        categories: [
          {
            id,
            parentId: null,
            version: 1,
            name: "Ideas & practice",
            translations: { fr: "Pratique" },
          },
          {
            id: "90000000-0000-4000-8000-000000000002",
            parentId: id,
            version: 1,
            name: "Design",
            translations: {},
          },
        ],
        entries: [
          {
            id: "kept",
            employeeId: "user",
            projectId: "website",
            start: 0,
            end: 60000,
            categoryId: id,
          },
        ],
      }),
    );
  }, legacy);
  await page.goto(base + "/en/admin/products/categories");
  await page.waitForURL(base + "/categories");
  const tree = page.getByRole("navigation", { name: "Categories", exact: true });
  const category = (name) => tree.getByRole("button", { name, exact: true });
  async function replace(from, to) {
    await category(from).click();
    await page.getByRole("button", { name: "Delete category", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Delete category", exact: true });
    await dialog
      .getByRole("combobox", { name: "Replacement category" })
      .selectOption({ label: to });
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    await category(from).waitFor({ state: "hidden" });
  }
  await category("Ideas & practice-1").waitFor();
  await replace("Ideas & practice", "Ideas & practice-1");
  await category("Design-1").waitFor();
  await replace("Stationery", "Ideas & practice-1");
  await replace("Ideas & practice-1", "Inside the studio");
  await category("Notebooks").waitFor();
  await page.reload();
  await category("Design-1").waitFor();
  assert.equal(await category("Ideas & practice-1").count(), 0);
  assert.equal(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("forge-demo-time-v1")).entries[0].categoryId,
    ),
    studio,
  );

  await page.goto(base + "/en/blogs?category=ideas-practice&search=work");
  await page.waitForURL(
    (url) => !url.searchParams.has("category") && url.searchParams.get("search") === "work",
  );
  await page.getByRole("link", { name: /Inside the studio \(3\)/ }).waitFor();
  await page.goto(base + "/en/products?category=" + stationery + "&catalogSearch=notebook");
  await page.waitForURL(
    (url) =>
      !url.searchParams.has("category") && url.searchParams.get("catalogSearch") === "notebook",
  );
  await page
    .getByRole("link", { name: /Linen notebook/ })
    .first()
    .waitFor();
  await page.goto(base + "/en/products/linen-notebook");
  await page.getByText(/Inside the studio.*Notebooks|Notebooks.*Inside the studio/).waitFor();
});
