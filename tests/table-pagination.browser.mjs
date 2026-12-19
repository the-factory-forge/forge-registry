import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";
import { openPreviewControls } from "./showroom-helpers.mjs";

const baseURL = process.env.TEST_BASE_URL ?? "http://localhost:3000";

void test("the post table defaults to newest updates first and remembers the last column direction", async (t) => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  t.after(() => browser.close());
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${baseURL}/table-pagination?postPage=2&cursor=1#posts`);
  const posts = page.getByRole("region", { name: "Blog posts", exact: true });
  const title = posts.getByRole("button", { name: "Title", exact: true });
  const first = posts.locator("tbody tr:first-child td:nth-child(2)");
  const active = posts.locator("th[aria-sort]");
  await first.getByText("An idea for tomorrow", { exact: true }).waitFor();
  assert.equal(await active.getAttribute("aria-sort"), "descending");
  assert.equal(await active.getByRole("button", { name: "Updated", exact: true }).count(), 1);
  await title.click();
  await first.getByText("A fresh perspective", { exact: true }).waitFor();
  assert.equal(await active.getAttribute("aria-sort"), "ascending");
  assert(!new URL(page.url()).searchParams.has("postPage"));
  await title.press("Space");
  await first.getByText("Working together", { exact: true }).waitFor();
  assert.equal(await active.getAttribute("aria-sort"), "descending");
  await page.reload();
  await title.press("Enter");
  await first.getByText("A fresh perspective", { exact: true }).waitFor();
  assert.equal(await active.getAttribute("aria-sort"), "ascending");
  const selected = new URL(page.url());
  assert.equal(selected.searchParams.get("sort"), "title");
  assert.equal(selected.searchParams.get("direction"), "asc");
  assert.equal(selected.searchParams.get("cursor"), "1");
  assert.equal(selected.hash, "#posts");
  await page.goBack();
  await first.getByText("Working together", { exact: true }).waitFor();
  await page.goForward();
  await first.getByText("A fresh perspective", { exact: true }).waitFor();
  await page.goBack();
  await page.goBack();
  await page.goBack();
  await first.getByText("An idea for tomorrow", { exact: true }).waitFor();
  assert.equal(await active.getAttribute("aria-sort"), "descending");
  assert.equal(await active.getByRole("button", { name: "Updated", exact: true }).count(), 1);
  const reopened = await context.newPage();
  await reopened.goto(`${baseURL}/table-search`);
  await reopened.goto(`${baseURL}/table-pagination?postPage=2&cursor=1#posts`);
  await reopened.waitForURL((url) => url.searchParams.get("direction") === "asc");
  assert.equal(new URL(reopened.url()).searchParams.get("postPage"), "2");
  assert.equal(new URL(reopened.url()).hash, "#posts");
  await reopened.goBack();
  assert.equal(new URL(reopened.url()).pathname, "/table-search");
  await reopened.close();
  await page.goto(`${baseURL}/table-pagination?sort=title&direction=sideways`);
  await first.getByText("A fresh perspective", { exact: true }).waitFor();
  assert.equal(await active.getAttribute("aria-sort"), "ascending");
  const updated = posts.getByRole("button", { name: "Updated", exact: true });
  await updated.click();
  await first.getByText("Make room for better ideas", { exact: true }).waitFor();
  assert.equal(await active.getAttribute("aria-sort"), "descending");
  assert(!new URL(page.url()).searchParams.has("sort"));
  await updated.click();
  await first.getByText("Small improvements", { exact: true }).waitFor();
  assert.equal(await active.getAttribute("aria-sort"), "ascending");
});

void test("combined table demo supports discovery, search, pagination and stable request states", async (t) => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(baseURL);
  await page.locator('[data-preview-ready="true"]').waitFor();
  const card = page.locator('main a[href="/table-pagination"]');
  assert.equal(await card.count(), 1);
  assert.equal(await card.getByRole("heading", { name: "Table", exact: true }).count(), 1);
  assert.equal(await page.locator('main a[href="/table-search"]').count(), 0);
  const directorySearch = page.getByRole("searchbox", { name: "Search examples" });
  for (const category of ["All", "Component"]) {
    await page.getByRole("button", { name: category, exact: true }).click();
    for (const query of ["table", "pagination"]) {
      await directorySearch.fill(query);
      assert.equal(await page.locator("main a h2").count(), 1);
      assert.equal(await card.count(), 1);
    }
  }
  await card.click();
  const nav = page.getByRole("navigation", { name: "Blog post pages", exact: true });
  const previous = nav.getByRole("button", { name: "Previous page" });
  const next = nav.getByRole("button", { name: "Next page" });
  const geometry = () =>
    nav.evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x: x + scrollX, y: y + scrollY, width, height };
    });
  await nav.waitFor();
  assert.equal(await previous.isDisabled(), true);
  await next.focus();
  await page.keyboard.press("Enter");
  assert.match(await nav.innerText(), /2\/3/);
  await next.click();
  assert.match(await nav.innerText(), /3\/3/);
  assert.equal(await next.isDisabled(), true);
  await previous.click();
  assert.match(await nav.innerText(), /2\/3/);
  const posts = page.getByRole("region", { name: "Blog posts", exact: true });
  await posts.getByRole("button", { name: "Search blog posts", exact: true }).click();
  const search = posts.getByRole("searchbox", { name: "Search blog posts" });
  await search.fill("idea");
  assert.match(await nav.innerText(), /2 posts[\s\S]*1\/1/);
  assert.equal(await posts.getByRole("row").count(), 3);
  assert.equal(await previous.isDisabled(), true);
  assert.equal(await next.isDisabled(), true);
  await search.fill("no matching post");
  await posts.getByText("No matches.", { exact: true }).waitFor();
  assert.match(await nav.innerText(), /0 posts[\s\S]*1\/1/);
  await posts.getByRole("button", { name: "Clear search blog posts" }).click();
  assert.match(await nav.innerText(), /7 posts[\s\S]*1\/3/);
  assert.equal(await posts.getByRole("row").count(), 4);
  assert.equal(await search.evaluate((element) => element === document.activeElement), true);
  await next.click();
  assert.match(await nav.innerText(), /2\/3/);
  const cursor = page.getByRole("navigation", { name: "File batches" });
  await cursor.getByRole("button", { name: "Next page" }).click();
  await cursor.getByRole("button", { name: "Next page" }).click();
  assert.equal(await cursor.getByRole("button", { name: "Next page" }).isDisabled(), true);
  assert.equal(await cursor.locator("[aria-live]").innerText(), "3");
  await cursor.getByRole("button", { name: "Previous page" }).click();
  assert.equal(await cursor.locator("[aria-live]").innerText(), "2");
  await cursor.getByRole("button", { name: "Previous page" }).click();
  assert.equal(await cursor.getByRole("button", { name: "Previous page" }).isDisabled(), true);
  // Explicitly open settings so the mobile breakpoint cannot collapse them mid-check.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await openPreviewControls(page);
  for (const dark of [false, true]) {
    const theme = page.shell.getByRole("button", { name: "Dark mode", exact: true });
    if ((await theme.getAttribute("aria-pressed")) !== String(dark)) await theme.click();
    for (const width of [1440, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.getByLabel("Table state", { exact: true }).selectOption("ready");
      await nav.getByText("1/3", { exact: true }).waitFor();
      await posts.evaluate((element) =>
        Promise.allSettled(
          element.getAnimations({ subtree: true }).map((animation) => animation.finished),
        ),
      );
      const ready = await geometry();
      const scroll = posts.getByRole("region", { name: "Scrollable blog posts" });
      const actions = posts.locator("tr > :last-child");
      const bounds = () =>
        actions.evaluateAll((cells) =>
          cells.map((cell) => {
            const box = cell.getBoundingClientRect();
            const container = cell.closest("table").parentElement.getBoundingClientRect();
            return {
              x: box.x,
              right: box.right,
              edge: container.right,
              position: getComputedStyle(cell).position,
            };
          }),
        );
      await scroll.evaluate((element) => {
        element.scrollLeft = 0;
      });
      const before = await bounds();
      await scroll.evaluate((element) => {
        element.scrollLeft = element.scrollWidth;
      });
      const after = await bounds();
      for (let index = 0; index < after.length; index++) {
        assert.equal(after[index].position, "sticky");
        assert.ok(Math.abs(after[index].x - before[index].x) <= 1);
        assert.ok(Math.abs(after[index].right - after[index].edge) <= 1);
      }
      if (width === 320) assert.ok(await scroll.evaluate((element) => element.scrollLeft > 0));
      const tableState = page.getByLabel("Table state", { exact: true });
      const reload = posts.getByRole("button", { name: "Reload posts" });
      for (const state of ["loading", "error"]) {
        await tableState.selectOption(state);
        await posts
          .getByText(state === "loading" ? "Loading posts…" : "Could not load posts.", {
            exact: true,
          })
          .waitFor();
        assert.deepEqual(await geometry(), ready);
        assert.equal(await next.isDisabled(), true);
        assert.equal(await previous.isDisabled(), true);
        assert.equal(
          await posts
            .getByRole("button", { name: /^Edit / })
            .first()
            .isDisabled(),
          true,
        );
      }
      const errorURL = page.url();
      await reload.focus();
      await page.keyboard.press("Enter");
      await reload.waitFor({ state: "hidden" });
      assert.equal(await tableState.inputValue(), "ready");
      assert.equal(await posts.getByRole("alert").count(), 0);
      assert.equal(await next.isEnabled(), true);
      assert.equal(page.url(), errorURL);
      assert.equal(
        await posts
          .getByRole("heading", { name: "Blog posts" })
          .evaluate((heading) => heading === document.activeElement),
        true,
      );
      await tableState.selectOption("empty");
      assert.match(await nav.innerText(), /0 posts[\s\S]*1\/1/);
      assert.equal(await next.isDisabled(), true);
      assert.equal(await previous.isDisabled(), true);
      assert.equal(
        await next.evaluate((element) => element.getBoundingClientRect().height),
        width < 768 ? 40 : 32,
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await page.getByLabel("Table state", { exact: true }).selectOption("ready");
      await posts.getByRole("button", { name: "Search blog posts", exact: true }).click();
      await search.fill("idea");
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await search.press("Escape");
      await posts.evaluate((element) =>
        Promise.allSettled(
          element.getAnimations({ subtree: true }).map((animation) => animation.finished),
        ),
      );
      await page.screenshot({
        path: `/private/tmp/table-pagination-${dark ? "dark" : "light"}-${width}.png`,
        fullPage: true,
      });
    }
  }
  assert.deepEqual(errors, []);
});

void test("the shared status menu filters posts before paging and restores the view from the URL", async (t) => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(
    `${baseURL}/table-pagination?q=e&postStatus=unknown&postPage=2&sort=title&direction=asc&cursor=1#posts`,
  );
  const posts = page.getByRole("region", { name: "Blog posts", exact: true });
  const nav = posts.getByRole("navigation", { name: "Blog post pages" });
  const filter = posts.getByRole("button", { name: "Filter by status", exact: true });
  const active = posts.getByRole("button", { name: "Filter by status: Unpublished changes" });
  const option = (name) => page.getByRole("menuitemradio", { name, exact: true });
  await nav.getByText("2/3", { exact: true }).waitFor();
  await posts.getByRole("checkbox", { name: "Select all posts on this page" }).check();
  await filter.press("Enter");
  assert.equal(await option("All statuses").getAttribute("aria-checked"), "true");
  await option("Unpublished changes").press("Enter");
  await active.waitFor();
  const url = new URL(page.url());
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    q: "e",
    postStatus: "changed",
    sort: "title",
    direction: "asc",
    cursor: "1",
  });
  assert.equal(url.hash, "#posts");
  assert.match(await nav.innerText(), /2 posts[\s\S]*1\/1/);
  assert.deepEqual(await posts.locator("tbody tr td:nth-child(2)").allTextContents(), [
    "Notes from our workbench",
    "Small improvements",
  ]);
  await posts.getByRole("button", { name: "Delete selected posts (0)" }).waitFor();
  const search = posts.getByRole("searchbox", { name: "Search blog posts" });
  await search.fill("a");
  await nav.getByText("1 post", { exact: true }).waitFor();
  assert.deepEqual(await posts.locator("tbody tr td:nth-child(2)").allTextContents(), [
    "Small improvements",
  ]);
  await search.fill("e");
  await nav.getByText("2 posts", { exact: true }).waitFor();
  await page.reload();
  await active.click();
  assert.equal(await option("Unpublished changes").getAttribute("aria-checked"), "true");
  await option("All statuses").click();
  await nav.getByText("7 posts", { exact: true }).waitFor();
  assert.equal(new URL(page.url()).searchParams.has("postStatus"), false);
  await page.goBack();
  await nav.getByText("2 posts", { exact: true }).waitFor();
  await page.goForward();
  await filter.waitFor();
});

void test("post actions are illustrative and the URL restores navigation", async (t) => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`${baseURL}/table-pagination?postPage=2&cursor=1&sort=status`);
  const nav = page.getByRole("navigation", { name: "Blog post pages", exact: true });
  await nav.getByText("2/3", { exact: true }).waitFor();
  await nav.getByRole("button", { name: "Next page" }).click();
  await nav.getByText("3/3", { exact: true }).waitFor();
  await page.goBack();
  await nav.getByText("2/3", { exact: true }).waitFor();
  await page.goForward();
  await page.reload();
  await nav.getByText("3/3", { exact: true }).waitFor();
  assert.equal(
    await page.getByRole("navigation", { name: "File batches" }).locator("[aria-live]").innerText(),
    "2",
  );
  const create = page.getByRole("button", { name: "Create post", exact: true });
  const bulkDelete = page.getByRole("button", { name: "Delete selected posts (0)", exact: true });
  assert.equal(await create.locator(".lucide-plus").count(), 1);
  assert.equal(
    await create.evaluate((button) => button.nextElementSibling?.getAttribute("aria-label")),
    await bulkDelete.getAttribute("aria-label"),
  );
  assert.equal(await create.isDisabled(), true);
  assert.equal(await bulkDelete.isDisabled(), true);
  assert.equal(await nav.getByRole("button", { name: "Next page" }).isDisabled(), true);
  for (const action of ["Edit", "Delete"]) {
    const button = page.getByRole("button", { name: `${action} Small improvements`, exact: true });
    assert.equal(await button.isDisabled(), true);
  }
  await page.goto(`${baseURL}/table-pagination?postPage=invalid&cursor=-1&q=123`);
  await nav.getByText("1/3", { exact: true }).waitFor();
});

void test("post selection is limited to the current page and bulk deletion stays disabled", async (t) => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`${baseURL}/table-pagination`);
  const posts = page.getByRole("region", { name: "Blog posts", exact: true });
  const selectAll = posts.getByRole("checkbox", { name: "Select all posts on this page" });
  const bulk = (count) =>
    posts.getByRole("button", { name: `Delete selected posts (${count})`, exact: true });
  const nav = posts.getByRole("navigation", { name: "Blog post pages" });
  assert.equal(await bulk(0).isDisabled(), true);
  await posts.getByRole("checkbox", { name: "Select Make room for better ideas" }).press("Space");
  assert.equal(await selectAll.evaluate((checkbox) => checkbox.indeterminate), true);
  await nav.getByRole("button", { name: "Next page" }).click();
  await nav.getByText("2/3", { exact: true }).waitFor();
  assert.equal(await bulk(0).isDisabled(), true);
  await selectAll.check();
  assert.equal(await bulk(3).isDisabled(), true);
  assert.match(await nav.innerText(), /7 posts/);
});
