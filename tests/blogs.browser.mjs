import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { before, after, test, suite } from "node:test";

import { actionToast } from "./action-toast-helpers.mjs";
import { chromium } from "./showroom-browser.mjs";
import { directoryState, openPreviewControls, switchPreviewLanguage } from "./showroom-helpers.mjs";

await suite("Blogs browser", async () => {
  async function confirmHistoryPublication(page) {
    const dialog = page.getByRole("dialog", { name: "Review publication", exact: true });
    await Promise.race([
      dialog.waitFor(),
      page
        .getByRole("dialog")
        .filter({ hasText: "This language is now published" })
        .last()
        .waitFor(),
    ]);
    if (await dialog.isVisible())
      await dialog.getByRole("button", { name: "Publish", exact: true }).click();
  }
  const baseURL = process.env.TEST_BASE_URL ?? "http://localhost:3000";
  const existing = "b1000000-0000-4000-8000-000000000001";
  let browser;
  before(async () => {
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
  });
  async function preview(t, path = "/en/blogs", options = {}) {
    const context = await browser.newContext(options);
    t.after(() => context.close());
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    t.after(() => assert.deepEqual(errors, []));
    await page.goto(baseURL + path);
    await page.locator('[data-preview-ready="true"]').waitFor();
    return page;
  }
  await test("article IDs redirect to the published translation before JavaScript runs", async (t) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    t.after(() => context.close());
    const page = await context.newPage();
    for (const [locale, slug] of [
      ["en", "make-room-for-better-ideas"],
      ["fr", "faire-place-idees"],
    ]) {
      const path = `/${locale}/blogs/${existing}?ref=share#article`;
      const response = await page.goto(baseURL + path);
      assert.equal(response.status(), 200);
      assert.equal(page.url(), baseURL + `/${locale}/blogs/${slug}?ref=share#article`);
      assert.equal((await response.request().redirectedFrom().response()).status(), 307);
      await page.getByRole("article").waitFor();
    }
    for (const path of [
      `/de/blogs/${existing}`,
      "/en/blogs/missing",
      "/en/blogs/make-room-for-better-ideas/extra",
    ]) {
      assert.equal((await page.goto(baseURL + path)).status(), 404);
    }
  });
  await test("article and category slug hints follow the edited language and public filter", async (t) => {
    const page = await preview(t, `/en/admin/blogs/${existing}?lang=fr`);
    const origin = `https://${new URL(page.url()).host}`;
    const slug = page.getByRole("textbox", { name: "Slug", exact: true });
    await page.getByText(origin + "/fr/blogs/faire-place-idees", { exact: true }).waitFor();
    await slug.fill("nouveau");
    await page.getByText(origin + "/fr/blogs/nouveau", { exact: true }).waitFor();
    await slug.fill("");
    await page.getByText(origin + "/fr/blogs/" + existing, { exact: true }).waitFor();
    await page.goto(baseURL + "/en/admin/blogs/categories");
    const create = page.getByRole("button", { name: "Category", exact: true });
    await page.waitForURL("**/categories/new");
    assert.equal(await create.isDisabled(), true);
    const group = page.getByRole("group", { name: "English", exact: true });
    const categorySlug = group.getByRole("textbox", { name: "Slug", exact: true });
    const newUrl = await group.getByText(/^https:.*category=[a-f0-9-]{36}$/).innerText();
    await group.getByRole("textbox", { name: "Name (English)", exact: true }).fill("New category");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await actionToast(page, "Category saved.");
    await page.waitForURL("**/categories/" + new URL(newUrl).searchParams.get("category"));
    assert.equal(await create.isEnabled(), true);
    await group.getByText(newUrl, { exact: true }).waitFor();
    await page.getByRole("button", { name: "Ideas & practice", exact: true }).click();
    const path = "/en/blogs?category=ideas-practice";
    await group.getByText(origin + path, { exact: true }).waitFor();
    await categorySlug.fill("");
    await group.getByText(/^https:.*category=[a-f0-9-]{36}$/).waitFor();
    await categorySlug.fill("123");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await actionToast(page, "Category saved.");
    await page.getByRole("link", { name: "Blogs", exact: true }).click();
    await page.getByRole("link", { name: "Cards", exact: true }).click();
    await page.getByRole("link", { name: "Ideas & practice (2)", exact: true }).click();
    assert.equal(await page.locator("article").count(), 2);
    await page.goto(baseURL + "/en/blogs?category=123");
    assert.equal(await page.locator("article").count(), 2);
    await switchPreviewLanguage(page, "Français");
    await page.waitForURL(baseURL + "/fr/blogs?category=idees-pratique");
    await page.reload();
    assert.equal(await page.locator("article").count(), 1);
    await page.goBack();
    assert.equal(JSON.parse(new URL(page.url()).searchParams.get("category")), "123");
  });
  await test("slug hints open separately and copy the current URL by hover or keyboard", async (t) => {
    const path = `/en/admin/blogs/${existing}`;
    const page = await preview(t, path, { permissions: ["clipboard-read", "clipboard-write"] });
    const origin = `https://${new URL(page.url()).host}`;
    const slug = page.getByRole("textbox", { name: "Slug", exact: true });
    const url = origin + "/en/blogs/make-room-for-better-ideas";
    const link = page.getByRole("link", { name: url, exact: true });
    const copy = page.getByRole("button", { name: "Copy link", exact: true });
    const opacity = () => copy.evaluate((el) => getComputedStyle(el).opacity);
    assert.equal(await opacity(), "0");
    await link.hover();
    assert.equal(await opacity(), "1");
    await copy.click();
    await page.getByText("Link copied.", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), url);

    // The suite serves HTTP locally. Intercept the HTTPS destination in the new tab.
    await page
      .context()
      .route(url, (route) => route.fulfill({ contentType: "text/plain", body: "Article" }));
    const [tab] = await Promise.all([page.waitForEvent("popup"), link.click()]);
    await tab.waitForURL(url);
    assert.equal(await tab.evaluate(() => window.opener), null);
    await tab.close();
    assert.equal(new URL(page.url()).pathname, path);
    await slug.fill("");
    await page.mouse.move(0, 0);
    await slug.press("Tab");
    const fallback = origin + "/en/blogs/" + existing;
    assert.equal(
      await page
        .getByRole("link", { name: fallback })
        .evaluate((el) => el === document.activeElement),
      true,
    );
    assert.equal(await opacity(), "1");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), fallback);
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
    await copy.click();
    await page
      .getByText("Could not copy the link. Select the URL and copy it manually.", { exact: true })
      .waitFor();
    assert.equal(await slug.inputValue(), "");
  });

  await test("category form switches keep one history entry and restore the selected form", async (t) => {
    const page = await preview(t, "/en/admin/blogs");
    await page.goto(baseURL + "/categories#preview");
    const historyLength = await page.evaluate(() => history.length);
    const manager = await page
      .getByRole("heading", { name: "Categories", exact: true })
      .elementHandle();
    const create = page.getByRole("button", { name: "Category", exact: true });
    await page.waitForURL("**/categories/new#preview");
    assert.equal(await create.isDisabled(), true);

    const name = page.getByRole("textbox", { name: "Name (English)", exact: true });
    await name.fill("Unsaved category");
    await page.getByRole("button", { name: "Client work", exact: true }).click();
    const guard = page.getByRole("dialog", { name: "Keep your changes?", exact: true });
    await guard.getByRole("button", { name: "Discard changes", exact: true }).click();
    const editPath = "/categories/8358328c-e894-4c88-8ab2-304ce8dfdd81#preview";
    await page.waitForURL(baseURL + editPath);
    assert.equal(await name.inputValue(), "Client work");
    assert.equal(await manager.evaluate((heading) => heading.isConnected), true);
    assert.equal(await page.evaluate(() => history.length), historyLength);

    await page.goBack();
    await page.waitForURL(baseURL + "/en/admin/blogs");
    await page.goForward();
    await page.waitForURL(baseURL + editPath);
    await page.reload();
    assert.equal(await name.inputValue(), "Client work");
  });

  await test("touch users can copy a localized category URL without hovering", async (t) => {
    const page = await preview(t, "/categories/new?lang=fr", {
      hasTouch: true,
      viewport: { width: 390, height: 844 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const group = page.getByRole("group", { name: "Français", exact: true });
    const url = await group.getByRole("link").getAttribute("href");
    const copy = group.getByRole("button", { name: "Copier le lien", exact: true });
    assert.equal(await copy.evaluate((el) => getComputedStyle(el).opacity), "1");
    await copy.tap();
    await page.getByText("Lien copié.", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), url);
  });
  await test("draft cards and articles follow the reader's access", async (t) => {
    const page = await preview(t);
    const title = "An idea for tomorrow";
    const link = page.getByRole("link", { name: title + " (Draft)", exact: true });
    const article = page.getByRole("article").filter({ hasText: title });
    const readOnly = page.getByLabel("Read-only", { exact: true });
    await article.getByText("Draft", { exact: true }).waitFor();
    assert.equal(await article.evaluate((el) => getComputedStyle(el).opacity), "0.8");
    await readOnly.check();
    await link.waitFor({ state: "hidden" });
    await readOnly.uncheck();
    await link.click();
    await page.getByRole("heading", { name: title, level: 1 }).waitFor();
    await article.getByText("Draft", { exact: true }).waitFor();
    assert.equal(await article.evaluate((el) => getComputedStyle(el).opacity), "0.8");
    assert.equal(await article.getByText(/Published:/).count(), 0);
    await readOnly.check();
    await page
      .getByRole("alert")
      .filter({ hasText: /unavailable/i })
      .waitFor();
    assert.equal(await article.count(), 0);
    await readOnly.uncheck();
    await page.getByRole("heading", { name: title, level: 1 }).waitFor();
  });
  await test("mobile category navigation remembers expansion across visits", async (t) => {
    const page = await preview(t, "/en/blogs", { viewport: { width: 390, height: 850 } });
    const section = page
      .locator("aside details")
      .filter({ has: page.locator("summary", { hasText: "Categories" }) });
    assert.equal(await section.getAttribute("open"), null);
    await section.locator("summary").click();
    await page.reload();
    assert.equal(await section.getAttribute("open"), "");
    await section.locator("summary").click();
    await page.waitForFunction(
      () => localStorage.getItem("forge:blogs:listing:categories") === null,
    );
    await page.reload();
    assert.equal(await section.getAttribute("open"), null);
  });
  await test("the category heading clears the filter and preserves search", async (t) => {
    const page = await preview(t, "/en/blogs?search=quiet", {
      viewport: { width: 1440, height: 900 },
    });
    const heading = page.getByRole("heading", { name: "Categories", exact: true });
    const clear = page.getByRole("link", { name: "Clear category filter", exact: true });
    const category = page.getByRole("link", { name: "Ideas & practice (2)", exact: true });

    assert.equal(await clear.count(), 0);
    await category.click();
    await page.waitForURL((url) => url.searchParams.has("category"));
    const filtered = page.url();

    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await clear.waitFor();
      const titleBox = await heading.boundingBox();
      const clearBox = await clear.boundingBox();
      assert.ok(clearBox.x >= titleBox.x + titleBox.width);
      assert.ok(Math.abs(clearBox.y + clearBox.height / 2 - titleBox.y - titleBox.height / 2) < 2);
      await clear.hover();
      await page.getByRole("tooltip", { name: "Clear category filter", exact: true }).waitFor();
      await clear.press("Enter");
      await page.waitForURL((url) => !url.searchParams.has("category"));
      assert.equal(new URL(page.url()).searchParams.get("search"), "quiet");
      await clear.waitFor({ state: "hidden" });
      await page.reload();
      assert.equal(new URL(page.url()).searchParams.get("search"), "quiet");
      await page.goBack();
      await page.waitForURL(filtered);
      await clear.waitFor();
      await page.goForward();
      await clear.waitFor({ state: "hidden" });
      await page.goBack();
      await page.waitForURL(filtered);
    }
  });
  async function saved(page) {
    await page.getByRole("checkbox", { name: "As draft", exact: true }).check();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await actionToast(page, "Draft saved.");
  }
  await test("initial article loading keeps Back available and disables the details card", async (t) => {
    const page = await preview(t, "/en/admin/blogs");
    const article = "Make room for better ideas";
    const back = page.getByRole("link", { name: "Posts", exact: true });
    const badge = page.getByRole("status").filter({ hasText: /^loading$/ });
    const fields = ["Title", "Slug", "Summary"].map((name) =>
      page.getByRole("textbox", { name, exact: true }),
    );
    await directoryState(page, "Loading").click();
    await page.getByRole("link", { name: article, exact: true }).click();
    await badge.waitFor();
    for (const field of fields) {
      assert.ok(await field.isVisible());
      assert.ok(await field.isDisabled());
      assert.equal(await field.inputValue(), "");
    }
    const header = page.locator("header").filter({ has: badge });
    const skeleton = header.locator('[aria-hidden="true"]').first();
    const placeholderBox = await skeleton.boundingBox();
    const badgeBox = await badge.boundingBox();
    const headerBox = await header.boundingBox();
    assert.ok(placeholderBox.width > 0 && placeholderBox.x + placeholderBox.width < badgeBox.x);
    assert.ok(Math.abs(badgeBox.x + badgeBox.width - headerBox.x - headerBox.width) < 1);
    const spinner = badge.locator("svg");
    assert.equal(await spinner.evaluate((icon) => getComputedStyle(icon).animationName), "spin");
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await spinner.evaluate((icon) => getComputedStyle(icon).animationName), "none");
    await back.click();
    await page.getByRole("link", { name: article, exact: true }).click();
    await badge.waitFor();
    const title = fields[0];
    await directoryState(page, "Ready").click();
    await page.getByRole("heading", { name: article, exact: true }).waitFor();
    assert.equal(await badge.count(), 0);
    assert.equal(await title.inputValue(), article);
    assert.ok(await title.isEditable());
    await title.fill("Unsaved title");
    await directoryState(page, "Loading").click();
    assert.equal(await title.inputValue(), "Unsaved title");
  });
  await test("simulate loading previews the editor skeleton and preserves unsaved edits", async (t) => {
    const page = await preview(t, `/en/admin/blogs/${existing}`);
    const simulateLoading = page.getByRole("checkbox", { name: "Simulate loading", exact: true });
    const title = page.getByRole("textbox", { name: "Title", exact: true });
    await title.fill("Unsaved title");

    await simulateLoading.check();
    await page
      .getByRole("status")
      .filter({ hasText: /^loading$/ })
      .waitFor();
    assert.ok(await title.isDisabled());
    assert.equal(await title.inputValue(), "");

    await simulateLoading.uncheck();
    assert.ok(await title.isEditable());
    assert.equal(await title.inputValue(), "Unsaved title");
  });
  await test("preview navigation opens category management in the current language", async (t) => {
    const page = await preview(t, "/fr/blogs");
    const nav = page.getByRole("navigation", { name: "Preview navigation" });
    assert.equal(await nav.getByRole("heading").count(), 0);
    assert.equal(await page.getByText("Adjust this example.", { exact: true }).count(), 0);
    const admin = nav.getByRole("region", { name: "Admin", exact: true });
    const link = admin.getByRole("link", { name: "Categories", exact: true });
    await page.getByLabel("Read-only", { exact: true }).check();
    await link.waitFor({ state: "hidden" });
    await page.getByLabel("Read-only", { exact: true }).uncheck();
    await page.getByLabel("Administrator", { exact: true }).uncheck();
    await link.waitFor();
    await link.click();
    await page.waitForURL("**/categories/new?lang=fr");
    await page.getByRole("heading", { name: "Catégories", exact: true }).waitFor();
    await nav.getByRole("link", { name: "Blogs", exact: true }).waitFor();
  });
  await test("editor category shortcut opens shared management for staff", async (t) => {
    const page = await preview(t, `/en/admin/blogs/${existing}`);
    const link = page.getByRole("link", { name: "Manage categories", exact: true });
    await link.waitFor();
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const theme of ["light", "dark"]) {
        await page.evaluate(
          (value) => document.documentElement.classList.toggle("dark", value === "dark"),
          theme,
        );
        await link.scrollIntoViewIfNeeded();
        await link
          .locator("xpath=ancestor::fieldset[1]")
          .screenshot({ path: `/tmp/blog-categories-${width}-${theme}.png` });
      }
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByLabel("Administrator", { exact: true }).uncheck();
    assert.equal(await link.count(), 1);
    await page.getByLabel("Administrator", { exact: true }).check();
    await link.click();
    await page.waitForURL("**/categories/new");
    await page.getByRole("heading", { name: "Categories", exact: true }).waitFor();
    await page.getByRole("button", { name: "Category", exact: true }).waitFor();
  });
  await test("editor publication badge saves immediately and protects drafts on failure", async (t) => {
    const page = await preview(t, `/en/admin/blogs/${existing}`, {
      viewport: { width: 1440, height: 1000 },
    });
    const badge = page.getByRole("button", { name: "Publication status", exact: true });
    assert.equal(await page.getByRole("button", { name: "Unpublish", exact: true }).count(), 0);
    assert.equal(await badge.getAttribute("aria-pressed"), "true");
    await badge.focus();
    await page.keyboard.press("Space");
    assert.equal(await badge.isDisabled(), true);
    assert.equal(await badge.getAttribute("aria-pressed"), "false");
    await actionToast(page, "This language is no longer public");
    assert.equal(await badge.textContent(), "Draft");
    assert.equal(await badge.getAttribute("aria-pressed"), "false");
    await page.getByRole("tab", { name: "Français", exact: true }).click();
    assert.equal(await badge.textContent(), "Published");
    await page.getByRole("tab", { name: "English", exact: true }).click();
    await badge.focus();
    await page.keyboard.press("Enter");
    await confirmHistoryPublication(page);
    await actionToast(page, "This language is now published");
    assert.equal(await badge.getAttribute("aria-pressed"), "true");

    const title = page.getByRole("textbox", { name: "Title", exact: true });
    await title.fill("A protected revision");
    assert.equal(await badge.isDisabled(), true);
    await saved(page);
    await badge.filter({ hasText: /^Draft$/ }).waitFor();
    assert.equal(await badge.getAttribute("aria-pressed"), "true");
    await badge.locator("xpath=ancestor::header[1]").screenshot({
      path: "/tmp/forge-blog-toggle-editor-desktop.png",
    });
    await page.getByLabel("Simulate action failures", { exact: true }).check();
    await badge.click();
    await page
      .locator("form")
      .getByRole("alert")
      .filter({ hasText: "Storage is unavailable" })
      .waitFor();
    assert.equal(await badge.textContent(), "Draft");
    assert.equal(await badge.getAttribute("aria-pressed"), "true");
    assert.equal(await title.inputValue(), "A protected revision");
    await page.getByLabel("Simulate action failures", { exact: true }).uncheck();
    await badge.click();
    await actionToast(page, "This language is no longer public");
    assert.equal(await badge.textContent(), "Draft");
    assert.equal(await title.inputValue(), "A protected revision");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.shell.getByRole("button", { name: "Dark mode", exact: true }).click();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    await badge.locator("xpath=ancestor::header[1]").screenshot({
      path: "/tmp/forge-blog-toggle-editor-mobile-dark.png",
    });
    await openPreviewControls(page);
    await page.getByLabel("Read-only", { exact: true }).check();
    assert.equal(await badge.count(), 0);
  });

  await test("table language badges toggle independently and roll back invalid or failed publication", async (t) => {
    const page = await preview(t, "/en/admin/blogs", {
      viewport: { width: 1440, height: 1000 },
    });
    const row = page.getByRole("row").filter({
      has: page.locator(`a[href="/en/admin/blogs/${existing}"]`),
    });
    const english = row.getByRole("button", { name: "Publication status: EN", exact: true });
    const french = row.getByRole("button", { name: "Publication status: FR", exact: true });
    await english.click();
    assert.equal(await english.isDisabled(), true);
    assert.equal(await french.isDisabled(), true);
    assert.equal(await english.getAttribute("aria-pressed"), "false");
    await actionToast(page, "This language is no longer public");
    assert.equal(await english.getAttribute("aria-pressed"), "false");
    assert.equal(await french.getAttribute("aria-pressed"), "true");
    await english.focus();
    await page.keyboard.press("Enter");
    await confirmHistoryPublication(page);
    await actionToast(page, "This language is now published");
    assert.equal(await english.getAttribute("aria-pressed"), "true");
    await page.getByLabel("Simulate action failures", { exact: true }).check();
    await french.click();
    await page.getByRole("alert").filter({ hasText: "Storage is unavailable" }).waitFor();
    assert.equal(await french.getAttribute("aria-pressed"), "true");
    assert.equal(await english.getAttribute("aria-pressed"), "true");
    await page.getByLabel("Simulate action failures", { exact: true }).uncheck();
    await french.click();
    await actionToast(page, "This language is no longer public");
    assert.equal(await french.getAttribute("aria-pressed"), "false");
    await row.screenshot({ path: "/tmp/forge-blog-toggle-table-desktop.png" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.shell.getByRole("button", { name: "Dark mode", exact: true }).click();
    await french.scrollIntoViewIfNeeded();
    await row.getByRole("cell").nth(3).screenshot({
      path: "/tmp/forge-blog-toggle-table-mobile-dark.png",
    });
    const draft = page.getByRole("row").filter({ hasText: "An idea for tomorrow" });
    const draftBadge = draft.getByRole("button", { name: "Publication status: EN", exact: true });
    await draftBadge.click();
    await page
      .getByRole("alert")
      .filter({ hasText: "An administrator must select and save a confirmed author" })
      .waitFor();
    assert.equal(await draftBadge.getAttribute("aria-pressed"), "false");
    await page.getByLabel("Read-only", { exact: true }).check();
    assert.equal(await row.getByRole("button", { name: /^Publication status:/ }).count(), 0);
  });

  await test("the editor uses one Save or Publish action for the selected language", async (t) => {
    const page = await preview(t, `/en/admin/blogs/${existing}`);
    const publish = page.getByRole("button", { name: "Publish", exact: true });
    const save = page.getByRole("button", { name: "Save", exact: true });
    const asDraft = page.getByRole("checkbox", { name: "As draft", exact: true });
    const badge = page.getByRole("button", { name: "Publication status", exact: true });
    await publish.waitFor();
    assert.equal(await save.count(), 0);
    assert.equal(await badge.isEnabled(), true);

    await page.getByLabel("Title", { exact: true }).fill("A revised title");
    await publish.waitFor();
    await saved(page);
    assert.equal(await publish.count(), 0);
    assert.equal(await save.isDisabled(), true);
    await page.getByRole("tab", { name: "Français", exact: true }).click();
    await publish.waitFor();
    await page.getByRole("tab", { name: "English", exact: true }).click();
    await asDraft.uncheck();
    assert.equal(await publish.isEnabled(), true);
    await publish.click();
    await confirmHistoryPublication(page);
    await actionToast(page, "This language is now published");
    await publish.waitFor();
    assert.equal(await save.count(), 0);
    assert.equal(await badge.isEnabled(), true);

    await badge.click();
    await actionToast(page, "This language is no longer public");
    assert.equal(await publish.isEnabled(), true);
    assert.equal(await badge.getAttribute("aria-pressed"), "false");
  });
  await test("admin categories stay readable and long table text truncates in both themes", async (t) => {
    const page = await preview(t, "/en/admin/blogs", { viewport: { width: 1440, height: 1000 } });
    const row = page.getByRole("row").filter({
      has: page.locator(`a[href="/en/admin/blogs/${existing}"]`),
    });
    await page.getByRole("columnheader", { name: "Categories", exact: true }).waitFor();
    assert.equal(await row.getByRole("cell").nth(2).textContent(), "Ideas & practice, Design");
    const draft = page.getByRole("row").filter({ hasText: "An idea for tomorrow" });
    assert.equal(await draft.getByRole("cell").nth(2).textContent(), "—");
    const categories = page
      .getByRole("main")
      .getByRole("link", { name: "Categories", exact: true });
    assert.equal(await categories.innerText(), "Categories");
    await page.getByLabel("Administrator", { exact: true }).uncheck();
    await categories.waitFor();
    await page.getByLabel("Administrator", { exact: true }).check();
    await categories.click();
    await page.waitForURL("**/categories/new");
    await page.getByRole("button", { name: "Ideas & practice", exact: true }).click();
    const categoryName =
      "A category with a name that is far too long to fit in a compact table cell";
    await page
      .getByRole("group", { name: "English", exact: true })
      .getByRole("textbox", { name: "Name (English)", exact: true })
      .fill(categoryName);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await actionToast(page, "Category saved.");
    await page.getByRole("link", { name: "Blogs", exact: true }).click();
    await row.getByRole("link", { name: "Make room for better ideas", exact: true }).click();
    const title =
      "A post title that is far too long to fit in a compact table cell without truncation";
    await page.getByLabel("Title", { exact: true }).fill(title);
    await saved(page);
    await page.getByRole("link", { name: "Table", exact: true }).click();
    for (const [theme, width] of [
      ["light", 1440],
      ["dark", 390],
    ]) {
      await page.setViewportSize({ width, height: 1000 });
      if (theme === "dark")
        await page.shell.getByRole("button", { name: "Dark mode", exact: true }).click();
      const link = row.getByRole("link", { name: title, exact: true });
      const category = row.getByRole("cell").nth(2).locator("p");
      assert.equal(await link.getAttribute("title"), null);
      assert.deepEqual(
        (await category.getAttribute("title")).split(", ").sort(),
        [categoryName, "Design"].sort(),
      );
      const languages = row.getByRole("cell").nth(3);
      const badges = await languages
        .locator(":scope > div > *")
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().top));
      assert.ok(badges.length >= 2);
      assert.equal(new Set(badges).size, 1);
      const author = row.getByRole("cell").nth(4).locator("span");
      assert.equal(await author.getAttribute("title"), await author.textContent());
      for (const text of [link, category]) {
        assert.equal(
          await text.evaluate((node) => {
            const style = getComputedStyle(node);
            return style.textOverflow === "ellipsis" && node.scrollWidth > node.clientWidth;
          }),
          true,
        );
      }
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await row.getByRole("button", { name: `Delete post: ${title}`, exact: true }).click();
      await page.getByRole("dialog").waitFor();
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      await page.screenshot({ path: `/tmp/forge-blogs-categories-${theme}.png`, fullPage: true });
    }
    await switchPreviewLanguage(page, "Français");
    assert.equal(
      await page.getByRole("link", { name: "Catégories", exact: true }).innerText(),
      "Catégories",
    );
    const frenchRow = page.getByRole("row").filter({
      has: page.locator(`a[href="/fr/admin/blogs/${existing}"]`),
    });
    assert.deepEqual((await frenchRow.getByRole("cell").nth(2).textContent()).split(", ").sort(), [
      "Design",
      "Idées et pratique",
    ]);
  });
  await test("editor groups child categories with their parent and preserves linked selection", async (t) => {
    const page = await preview(t, `/en/admin/blogs/${existing}`, {
      viewport: { width: 1440, height: 1000 },
    });
    const group = page.getByRole("group", { name: /^Categories(?: Manage categories)?$/ });
    await group.waitFor();
    const parent = group.getByRole("checkbox", { name: "Ideas & practice", exact: true });
    const child = group.getByRole("checkbox", { name: "Design", exact: true });
    const parentItem = group.locator(":scope > ul > li").filter({
      has: page.getByRole("checkbox", { name: "Design", exact: true }),
    });
    assert.equal(
      await parentItem.locator("ul").getByRole("checkbox", { name: "Design", exact: true }).count(),
      1,
    );
    assert.equal(
      await parentItem.getByRole("checkbox", { name: "Inside the studio", exact: true }).count(),
      0,
    );
    await parent.uncheck();
    assert.equal(await child.isChecked(), false);
    await child.press("Space");
    assert.equal(await parent.isChecked(), true);
    assert.equal(await child.isChecked(), true);
    await page.getByRole("checkbox", { name: "As draft", exact: true }).check();
    assert.equal(await page.getByRole("button", { name: "Save", exact: true }).isDisabled(), true);
    await page.getByRole("textbox", { name: "Title", exact: true }).fill("Updated article title");
    await saved(page);
    await page.getByRole("tab", { name: "Français", exact: true }).click();
    assert.equal(
      await group.getByRole("checkbox", { name: "Idées et pratique", exact: true }).isChecked(),
      true,
    );
    for (const [theme, width] of [
      ["light", 1440],
      ["dark", 390],
    ]) {
      await page.setViewportSize({ width, height: 1000 });
      if (theme === "dark")
        await page.shell.getByRole("button", { name: "Dark mode", exact: true }).click();
      const nested = parentItem.locator("ul");
      assert.equal(await nested.evaluate((node) => getComputedStyle(node).borderLeftWidth), "1px");
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await group.screenshot({ path: `/tmp/forge-blog-category-hierarchy-${theme}.png` });
    }
    await page.getByLabel("Read-only", { exact: true }).check();
    assert.equal(await child.isDisabled(), true);
  });
  await test("list deletion confirms the selected post, retains failures, and respects permissions", async (t) => {
    const page = await preview(t, "/en/admin/blogs");
    const title = "Make room for better ideas";
    const trigger = page.getByRole("button", { name: `Delete post: ${title}`, exact: true });
    const post = page.getByText(title, { exact: true });
    await trigger.press("Enter");
    const dialog = page.getByRole("dialog", { name: `Delete post: ${title}`, exact: true });
    await dialog.waitFor();
    await dialog
      .getByText("This removes every translation and publication.", { exact: false })
      .waitFor();
    assert.equal(await post.count(), 1);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await trigger.evaluate((node) => node === document.activeElement), true);
    assert.equal(await post.count(), 1);
    await page.getByLabel("Read-only", { exact: true }).check();
    assert.equal(await page.getByRole("button", { name: /^Delete post:/ }).count(), 0);
    await page.getByLabel("Read-only", { exact: true }).uncheck();
    await page.getByLabel("Simulate action failures", { exact: true }).check();
    await trigger.click();
    const confirmBeforeFailure = dialog.getByRole("button", {
      name: "Delete permanently",
      exact: true,
    });
    const beforeFailure = await confirmBeforeFailure.boundingBox();
    await confirmBeforeFailure.click();
    await dialog.getByRole("alert").filter({ hasText: "Storage is unavailable" }).waitFor();
    assert.equal((await confirmBeforeFailure.boundingBox()).y, beforeFailure.y);
    assert.equal(await post.count(), 1);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByLabel("Simulate action failures", { exact: true }).uncheck();
    await page.screenshot({ path: "/tmp/forge-blogs-delete-desktop-light.png", fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.shell.getByRole("button", { name: "Dark mode", exact: true }).click();
    await trigger.click();
    await dialog.waitFor();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    await page.screenshot({ path: "/tmp/forge-blogs-delete-mobile-dark.png", fullPage: true });
    const confirm = dialog.getByRole("button", { name: "Delete permanently", exact: true });
    await confirm.click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await post.count(), 0);
    await page.getByRole("link", { name: "Cards", exact: true }).click();
    assert.equal(await page.getByRole("link", { name: title, exact: true }).count(), 0);
    await switchPreviewLanguage(page, "Français");
    assert.equal(
      await page.getByRole("link", { name: "Faire de la place aux idées", exact: true }).count(),
      0,
    );
  });
  await test("showroom illustrations load without cropping in both themes", async (t) => {
    const page = await preview(t);
    const paths = await page
      .locator("article > a")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    const seen = new Set();
    for (const path of ["/en/blogs", ...paths]) {
      await page.goto(baseURL + path);
      await page.locator('[data-preview-ready="true"]').waitFor();
      for (const theme of ["Light", "Dark"]) {
        const toggle = page.shell.getByRole("button", { name: "Dark mode", exact: true });
        if ((await toggle.getAttribute("aria-pressed")) !== String(theme === "Dark"))
          await toggle.click();
        for (const image of await page.locator('article img[src^="/showroom/blogs/"]').all()) {
          await image.scrollIntoViewIfNeeded();
          await image.evaluate((node) => node.decode());
          const state = await image.evaluate((node) => ({
            src: node.getAttribute("src"),
            alt: node.alt,
            width: node.naturalWidth,
            fit: getComputedStyle(node).objectFit,
            filter: getComputedStyle(node).filter,
          }));
          assert.ok(state.width > 0);
          assert.ok(state.alt.length > 0);
          assert.equal(state.fit, "contain");
          assert.equal(state.filter, theme === "Dark" ? "invert(1)" : "none");
          seen.add(state.src);
        }
      }
    }
    assert.equal(seen.size, 6);
  });
  await test("public search debounces typing, clears filters, and keeps Enter submission", async (t) => {
    const page = await preview(t);
    const now = new Date();
    await page.clock.install({ time: now });
    await page.clock.pauseAt(new Date(now.getTime() + 1000));
    await page.getByRole("link", { name: "Ideas & practice (2)", exact: true }).click();
    const category = new URL(page.url()).searchParams.get("category");
    const search = page.getByRole("searchbox", { name: "Search posts", exact: true });
    const form = page.locator("form").filter({ has: search });
    assert.equal(await form.getByRole("button").count(), 0);
    await form.evaluate((node) => {
      node.dataset.submissions = "0";
      node.addEventListener("submit", () => {
        node.dataset.submissions = String(Number(node.dataset.submissions) + 1);
      });
    });
    await search.fill("quiet");
    await page.clock.runFor(200);
    await search.fill("quieter");
    await page.clock.runFor(299);
    assert.equal(await form.getAttribute("data-submissions"), "0");
    await page.clock.runFor(1);
    await page.waitForURL((url) => url.searchParams.get("search") === "quieter");
    assert.equal(new URL(page.url()).searchParams.get("category"), category);
    assert.equal(await page.locator("article").count(), 1);
    assert.equal(await form.getAttribute("data-submissions"), "1");

    await search.fill("");
    await page.clock.runFor(300);
    await page.waitForURL((url) => !url.searchParams.has("search"));
    assert.equal(new URL(page.url()).searchParams.get("category"), category);
    assert.equal(await page.locator("article").count(), 2);
    await search.fill("quieter");
    await search.press("Enter");
    await page.waitForURL((url) => url.searchParams.get("search") === "quieter");
    await page.clock.runFor(500);
    assert.equal(await form.getAttribute("data-submissions"), "3");

    await search.dispatchEvent("compositionstart");
    await search.fill("ideas");
    await page.clock.runFor(500);
    assert.equal(await form.getAttribute("data-submissions"), "3");
    await search.dispatchEvent("compositionend");
    await page.clock.runFor(300);
    await page.waitForURL((url) => url.searchParams.get("search") === "ideas");
    assert.equal(await form.getAttribute("data-submissions"), "4");

    for (const [theme, width] of [
      ["light", 1440],
      ["dark", 390],
    ]) {
      await page.setViewportSize({ width, height: 900 });
      if (theme === "dark")
        await page.shell.getByRole("button", { name: "Dark mode", exact: true }).click();
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await search.focus();
      await page.screenshot({ path: `/tmp/forge-blog-auto-search-${theme}.png`, fullPage: true });
    }
    await search.fill("pending");
    await page.getByRole("link", { name: "FR, switch language to Français" }).press("Enter");
    await page.clock.runFor(500);
    assert.equal(new URL(page.url()).pathname, "/fr/blogs");
    assert.notEqual(new URL(page.url()).searchParams.get("search"), "pending");
  });
  await test("public listing, filtering, translated article, Markdown SSR, and responsive themes", async (t) => {
    const page = await preview(t);
    assert.equal(await page.locator("article").count(), 4);
    await page.getByRole("link", { name: "Inside the studio (1)", exact: true }).click();
    await page
      .getByRole("heading", { name: "Make room for better ideas", exact: true })
      .waitFor({ state: "hidden" });
    assert.equal(await page.locator("article").count(), 1);
    await page.getByRole("link", { name: "Clear category filter", exact: true }).click();
    await page.getByRole("heading", { name: "Make room for better ideas", exact: true }).waitFor();
    await page.getByRole("searchbox", { name: "Search posts", exact: true }).fill("quieter");
    await page.waitForURL(`${baseURL}/en/blogs?search=quieter`);
    await page
      .getByRole("heading", { name: "A quieter kind of productivity", exact: true })
      .waitFor();
    await page
      .getByRole("heading", { name: "Notes from our workbench", exact: true })
      .waitFor({ state: "hidden" });
    assert.equal(await page.locator("article").count(), 1);
    await switchPreviewLanguage(page, "Français");
    await page.waitForURL(`${baseURL}/fr/blogs?search=quieter`);
    await page.getByRole("link", { name: "Cards", exact: true }).click();
    await page.getByRole("heading", { name: "Faire de la place aux idées", exact: true }).waitFor();
    assert.equal(await page.locator("article").count(), 1);
    await page.getByRole("link", { name: "Faire de la place aux idées", exact: true }).click();
    await page.getByRole("heading", { name: "Commencer par une question", exact: true }).waitFor();
    assert.equal(await page.getByRole("navigation", { name: "Languages", exact: true }).count(), 0);
    const html = await (await fetch(`${baseURL}/en/blogs/make-room-for-better-ideas`)).text();
    assert.match(html, /Begin with a question/);
    assert.doesNotMatch(html, /An idea for tomorrow/);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.shell.getByRole("button", { name: "Dark mode", exact: true }).click();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    await page.screenshot({ path: "/tmp/forge-blogs-mobile-dark.png", fullPage: true });
    await page.shell.getByRole("button", { name: "Dark mode", exact: true }).click();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole("link", { name: "Cards", exact: true }).click();
    await page.waitForURL(`${baseURL}/fr/blogs`);
    await page.getByRole("heading", { name: "Notre blog", exact: true }).waitFor();
    await page.screenshot({ path: "/tmp/forge-blogs-desktop-light.png", fullPage: true });
  });
  await test("create, retained failures, duplicate prevention, drafts, attribution, and public navigation", async (t) => {
    const page = await preview(t, "/en/admin/blogs");
    await page.getByRole("link", { name: "Create", exact: true }).click();
    await page.getByLabel("Title *", { exact: true }).fill("A browser-created post");
    await page.getByRole("button", { name: "Create draft", exact: true }).dblclick();
    await page
      .getByRole("textbox", { name: "Content", exact: true })
      .fill("## A useful heading\n\n**Careful writing** matters.");
    await page.getByRole("heading", { name: "A useful heading", exact: true }).waitFor();
    await page.getByRole("checkbox", { name: "As draft", exact: true }).check();
    await page.getByLabel("Simulate action failures", { exact: true }).check();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("alert").filter({ hasText: "Storage is unavailable" }).waitFor();
    assert.match(
      await page.getByRole("textbox", { name: "Content", exact: true }).inputValue(),
      /Careful writing/,
    );
    await page.getByLabel("Simulate action failures", { exact: true }).uncheck();
    await saved(page);
    await page.getByLabel("Editor", { exact: true }).selectOption("alex");
    await page.getByRole("checkbox", { name: "As draft", exact: true }).uncheck();
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await confirmHistoryPublication(page);
    await actionToast(page, "This language is now published");
    await page.getByRole("link", { name: "Cards", exact: true }).click();
    await page.getByRole("link", { name: "A browser-created post", exact: true }).click();
    await page.getByText("Jordan Lee", { exact: true }).last().waitFor();
    assert.equal(
      await page.locator("article").getByText("Alex Morgan", { exact: true }).count(),
      0,
    );
    await page.getByRole("link", { name: "Table", exact: true }).click();
    await page.getByRole("heading", { name: "Blog posts", exact: true }).waitFor();
    await page.getByRole("button", { name: "Search posts", exact: true }).click();
    await page
      .getByRole("searchbox", { name: "Search posts", exact: true })
      .fill("browser-created");
    await page.getByRole("link", { name: "A browser-created post", exact: true }).waitFor();
    await page
      .getByRole("link", { name: "Make room for better ideas", exact: true })
      .waitFor({ state: "hidden" });
    assert.equal(await page.getByRole("row").count(), 2);
    await page.getByRole("link", { name: "A browser-created post", exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill("An unfinished rewrite");
    await saved(page);
    await page.getByRole("link", { name: "Cards", exact: true }).click();
    await page.getByRole("link", { name: "A browser-created post", exact: true }).waitFor();
    assert.equal(
      await page.getByRole("link", { name: "An unfinished rewrite", exact: true }).count(),
      0,
    );
  });
  await test("cover cards show file details above the preview and edit alternative text below it", async (t) => {
    const page = await preview(t, `/en/admin/blogs/${existing}`);
    const thumbnail = page.getByRole("group", { name: "Thumbnail", exact: true });
    const caption = thumbnail.getByRole("textbox", { name: "Thumbnail · Alternative text" });
    const prefix = thumbnail.getByText("alt:", { exact: true });
    const banner = page.getByRole("textbox", { name: "Banner · Alternative text" });
    const fileDetails = thumbnail.locator('[data-slot="attachment-file"]');
    const title = fileDetails.locator('[data-slot="attachment-file-name"]');
    const filename = "the_corner-illustration_lightbulb.webp";
    await title.locator(`[title="${filename}"]`).waitFor();
    const suffix = title.getByText(".webp", { exact: true });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const titleBox = await title.boundingBox();
      const suffixBox = await suffix.boundingBox();
      assert.equal(titleBox.height, suffixBox.height);
      assert.ok(suffixBox.x + suffixBox.width <= titleBox.x + titleBox.width + 1);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await fileDetails.getByText(/44\.4 kB/).waitFor();
    assert.equal(
      await fileDetails.locator("time").getAttribute("datetime"),
      "2026-09-16T09:00:00Z",
    );
    const image = thumbnail.locator("img");
    assert.ok((await fileDetails.boundingBox()).y < (await image.boundingBox()).y);
    assert.ok((await caption.boundingBox()).y > (await image.boundingBox()).y);
    assert.equal(await caption.textContent(), await thumbnail.locator("img").getAttribute("alt"));
    assert.equal(await prefix.evaluate((el) => el.isContentEditable), false);
    assert.ok((await prefix.boundingBox()).x < (await caption.boundingBox()).x);
    await caption.click();
    assert.equal(await caption.evaluate((el) => el.isContentEditable), true);
    await caption.press("ControlOrMeta+A");
    await caption.press("Backspace");
    assert.equal(await caption.textContent(), "");
    assert.equal(await prefix.isVisible(), true);
    assert.equal(
      await caption.evaluate((el) => getComputedStyle(el, "::before").content),
      JSON.stringify("Alternative text"),
    );
    assert.equal(await thumbnail.locator("img").getAttribute("alt"), "");
    await banner.fill("pencils");
    await banner.press("ControlOrMeta+A");
    await banner.press("ArrowLeft");
    await banner.pressSequentially("Four ");
    assert.equal(await banner.textContent(), "Four pencils");
    await saved(page);
    await page.getByRole("link", { name: "Table", exact: true }).click();
    await page.getByRole("link", { name: "Make room for better ideas", exact: true }).click();
    assert.equal(await caption.textContent(), "");
    assert.equal(await caption.getAttribute("aria-placeholder"), "Alternative text");
    assert.equal(await banner.textContent(), "Four pencils");
    await page.getByLabel("Read-only", { exact: true }).check();
    assert.equal(await banner.evaluate((el) => el.isContentEditable), false);
    const enlarge = thumbnail.getByRole("button", { name: "Click to enlarge", exact: true });
    await enlarge.press("Enter");
    const lightbox = page.getByRole("dialog", { name: "Click to enlarge", exact: true });
    assert.match(await lightbox.locator("img").getAttribute("src"), /lightbulb\.webp$/);
    await lightbox.getByRole("button", { name: "Close" }).press("Escape");
    await enlarge.and(page.locator(":focus")).waitFor();
  });
  for (const [field, filename] of [
    ["Thumbnail", "the_corner-illustration_lightbulb.webp"],
    ["Banner", "the_corner-illustration_pencil-cup.webp"],
  ]) {
    await test(`${field} downloads by keyboard and can retry after a failed request`, async (t) => {
      const page = await preview(t, `/en/admin/blogs/${existing}`);
      const cover = page.getByRole("group", { name: field, exact: true });
      const change = cover.getByRole("button", { name: `Change — ${field}` });
      const button = cover.getByRole("button", { name: `Download image — ${field}` });
      const remove = cover.getByRole("button", { name: `Remove image — ${field}` });
      const media = cover.locator('[data-slot="attachment-media"]');
      const image = cover.getByRole("img");
      const url = "**/showroom/blogs/" + filename;

      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        const boxes = await media.evaluate(
          (preview, controls) => {
            const [download, change, remove] = controls.map((control) =>
              control.getBoundingClientRect().toJSON(),
            );
            return { preview: preview.getBoundingClientRect().toJSON(), download, change, remove };
          },
          await Promise.all([
            button.elementHandle(),
            change.elementHandle(),
            remove.elementHandle(),
          ]),
        );
        const {
          preview: previewBox,
          download: downloadBox,
          change: photoBox,
          remove: removeBox,
        } = boxes;
        assert.ok(photoBox.x - downloadBox.x - downloadBox.width >= 4);
        assert.equal(downloadBox.y, photoBox.y);
        assert.ok(removeBox.y > previewBox.y);
        assert.ok(removeBox.y + removeBox.height < downloadBox.y);
        assert.equal(removeBox.x + removeBox.width, photoBox.x + photoBox.width);
        assert.equal(removeBox.y - previewBox.y, previewBox.bottom - photoBox.bottom);
      }

      await image.evaluate((element) => element.decode());
      await page.route(url, (route) => route.fulfill({ status: 403 }));
      await button.press("Enter");
      await actionToast(page, "Something went wrong. Please try again.");
      await page.unroute(url);

      const [download] = await Promise.all([page.waitForEvent("download"), button.press("Enter")]);
      assert.equal(download.suggestedFilename(), filename);
      assert.deepEqual(
        await readFile(await download.path()),
        await readFile(new URL("../public/showroom/blogs/" + filename, import.meta.url)),
      );
      assert.equal(new URL(page.url()).pathname, `/en/admin/blogs/${existing}`);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByLabel("Read-only", { exact: true }).check();
      assert.equal(await button.count(), 0);
      assert.equal(await remove.count(), 0);
      await page.getByLabel("Read-only", { exact: true }).uncheck();
      await remove.click();
      assert.equal(await button.count(), 0);
      const photo = cover.getByRole("button", { name: `Photo — ${field}`, exact: true });
      assert.equal(await photo.innerText(), "Photo");
      const library = page.getByRole("dialog", { name: "Choose from library" });
      await photo.press("Enter");
      await library.waitFor();
      await library.getByRole("searchbox").press("Escape");
      await library.waitFor({ state: "hidden" });
      await photo.and(page.locator(":focus")).waitFor();
      await page.setViewportSize({ width: field === "Thumbnail" ? 1440 : 390, height: 900 });
      await media.evaluate((element) => element.scrollIntoView({ block: "center" }));
      const { x, y, width, height } = await media.boundingBox();
      await page.mouse.click(x + width / 2, y + height / 2);
      await library.getByRole("button", { name: /coffee-mug/ }).click();
      assert.equal(await change.innerText(), "Change");
    });
  }
  await test("cover uploads work from the library tile, dialog drop, and field drop", async (t) => {
    const page = await preview(t, `/en/admin/blogs/${existing}`);
    const image = await readFile(
      new URL("../public/showroom/blogs/the_corner-illustration_lightbulb.webp", import.meta.url),
    );
    const thumbnail = page.getByRole("group", { name: "Thumbnail", exact: true });
    const banner = page.getByRole("group", { name: "Banner", exact: true });
    const dialog = page.getByRole("dialog", { name: "Choose from library" });

    async function openLibrary(field, label) {
      await field.getByRole("button", { name: `Change — ${label}` }).click();
      await dialog.getByRole("button", { name: /coffee-mug/ }).waitFor();
    }

    await page.setViewportSize({ width: 390, height: 900 });
    await openLibrary(thumbnail, "Thumbnail");
    const tile = dialog.getByRole("button", { name: "Upload new", exact: true });
    const tileBox = await tile.boundingBox();
    const firstImage = await dialog.getByRole("button", { name: /coffee-mug/ }).boundingBox();
    assert.equal(tileBox.y, firstImage.y);
    assert.ok(tileBox.x < firstImage.x);

    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), tile.press("Enter")]);
    await chooser.setFiles({ name: "library-upload.webp", mimeType: "image/webp", buffer: image });
    await dialog.waitFor({ state: "hidden" });
    const crop = page.getByRole("dialog", { name: "Crop image" });
    await crop.getByRole("button", { name: "Use image" }).click();
    await crop.waitFor({ state: "hidden" });
    await thumbnail.getByText("library-upload.webp", { exact: true }).waitFor();

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel("Crop new blog images (1200 × 675)", { exact: true }).uncheck();
    await openLibrary(banner, "Banner");
    const transfer = await page.evaluateHandle(
      (bytes) => {
        const data = new DataTransfer();
        data.items.add(
          new File([new Uint8Array(bytes)], "library-drop.webp", { type: "image/webp" }),
        );
        return data;
      },
      [...image],
    );
    const search = dialog.getByRole("searchbox");
    await search.dispatchEvent("dragover", { dataTransfer: transfer });
    assert.equal(await dialog.getAttribute("data-dragging"), "");
    const dialogOverlay = dialog.locator('[data-slot="attachment-drop-overlay"]');
    assert.equal(await dialogOverlay.innerText(), "Upload new");
    assert.match(await dialogOverlay.evaluate((el) => getComputedStyle(el).backdropFilter), /blur/);
    const titleBox = await dialog
      .getByRole("heading", { name: "Choose from library" })
      .boundingBox();
    assert.ok((await dialogOverlay.boundingBox()).y >= titleBox.y + titleBox.height);
    assert.equal(
      await banner.locator("..").locator('[data-slot="attachment-drop-overlay"]').count(),
      0,
    );
    await search.dispatchEvent("drop", { dataTransfer: transfer });
    await dialog.waitFor({ state: "hidden" });
    await banner.getByText("library-drop.webp", { exact: true }).waitFor();

    const caption = thumbnail.getByRole("textbox", { name: "Thumbnail · Alternative text" });
    await transfer.evaluate((data) => {
      const [file] = data.files;
      data.items.clear();
      data.items.add(new File([file], "field-drop.webp", { type: file.type }));
    });
    const fieldDropTarget = thumbnail.locator("..");
    const fieldOverlay = fieldDropTarget.locator('[data-slot="attachment-drop-overlay"]');
    await caption.dispatchEvent("dragover", { dataTransfer: transfer });
    assert.equal(await fieldOverlay.innerText(), "Upload new");
    assert.deepEqual(
      await fieldOverlay.boundingBox(),
      await thumbnail.locator('[data-slot="attachment-media"]').boundingBox(),
    );
    await caption.dispatchEvent("dragleave", { dataTransfer: transfer });
    await fieldOverlay.waitFor({ state: "hidden" });
    await caption.dispatchEvent("dragover", { dataTransfer: transfer });
    await caption.dispatchEvent("drop", { dataTransfer: transfer });
    await transfer.dispose();
    await fieldOverlay.waitFor({ state: "hidden" });
    await thumbnail.getByText("field-drop.webp", { exact: true }).waitFor();
  });
  await test("dropping an image anywhere on the Markdown panel appends it to the draft", async (t) => {
    const page = await preview(t, `/en/admin/blogs/${existing}`);
    const previewPanel = page.getByRole("region", { name: "Preview", exact: true });
    const markdown = previewPanel.locator("..").getByRole("textbox");
    const overlay = page.locator('[data-slot="attachment-drop-overlay"]');
    await markdown.fill("First paragraph\n\nLast paragraph.");
    const original = await markdown.inputValue();
    await markdown.evaluate((field) => field.setSelectionRange(0, 5));

    const transfer = await page.evaluateHandle(() => {
      const data = new DataTransfer();
      data.setData("text/plain", "Dragged text");
      return data;
    });
    await previewPanel.dispatchEvent("dragover", { dataTransfer: transfer });
    assert.equal(await overlay.count(), 0);

    await transfer.evaluate((data) => {
      data.clearData();
      data.items.add(new File(["not an image"], "invalid.txt", { type: "text/plain" }));
    });
    await previewPanel.dispatchEvent("dragover", { dataTransfer: transfer });
    assert.equal(await overlay.innerText(), "Upload new");
    await previewPanel.dispatchEvent("drop", { dataTransfer: transfer });
    await actionToast(page, /JPEG, PNG or WebP/);
    assert.equal(await markdown.inputValue(), original);
    assert.equal(await overlay.count(), 0);

    const image = await readFile(
      new URL("../public/showroom/blogs/the_corner-illustration_lightbulb.webp", import.meta.url),
    );
    await transfer.evaluate(
      (data, bytes) => {
        data.items.clear();
        data.items.add(new File([new Uint8Array(bytes)], "inline.webp", { type: "image/webp" }));
      },
      [...image],
    );
    await previewPanel.dispatchEvent("dragover", { dataTransfer: transfer });
    assert.equal(await overlay.innerText(), "Upload new");
    await previewPanel.dispatchEvent("drop", { dataTransfer: transfer });
    await actionToast(page, "Image uploaded.");
    const appended = await markdown.inputValue();
    assert.equal(appended.slice(0, original.length), original);
    assert.match(appended.slice(original.length), /^\n\n!\[\]\(\.\/assets\/[\da-f-]+\)$/);
    await previewPanel.locator("img").waitFor();
    assert.equal(await overlay.count(), 0);

    await page.getByLabel("Read-only", { exact: true }).check();
    await previewPanel.dispatchEvent("dragover", { dataTransfer: transfer });
    assert.equal(await overlay.count(), 0);
    await previewPanel.dispatchEvent("drop", { dataTransfer: transfer });
    assert.equal(await markdown.inputValue(), appended);
    await transfer.dispose();
  });
  await test("image upload failure/retry, Markdown insertion, keyboard toolbar, deletion focus and read-only", async (t) => {
    const page = await preview(t, `/en/admin/blogs/${existing}`);
    const thumbnailPhoto = page.getByRole("button", { name: "Change — Thumbnail", exact: true });
    const bannerPhoto = page.getByRole("button", { name: "Change — Banner", exact: true });
    const uploaded = page.getByText("Image uploaded.", { exact: true });
    assert.equal(await uploaded.count(), 0);
    const previews = [
      [thumbnailPhoto, "Hand-drawn lightbulb with radiating lines"],
      [bannerPhoto, "Hand-drawn cup holding four pencils"],
    ];
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const [button, alt] of previews) {
        const imageBox = await button
          .locator("xpath=ancestor::*[@data-slot='attachment']")
          .getByRole("img", { name: alt, exact: true })
          .boundingBox();
        const buttonBox = await button.boundingBox();
        assert.ok(imageBox.height > 120);
        assert.ok(Math.abs(imageBox.x + imageBox.width - buttonBox.x - buttonBox.width - 8) < 1);
        assert.ok(Math.abs(imageBox.y + imageBox.height - buttonBox.y - buttonBox.height - 8) < 1);
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    const upload = page.getByLabel("Upload image — Thumbnail", { exact: true }),
      file = {
        name: "upload.png",
        mimeType: "image/png",
        buffer: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6f4sAAAAASUVORK5CYII=",
          "base64",
        ),
      };
    await thumbnailPhoto.click();
    const library = page.getByRole("dialog", { name: "Choose from library" });
    await library.getByText("blogs", { exact: true }).waitFor();
    const showList = library.getByRole("button", { name: "List view", exact: true });
    const showGallery = library.getByRole("button", { name: "Gallery view", exact: true });
    const coffee = library.getByRole("button", { name: /coffee-mug/ });
    await coffee.waitFor();
    assert.equal(await showList.locator(".lucide-list").count(), 1);
    assert.equal(await showList.getAttribute("aria-pressed"), null);
    assert.doesNotMatch(await showList.getAttribute("class"), /\bbg-primary\b/);
    const coffeePreview = coffee.locator("img");
    await coffeePreview.waitFor();
    await coffeePreview.evaluate((image) => image.decode());
    const filename = coffee.locator('[title="the_corner-illustration_coffee-mug.webp"]');
    const stem = filename.locator(".truncate");
    const extension = filename.getByText(".webp", { exact: true });
    const uploadDate = coffee.locator("time");
    assert.equal(await uploadDate.getAttribute("datetime"), "2026-09-16T09:00:00Z");
    assert.doesNotMatch(await coffee.innerText(), /WEBP ·/);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const titleBox = await filename.boundingBox();
      const dateBox = await uploadDate.boundingBox();
      const thumbnailBox = await coffeePreview.boundingBox();
      const suffixBox = await extension.boundingBox();
      assert.ok(titleBox.y < dateBox.y && dateBox.y < thumbnailBox.y);
      assert.ok(suffixBox.x + suffixBox.width <= titleBox.x + titleBox.width + 1);
      assert.ok(await stem.evaluate((node) => node.scrollWidth > node.clientWidth));
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await library.getByRole("button", { name: "Media", exact: true }).click();
    await library.getByRole("button", { name: "blogs", exact: true }).click();
    await library.getByRole("button", { name: "Drive", exact: true }).click();
    const search = library.getByRole("searchbox");
    await search.fill("plant-rounded");
    const plant = library.getByRole("button", { name: /plant-rounded/ });
    const plantPreview = plant.locator("img");
    await page.setViewportSize({ width: 390, height: 900 });
    await plantPreview.waitFor();
    await plantPreview.evaluate((image) => image.decode());
    await showList.press("Enter");
    assert.equal(await showGallery.locator(".lucide-layout-grid").count(), 1);
    assert.equal(await showGallery.getAttribute("aria-pressed"), null);
    assert.doesNotMatch(await showGallery.getAttribute("class"), /\bbg-primary\b/);
    await plant.waitFor();
    assert.equal(await search.inputValue(), "plant-rounded");
    assert.equal(await plantPreview.count(), 0);
    await showGallery.click();
    await plant.click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page
      .getByRole("group", { name: "Thumbnail", exact: true })
      .locator('[data-slot="attachment-file-name"]')
      .filter({ hasText: "plant-rounded" })
      .waitFor();
    await bannerPhoto.press("Enter");
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      library.getByRole("button", { name: "Upload new" }).click(),
    ]);
    assert.equal(await chooser.element().getAttribute("aria-label"), "Upload image — Banner");
    await chooser.setFiles(file);
    const crop = page.getByRole("dialog", { name: "Crop image", exact: true });
    await crop.getByRole("button", { name: "Cancel", exact: true }).click();
    await crop.waitFor({ state: "hidden" });
    const imageHint = "JPEG, PNG or WebP. Default maximum: 10 MiB.";
    assert.equal(await page.getByText(imageHint, { exact: true }).count(), 0);
    await upload.setInputFiles({
      name: "invalid.gif",
      mimeType: "image/gif",
      buffer: Buffer.from("invalid"),
    });
    await actionToast(page, imageHint);
    assert.equal(await crop.count(), 0);
    await page.getByLabel("Crop new blog images (1200 × 675)", { exact: true }).uncheck();
    await page.getByRole("button", { name: "Fail next upload", exact: true }).click();
    await upload.setInputFiles(file);
    await actionToast(
      page,
      /Storage is unavailable.*JPEG, PNG or WebP\. Default maximum: 10 MiB\./s,
    );
    await page
      .getByRole("group", { name: "Thumbnail", exact: true })
      .getByRole("button", { name: "Retry" })
      .click();
    await actionToast(page, "Image uploaded.");
    await page
      .getByRole("group", { name: "Thumbnail", exact: true })
      .getByText("upload.png", { exact: true })
      .waitFor();
    assert.equal(await uploaded.count(), 0);
    const text = page.getByRole("textbox", { name: "Content", exact: true });
    await text.fill("A new paragraph");
    await text.focus();
    await page.keyboard.press("ControlOrMeta+A");
    await page.getByRole("button", { name: "Bold", exact: true }).focus();
    await page.keyboard.press("Enter");
    assert.equal(await text.inputValue(), "**A new paragraph**");
    await page.getByRole("button", { name: "Insert image" }).click();
    const [inlineChooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.getByRole("dialog").getByRole("button", { name: "Upload new" }).click(),
    ]);
    await inlineChooser.setFiles(file);
    await actionToast(page, "Image uploaded.");
    assert.match(await text.inputValue(), /\.\/assets\/[\da-f-]+/);
    await saved(page);
    const trigger = page.getByRole("button", { name: "Delete post", exact: true });
    assert.equal((await trigger.innerText()).trim(), "Delete");
    assert.equal(await trigger.locator('svg[aria-hidden="true"]').count(), 1);
    await trigger.click();
    await page.getByRole("dialog").waitFor();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    assert.equal(await trigger.evaluate((node) => node === document.activeElement), true);
    await page.getByLabel("Read-only", { exact: true }).check();
    assert.equal(await page.getByRole("button", { name: "Save", exact: true }).count(), 0);
    assert.equal(await text.isDisabled(), true);
    assert.equal(await page.getByRole("button", { name: "Insert image" }).count(), 0);
    await page.getByLabel("Read-only", { exact: true }).uncheck();
    await trigger.click();
    await page.getByRole("button", { name: "Delete permanently", exact: true }).click();
    await page.getByRole("heading", { name: "Blog posts", exact: true }).waitFor();
    assert.equal(
      await page.getByRole("link", { name: "Make room for better ideas", exact: true }).count(),
      0,
    );
  });
  await test("categories, optional translations, required publication fields, directory states", async (t) => {
    const page = await preview(t, "/categories/new");
    await page.getByRole("button", { name: "Ideas & practice", exact: true }).hover();
    await page.getByRole("button", { name: "Add subcategory to Ideas & practice" }).click();
    await page.waitForURL((url) => url.searchParams.has("parent"));
    const english = page.getByRole("group", { name: "English", exact: true }),
      french = page.getByRole("group", { name: "Français", exact: true });
    await english
      .getByRole("textbox", { name: "Name (English)", exact: true })
      .fill("New category");
    await french
      .getByRole("textbox", { name: "Name (Français)", exact: true })
      .fill("Nouvelle catégorie");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await actionToast(page, "Category saved.");
    const navigation = page.getByRole("navigation", { name: "Categories", exact: true });
    await navigation.getByRole("button", { name: "New category", exact: true }).waitFor();
    const parentGroup = navigation.locator(":scope > ul > li").filter({
      has: page.getByRole("button", { name: "Ideas & practice", exact: true }),
    });
    assert.deepEqual(await parentGroup.locator("button:not([aria-label])").allTextContents(), [
      "Ideas & practice",
      "Design",
      "New category",
    ]);
    await page.getByRole("button", { name: "Delete category", exact: true }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.waitForURL("**/categories/new");
    await page.getByRole("link", { name: "Blogs", exact: true }).click();
    await directoryState(page, "Loading").click();
    await page.getByRole("status").filter({ hasText: "Loading" }).waitFor();
    await directoryState(page, "Error").click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Something went wrong. Please try again." })
      .waitFor();
    await page.getByRole("button", { name: "Error – Retry", exact: true }).click();
    await page.getByRole("link", { name: "An idea for tomorrow", exact: true }).click();
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await page
      .getByRole("alert")
      .filter({ hasText: "This field is required to publish." })
      .waitFor();
    await page.getByRole("tab", { name: "Français", exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill("Une idée");
    await page.getByLabel("Slug", { exact: true }).fill("une-idee");
    await page.getByRole("textbox", { name: "Content", exact: true }).fill("Un nouveau texte.");
    await page.getByLabel("Author", { exact: true }).selectOption("jordan");
    await saved(page);
    await page.getByRole("checkbox", { name: "As draft", exact: true }).uncheck();
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await confirmHistoryPublication(page);
    await actionToast(page, "This language is now published");
    await page.getByRole("link", { name: "Cards", exact: true }).click();
    await switchPreviewLanguage(page, "Français");
    await page.getByRole("link", { name: "Une idée", exact: true }).waitFor();
  });

  await test("language tabs support keyboard selection and protect unsaved translations", async (t) => {
    const page = await preview(t, `/en/admin/blogs/${existing}`);
    const english = page.getByRole("tab", { name: "English", exact: true });
    const french = page.getByRole("tab", { name: "Français", exact: true });
    assert.equal(await english.getAttribute("aria-selected"), "true");
    await english.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    assert.equal(await french.getAttribute("aria-selected"), "true");
    await page.getByRole("tabpanel", { name: "Français", exact: true }).waitFor();
    const title = page.getByRole("textbox", { name: "Title", exact: true });
    assert.equal(await title.inputValue(), "Faire de la place aux idées");
    await title.fill("Une traduction modifiée");
    assert.equal(await english.isDisabled(), false);
    await english.click();
    const leave = page.getByRole("dialog", { name: "Keep your changes?", exact: true });
    await leave.waitFor();
    await leave.getByRole("button", { name: "Close", exact: true }).click();
    assert.equal(await french.getAttribute("aria-selected"), "true");
    await page.getByRole("checkbox", { name: "As draft", exact: true }).check();
    await page.getByLabel("Simulate action failures", { exact: true }).check();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("alert").filter({ hasText: "Storage is unavailable" }).waitFor();
    assert.equal(await english.isDisabled(), false);
    assert.equal(await title.inputValue(), "Une traduction modifiée");
    await page.getByLabel("Simulate action failures", { exact: true }).uncheck();
    await saved(page);
    assert.equal(await english.isDisabled(), false);
    await english.click();
    assert.equal(await title.inputValue(), "Make room for better ideas");
    await french.click();
    assert.equal(await title.inputValue(), "Une traduction modifiée");
    await page.screenshot({ path: "/tmp/forge-blog-language-tabs-desktop.png", fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.shell.getByRole("button", { name: "Dark mode", exact: true }).click();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    await page.screenshot({
      path: "/tmp/forge-blog-language-tabs-mobile-dark.png",
      fullPage: true,
    });

    await openPreviewControls(page);
    await page.getByRole("link", { name: "Table", exact: true }).click();
    await page.getByRole("link", { name: "Create", exact: true }).click();
    const newTitle = page.getByRole("textbox", { name: "Title *", exact: true });
    await french.click();
    await newTitle.fill("Un nouveau brouillon");
    await english.click();
    const englishTitle = page.getByRole("textbox", { name: "Title", exact: true });
    assert.equal(await englishTitle.inputValue(), "");
    await page.getByRole("button", { name: "Pin English", exact: true }).click();
    assert.equal(await newTitle.inputValue(), "Un nouveau brouillon");
    await englishTitle.fill("A new draft");
    await page.getByRole("button", { name: "Create draft", exact: true }).click();
    await page.getByRole("textbox", { name: "Content", exact: true }).waitFor();
    assert.equal(await title.inputValue(), "A new draft");
    await french.click();
    assert.equal(await title.inputValue(), "Un nouveau brouillon");
  });

  await test("pinned blog translations keep independent drafts across successive saves", async (t) => {
    const page = await preview(t, `/en/admin/blogs/${existing}`);
    await page.getByRole("button", { name: "Pin English", exact: true }).click();
    const english = page.getByRole("region", { name: "English", exact: true });
    const french = page.getByRole("tabpanel", { name: "Français", exact: true });
    const title = (pane) => pane.getByRole("textbox", { name: "Title", exact: true });
    await title(english).fill("New post");
    await title(french).fill("Nouvel article");
    assert.equal(new URL(page.url()).searchParams.get("pinned"), "en");
    for (const pane of [english, french]) {
      await pane.getByRole("checkbox", { name: "As draft", exact: true }).check();
      await pane.getByRole("button", { name: "Save", exact: true }).click();
      await pane.getByRole("button", { name: "Save", exact: true, disabled: true }).waitFor();
      await pane.getByRole("button", { name: "Cancel", exact: true }).waitFor({ state: "hidden" });
      assert.equal(await title(french).inputValue(), "Nouvel article");
    }
    await page.getByRole("button", { name: "Unpin English", exact: true }).click();
    await english.waitFor({ state: "hidden" });
    assert.equal(await title(page).inputValue(), "New post");
    await page.getByRole("tab", { name: "Français", exact: true }).click();
    assert.equal(await title(page).inputValue(), "Nouvel article");
  });

  await test("editor and list badges use success, pending and not-started colors", async (t) => {
    const page = await preview(t, `/en/admin/blogs/${existing}`);
    const palettes = {
      Published: [
        ["rgb(220, 252, 231)", "rgb(22, 101, 52)"],
        ["rgb(5, 46, 22)", "rgb(134, 239, 172)"],
      ],
      "Unpublished changes": [
        ["rgb(255, 237, 213)", "rgb(154, 52, 18)"],
        ["rgb(67, 20, 7)", "rgb(253, 186, 116)"],
      ],
      Draft: [
        ["rgb(243, 244, 246)", "rgb(75, 85, 99)"],
        ["rgb(31, 41, 55)", "rgb(209, 213, 219)"],
      ],
    };
    for (const [label, colors] of Object.entries(palettes)) {
      const editorLabel = label === "Unpublished changes" ? "Draft" : label;
      if (label === "Unpublished changes") {
        await page.getByRole("textbox", { name: "Title", exact: true }).fill("A revised title");
        await saved(page);
      } else if (label === "Draft") {
        await page.getByRole("button", { name: "Publication status", exact: true }).click();
        // The badge changes optimistically; navigation waits for persistence.
        await actionToast(page, "This language is no longer public");
        await page
          .getByRole("button", { name: "Publication status", exact: true })
          .filter({ hasText: label })
          .waitFor();
      }
      for (const [index, theme] of ["Light", "Dark"].entries()) {
        const toggle = page.shell.getByRole("button", { name: "Dark mode", exact: true });
        if ((await toggle.getAttribute("aria-pressed")) !== String(theme === "Dark"))
          await toggle.click();
        assert.deepEqual(
          await page
            .getByRole("button", { name: "Publication status", exact: true })
            .filter({ hasText: editorLabel })
            .evaluate((node) => {
              const style = getComputedStyle(node);
              return [style.backgroundColor, style.color];
            }),
          colors[index],
        );
        if (label === "Published") {
          await page
            .getByRole("tabpanel")
            .locator("header")
            .first()
            .screenshot({
              path: `/tmp/forge-blog-published-${theme.toLowerCase()}.png`,
            });
        }
        await page.getByRole("link", { name: "Table", exact: true }).click();
        const row = page.getByRole("row").filter({
          has: page.locator(`a[href="/en/admin/blogs/${existing}"]`),
        });
        const badge = row.getByRole("button", {
          name: "Publication status: EN",
          exact: true,
        });
        assert.equal(await badge.getAttribute("title"), label);
        assert.deepEqual(
          await badge.evaluate((node) => {
            const style = getComputedStyle(node);
            return [style.backgroundColor, style.color];
          }),
          colors[index],
        );
        assert.equal(await badge.locator(".sr-only").textContent(), label);
        await row.getByRole("link").first().click();
      }
    }
  });
});
