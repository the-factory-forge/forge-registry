import assert from "node:assert/strict";
import { before, after, test } from "node:test";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { chromium } from "playwright";
import { createServer } from "vite";
let server, browser, base;
before(async () => {
  server = await createServer({
    configFile: false,
    plugins: [react(), tailwindcss()],
    resolve: { tsconfigPaths: true },
    server: { host: "127.0.0.1", port: 0 },
  });
  await server.listen();
  base = server.resolvedUrls.local[0];
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});
async function fixture(t, options = {}, name = "loading-indicator") {
  const page = await browser.newPage(options);
  t.after(() => page.close());
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(`${base}tests/fixtures/${name}.html`);
  await page
    .getByRole("button", {
      name: name === "loading-indicator" ? "Refresh" : "Finish loading",
      exact: true,
    })
    .waitFor();
  return page;
}
void test("nested providers share one indicator and fast success retains feedback without shifting content", async (t) => {
  const page = await fixture(t, { viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const main = await page.locator("main").boundingBox();
  const button = page.getByRole("button", { name: "Fast refresh", exact: true });
  await button.click();
  await page.getByText("Fast success", { exact: true }).waitFor();
  const bar = page.getByRole("progressbar", { name: "Chargement…" });
  assert.equal(await bar.count(), 1);
  assert.equal((await bar.locator("..").boundingBox()).y, 56);
  assert.equal(
    await bar.locator("..").evaluate((el) => getComputedStyle(el).pointerEvents),
    "none",
  );
  assert.equal(
    await bar
      .locator("..")
      .locator("div")
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  assert.deepEqual(await page.locator("main").boundingBox(), main);
  assert.equal(await button.evaluate((el) => el === document.activeElement), true);
  await bar.waitFor({ state: "hidden" });
});
void test("overlap, failure and unmount release the shared indicator", async (t) => {
  const page = await fixture(t);
  const button = page.getByRole("button", { name: "Refresh", exact: true });
  const bar = page.getByRole("progressbar");
  await button.click();
  await button.click();
  await bar.waitFor();
  await page.evaluate(() => window.loadingRequests[0].resolve());
  await page.waitForTimeout(350);
  assert.equal(await bar.isVisible(), true);
  await page.evaluate(() => window.loadingRequests[1].reject());
  await page.getByText("Failure", { exact: true }).waitFor();
  assert.equal(await bar.isVisible(), true);
  await bar.waitFor({ state: "hidden" });
  await button.click();
  await bar.waitFor();
  await page.getByRole("button", { name: "Toggle source" }).click();
  await bar.waitFor({ state: "hidden" });
  await page.evaluate(() => window.loadingRequests[2].resolve());
  assert.equal(await bar.count(), 0);
  await page.getByRole("button", { name: "Toggle source" }).click();
  await page.getByRole("button", { name: "Toggle loading" }).click();
  await bar.waitFor();
  await page.getByRole("button", { name: "Toggle source" }).click();
  await bar.waitFor({ state: "hidden" });
});

void test("the loading indicator sits above the navbar and behind the dialog and its backdrop", async (t) => {
  for (const width of [1440, 390]) {
    const page = await fixture(t, { viewport: { width, height: 844 }, reducedMotion: "reduce" });
    const bar = page.locator('[data-slot="loading-indicator"]');
    await page.getByRole("button", { name: "Toggle loading", exact: true }).click();
    await bar.waitFor();
    await page.getByRole("button", { name: "Open dialog" }).click();
    const dialog = page.getByRole("dialog", { name: "Test dialog" });
    await dialog.waitFor();
    const backdrop = page.locator('[data-slot="dialog-backdrop"]');
    const stackingLevel = (locator) =>
      locator.evaluate((element) => Number(getComputedStyle(element).zIndex));
    const barLayer = await stackingLevel(bar);
    assert.ok(barLayer > (await stackingLevel(page.locator("header"))));
    assert.ok(barLayer < (await stackingLevel(dialog)));
    assert.ok(barLayer < (await stackingLevel(backdrop)));
  }
});

void test("the loader grows from a fixed left edge and fills before hiding", async (t) => {
  for (const width of [1440, 390]) {
    const page = await fixture(t, {
      viewport: { width, height: 844 },
      reducedMotion: "no-preference",
    });
    await page.getByRole("button", { name: "Toggle loading", exact: true }).click();
    const bar = page.locator('[data-slot="loading-indicator"] > div');
    const motion = await bar.evaluate((el) => {
      const animation = el.getAnimations()[0];
      animation.pause();
      animation.currentTime = 250;
      const start = el.getBoundingClientRect().toJSON();
      animation.currentTime = 4000;
      const middle = el.getBoundingClientRect().toJSON();
      animation.finish();
      return { start, middle, end: el.getBoundingClientRect().toJSON() };
    });
    assert.equal(motion.start.x, 0);
    assert.equal(motion.middle.x, 0);
    assert.ok(motion.middle.width > motion.start.width);
    assert.ok(motion.end.width < width);
    await page.screenshot({ path: `/tmp/forge-loading-fill-${width}.png` });
    const time = new Date();
    await page.clock.install({ time });
    await page.clock.pauseAt(time);
    await page.getByRole("button", { name: "Toggle loading", exact: true }).click();
    assert.equal(await bar.locator("..").getAttribute("data-state"), "complete");
    const completion = await bar.evaluate((el) => {
      const animation = el.getAnimations()[0];
      const duration = animation.effect.getTiming().duration;
      animation.finish();
      return { duration, ...el.getBoundingClientRect().toJSON() };
    });
    assert.equal(completion.x, 0);
    assert.equal(completion.width, (await bar.locator("..").boundingBox()).width);
    assert.equal(completion.duration, 300);
    await page.clock.runFor(299);
    assert.equal(await bar.isVisible(), true);
    await page.clock.runFor(1);
    await bar.waitFor({ state: "hidden" });
  }
});

void test("employee loading preserves permitted navigation, tab selection and drafts without granting access", async (t) => {
  for (const width of [1440, 390]) {
    for (const theme of ["light", "dark"]) {
      const page = await fixture(
        t,
        { viewport: { width, height: 844 }, reducedMotion: "reduce" },
        "progressive-loading",
      );
      await page.evaluate((theme) => (document.documentElement.className = theme), theme);
      const editor = page.getByRole("region", { name: "Edit employee" });
      assert.equal(
        await editor.getByRole("link", { name: "Employees", exact: true }).isVisible(),
        true,
      );
      assert.equal(
        await editor.getByRole("heading", { name: "Employee details" }).isVisible(),
        true,
      );
      assert.equal(
        await editor.getByRole("textbox", { name: "Name", exact: true }).isDisabled(),
        true,
      );
      assert.equal(
        await editor.getByRole("button", { name: "Save", exact: true }).isDisabled(),
        true,
      );
      assert.equal(await editor.getByRole("button", { name: "Website", exact: true }).count(), 0);
      const status = editor.getByRole("status").filter({ hasText: "Loading employees" });
      assert.equal(await status.isVisible(), true);
      assert.ok((await status.getAttribute("class")).includes("bg-status-not-started"));
      assert.equal(
        await status.locator("svg").evaluate((el) => getComputedStyle(el).animationName),
        "none",
      );
      await page.screenshot({
        path: `/tmp/forge-progressive-loading-${width}-${theme}.png`,
        fullPage: true,
      });
      await editor.getByRole("tab", { name: "Time", exact: true }).click();
      await editor.getByRole("link", { name: "Timesheet", exact: true }).click();
      assert.equal(new URL(page.url()).hash, "#timesheet");
      await page.getByRole("button", { name: "Finish loading", exact: true }).click();
      await editor.getByRole("heading", { name: "Sam Rivera" }).waitFor();
      assert.equal(
        await editor.getByRole("tab", { name: "Time", exact: true }).getAttribute("aria-selected"),
        "true",
      );
      await editor.getByRole("tab", { name: "About", exact: true }).click();
      await editor.getByRole("textbox", { name: "Name", exact: true }).fill("Unsaved name");
      await page.getByRole("button", { name: "Refresh data", exact: true }).click();
      assert.equal(await editor.getByRole("heading", { name: "Sam Rivera" }).isVisible(), true);
      assert.equal(
        await editor.getByRole("textbox", { name: "Name", exact: true }).inputValue(),
        "Unsaved name",
      );
      assert.equal(
        await editor.getByRole("button", { name: "Save", exact: true }).isDisabled(),
        true,
      );
      await page.getByRole("button", { name: "Remove access", exact: true }).click();
      await editor.waitFor({ state: "hidden" });
      await page.close();
    }
  }
});

void test("Support refreshes once per visit after loading and still accepts manual refresh", async (t) => {
  const page = await fixture(t, {}, "supports-refresh");
  const finish = page.getByRole("button", { name: "Finish loading" });
  const refresh = page.getByRole("button", { name: "Refresh tickets" });
  const count = page.getByText(/^Refreshes: /);
  const icon = refresh.locator("svg");
  const animation = () => icon.evaluate((element) => getComputedStyle(element).animationName);
  const colors = () =>
    refresh.evaluate((button) => {
      const { backgroundColor, borderColor } = getComputedStyle(button);
      return {
        backgroundColor,
        borderColor,
        icon: getComputedStyle(button.querySelector("svg")).color,
      };
    });
  const pending = await colors();
  assert.equal(pending.borderColor, pending.icon);
  assert.equal(await count.textContent(), "Refreshes: 0");
  assert.equal(await animation(), "spin");
  assert.equal(await refresh.getAttribute("aria-busy"), "true");
  assert.equal(await page.getByText("Loading tickets…").count(), 1);
  assert.equal(await page.locator("header output.sr-only").textContent(), "Loading tickets…");
  assert.equal(await page.locator('tbody tr[aria-hidden="true"]').count(), 3);
  await finish.click();
  await page.getByText("Refreshes: 1").waitFor();
  assert.equal(await animation(), "spin");
  await finish.click();
  const idle = await colors();
  assert.notEqual(idle.icon, pending.icon);
  assert.notEqual(idle.backgroundColor, pending.backgroundColor);
  assert.notEqual(idle.borderColor, pending.borderColor);
  await page.getByRole("columnheader", { name: "Title" }).getByRole("button").click();
  assert.equal(await count.textContent(), "Refreshes: 1");
  assert.equal(await animation(), "none");
  await refresh.hover();
  const tooltip = page.getByRole("tooltip", { name: "Refresh tickets" });
  await tooltip.waitFor();
  await refresh.click();
  await page.getByText("Refreshes: 2").waitFor();
  await tooltip.waitFor({ state: "hidden" });
  assert.equal(await refresh.isDisabled(), true);
  assert.equal(await animation(), "spin");
  assert.deepEqual(await colors(), pending);
  assert.equal(await page.locator("header output.sr-only").textContent(), "Loading tickets…");
  await finish.click();
  await icon.evaluate((element) => Promise.all(element.getAnimations().map((a) => a.finished)));
  assert.equal(await animation(), "none");
  assert.deepEqual(await colors(), idle);
  await page.getByRole("button", { name: "Reopen queue" }).click();
  await page.getByText("Refreshes: 3").waitFor();
  await finish.click();
  assert.equal(await refresh.isEnabled(), true);
  assert.equal(await count.textContent(), "Refreshes: 3");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await refresh.click();
  await page.getByText("Refreshes: 4").waitFor();
  assert.deepEqual(await colors(), pending);
  assert.equal(await animation(), "none");
  assert.equal(await refresh.getAttribute("aria-busy"), "true");
  await finish.click();
  assert.equal(await refresh.isEnabled(), true);
});

void test("Support moves failed refresh recovery into the toolbar and retains tickets", async (t) => {
  const page = await fixture(t, { viewport: { width: 390, height: 844 } }, "supports-refresh");
  const finish = page.getByRole("button", { name: "Finish loading" });
  const refresh = page.getByRole("button", { name: "Refresh tickets" });
  await finish.click();
  await page.getByText("Refreshes: 1").waitFor();
  await finish.click();
  const rows = page.locator("tbody tr");
  const tickets = await rows.allTextContents();
  assert.ok(tickets.length);
  await refresh.click();
  await page.getByRole("button", { name: "Fail loading" }).click();

  const header = page.locator("header");
  const retry = header.getByRole("button", { name: /Error.*Try again/ });
  assert.equal(await retry.textContent(), "Error");
  assert.equal(await retry.locator("svg.lucide-refresh-cw-off").isVisible(), true);
  assert.match(await header.getByRole("alert").textContent(), /Could not load tickets/);
  assert.equal(await refresh.count(), 0);
  assert.deepEqual(await rows.allTextContents(), tickets);

  await retry.press("Enter");
  assert.equal(await refresh.isDisabled(), true);
  assert.equal(await retry.count(), 0);
  await finish.click();
  assert.equal(await refresh.isEnabled(), true);
  assert.equal(await header.getByRole("alert").count(), 0);
  assert.equal(await page.getByText(/^Refreshes: /).textContent(), "Refreshes: 2");
});
