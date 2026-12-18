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
            categoryIds: ["90000000-0000-4000-8000-000000000002", id],
          },
        ],
      }),
    );
  }, legacy);
  await page.goto(base + "/en/admin/products/categories");
  await page.waitForURL(base + "/categories/new");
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
  assert.deepEqual(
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

await test("the category manager creates at the selected level and persists drag and keyboard moves", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(base + "/categories");
  const tree = page.getByRole("navigation", { name: "Categories", exact: true });
  const category = (name) => tree.getByRole("button", { name, exact: true });
  const row = (name) =>
    tree
      .locator("[data-category-row]")
      .filter({ has: page.getByRole("button", { name, exact: true }) });
  const branch = (name) =>
    tree.locator("li").filter({ has: page.getByRole("button", { name, exact: true }) });
  const handle = (name) => tree.getByRole("button", { name: `Move ${name}`, exact: true });
  const name = page.getByRole("textbox", { name: "Name (English)" });
  const save = page.getByRole("button", { name: "Save", exact: true });

  await page.waitForURL(base + "/categories/new");
  await category("Inside the studio").click();
  await page.getByRole("heading", { name: "Categories", exact: true }).hover();
  await category("Inside the studio").blur();
  assert.equal(
    await handle("Inside the studio").evaluate((button) => getComputedStyle(button).opacity),
    "1",
  );
  await page.getByRole("button", { name: "Category", exact: true }).click();
  await name.fill("Testing");
  await save.click();
  await category("Testing").waitFor();
  assert.equal(
    await category("Testing").evaluate(
      (button) => button.closest("li").parentElement.parentElement.tagName,
    ),
    "NAV",
  );
  await tree.getByRole("button", { name: "Add subcategory to Testing", exact: true }).click();
  await page.waitForURL(
    (url) => url.pathname === "/categories/new" && url.searchParams.has("parent"),
  );
  const selected = tree.locator('[aria-current="page"]');
  assert.equal(await selected.innerText(), "New category");
  assert.equal(await page.getByRole("combobox", { name: "Parent category" }).count(), 0);
  await page.reload();
  await name.fill("Second child");
  assert.equal(await selected.innerText(), "Second child");
  await branch("Testing").locator('ul [aria-current="page"]').waitFor();
  await name.clear();
  assert.equal(await selected.innerText(), "New category");
  await name.fill("Second child");
  await save.click();
  await branch("Testing").getByRole("button", { name: "Second child", exact: true }).waitFor();

  const dragPreview = page.locator("[data-category-drag-preview]");
  const saving = page.getByRole("status").filter({ hasText: /^Saving…$/ });
  const firstParent = tree.locator("ul").first().locator("> li").first();
  const visibleGrips = () =>
    tree
      .locator('button[aria-label^="Move "]')
      .evaluateAll((buttons) =>
        buttons
          .filter((button) => getComputedStyle(button).opacity !== "0")
          .map((button) => button.ariaLabel),
      );
  async function panelPositions() {
    return Promise.all([
      tree.evaluate((nav) => nav.getBoundingClientRect().top + window.scrollY),
      name.evaluate((input) => input.closest("form").getBoundingClientRect().top + window.scrollY),
    ]);
  }
  async function drop(source, target, relativeY, { cancel = false, duringSave } = {}) {
    await row(target).scrollIntoViewIfNeeded();
    await handle(source).scrollIntoViewIfNeeded();
    const from = await handle(source).boundingBox();
    const to = await row(target).boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    assert.equal(await dragPreview.count(), 0);
    await page.mouse.move(from.x + from.width / 2 + 8, from.y + from.height / 2);
    await dragPreview.waitFor();
    assert.equal(await dragPreview.textContent(), source);
    assert.equal(
      await dragPreview.evaluate((element) => getComputedStyle(element).pointerEvents),
      "none",
    );
    const started = await dragPreview.boundingBox();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height * relativeY, { steps: 8 });
    const moved = await dragPreview.boundingBox();
    assert.ok(started.x !== moved.x || started.y !== moved.y);
    if (cancel) {
      await page.keyboard.press("Escape");
      await dragPreview.waitFor({ state: "hidden" });
    }
    const positions = await panelPositions();
    await page.mouse.up();
    await dragPreview.waitFor({ state: "hidden" });
    if (!cancel) {
      await saving.waitFor();
      await duringSave?.();
      assert.deepEqual(await panelPositions(), positions);
      await saving.waitFor({ state: "hidden" });
      assert.deepEqual(await panelPositions(), positions);
    }
  }

  const grip = handle("Client work");
  const gripOpacity = () => grip.evaluate((button) => getComputedStyle(button).opacity);
  await page.getByRole("heading", { name: "Categories", exact: true }).hover();
  assert.equal(await gripOpacity(), "0");
  await category("Client work").focus();
  assert.equal(await gripOpacity(), "1");
  await page.keyboard.press("Shift+Tab");
  assert.equal(await gripOpacity(), "1");
  await grip.blur();
  await row("Client work").hover();
  assert.equal(await gripOpacity(), "1");
  await page.getByRole("heading", { name: "Categories", exact: true }).hover();
  assert.equal(await gripOpacity(), "0");
  await row("Client work").hover();
  assert.equal(
    await tree
      .getByRole("button", { name: "Add subcategory to Client work" })
      .evaluate((button) => getComputedStyle(button).opacity),
    "1",
  );
  await drop("Testing", "Client work", 0.25, { cancel: true });
  assert.equal(
    await tree
      .locator("ul")
      .first()
      .locator("> li")
      .first()
      .getByRole("button", {
        name: "Client work",
        exact: true,
      })
      .count(),
    1,
  );
  await drop("Testing", "Client work", 0.25, {
    duringSave: async () => {
      assert.equal(
        await firstParent.getByRole("button", { name: "Testing", exact: true }).count(),
        1,
      );
      await page.mouse.move(0, 0);
      assert.deepEqual(await visibleGrips(), ["Move Second child"]);
    },
  });
  await firstParent.getByRole("button", { name: "Testing", exact: true }).waitFor();
  const movedChild = branch("Testing").getByRole("button", { name: "Planning", exact: true });
  await drop("Planning", "Testing", 0.5, {
    duringSave: async () => assert.equal(await movedChild.count(), 1),
  });
  await movedChild.waitFor();

  await category("Planning").click();
  await name.fill("Unsaved planning name");
  await handle("Planning").press("ArrowUp");
  const children = branch("Testing").locator("ul > li [data-category-row]");
  await children.first().getByRole("button", { name: "Planning", exact: true }).waitFor();
  await saving.waitFor({ state: "hidden" });
  assert.equal(await name.inputValue(), "Unsaved planning name");

  await page.getByRole("checkbox", { name: "Simulate action failures" }).check();
  const positionsBeforeFailure = await panelPositions();
  await handle("Planning").press("ArrowDown");
  await saving.waitFor();
  assert.equal(
    await children.first().getByRole("button", { name: "Second child", exact: true }).count(),
    1,
  );
  await page.getByText("Could not move the category. Try again.", { exact: true }).waitFor();
  assert.deepEqual(await panelPositions(), positionsBeforeFailure);
  assert.equal(
    await children.first().getByRole("button", { name: "Planning", exact: true }).count(),
    1,
  );
  await name.fill("Planning");
  await page.mouse.move(0, 0);
  await page.reload();
  await children.first().getByRole("button", { name: "Planning", exact: true }).waitFor();
  assert.deepEqual(await visibleGrips(), ["Move Planning"]);

  await drop("Notebooks", "Testing", 0.5);
  await branch("Testing").getByRole("button", { name: "Notebooks", exact: true }).waitFor();
  await page.getByRole("checkbox", { name: "Read-only" }).check();
  assert.equal(await tree.getByRole("button", { name: /^Move |^Add subcategory to / }).count(), 0);

  await page.goto(base + "/en/products/linen-notebook");
  await page.getByText(/Testing.*Notebooks|Notebooks.*Testing/).waitFor();
  assert.equal(await page.getByText(/Stationery.*Notebooks|Notebooks.*Stationery/).count(), 0);
});

await test("category edits survive navigation within the page when storage is blocked", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
  });
  await page.goto(base + "/categories/new");
  const tree = page.getByRole("navigation", { name: "Categories", exact: true });
  const name = page.getByRole("textbox", { name: "Name (English)" });
  const created = tree.getByRole("button", { name: "Temporary category", exact: true });
  await name.fill("Temporary category");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await created.waitFor();
  const existing = tree.getByRole("button", { name: "Inside the studio", exact: true });
  await existing.click();
  await created.click();
  assert.equal(await name.inputValue(), "Temporary category");
  await existing.click();
  await page.reload();
  await existing.waitFor();
  assert.equal(await created.count(), 0);
});
