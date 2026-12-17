import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";

await test("the Buttons catalog previews button styles and indexes registry and showroom actions", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(base + "/buttons");
  const main = page.getByRole("main");
  const save = main.getByRole("button", { name: "Save", exact: true });
  assert.equal(await save.getAttribute("type"), "button");
  assert.equal(await save.getAttribute("data-base-ui-tooltip-trigger"), null);
  const edit = main.getByRole("button", { name: "Edit", exact: true });
  await edit.hover();
  await page.getByRole("tooltip", { name: "Edit", exact: true }).waitFor();
  await edit.press("Escape");
  assert.equal(await main.getByRole("button", { name: "Unavailable" }).isDisabled(), true);
  await main.getByRole("button", { name: "Delete", exact: true }).click();
  assert.equal(await main.getByText("Delete the example?").count(), 0);
  await main.getByRole("button", { name: "Refresh", exact: true }).click();
  assert.equal(await main.getByRole("status").filter({ hasText: /\S/ }).count(), 0);
  const search = main.getByRole("searchbox");
  for (const path of ["plugins/accounting/editor.tsx", "showroom/header/theme-control.tsx"]) {
    await search.fill(path);
    const file = main.locator("details").filter({ hasText: path });
    await file.locator("summary").click();
    assert.ok((await file.getByRole("link").count()) > 0);
    assert.match(await file.getByRole("link").first().getAttribute("href"), /#L\d+$/);
  }
});

await test("Actions previews the sidebar toggle with and without motion", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base + "/buttons");
  const toggle = page.getByRole("main").getByRole("button", { name: "Actions", exact: true });
  const label = toggle.locator("span[aria-hidden]");
  const labelWidth = () => label.evaluate((element) => element.getBoundingClientRect().width);

  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.equal(await labelWidth(), 0);
  await toggle.hover();
  await page.getByRole("tooltip", { name: "Actions", exact: true }).waitFor();
  await toggle.press("Enter");
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  await page.getByRole("tooltip", { name: "Actions", exact: true }).waitFor({ state: "hidden" });
  assert.equal(
    await label.evaluate((element) => getComputedStyle(element).transitionProperty),
    "grid-template-columns",
  );
  await label.evaluate((element) =>
    Promise.all(element.getAnimations().map((animation) => animation.finished)),
  );
  assert.ok((await labelWidth()) > 0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await toggle.press("Space");
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.equal(await labelWidth(), 0);
  assert.equal(await label.evaluate((element) => element.getAnimations().length), 0);
});

await test("Secondary hover, conversation selection and FAQ navigation work in both themes", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());

  for (const [theme, width] of [
    ["light", 1280],
    ["dark", 390],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.goto(base + "/buttons");
    if (theme === "dark") await page.getByRole("button", { name: "Dark mode" }).click();
    assert.equal(
      await page.locator("html").evaluate((root) => getComputedStyle(root).colorScheme),
      theme,
    );
    const main = page.getByRole("main");
    const styles = main.getByRole("region", { name: "Button styles" });
    assert.equal(await styles.getByText("Ghost", { exact: true }).count(), 0);
    assert.equal(await styles.getByRole("button").count(), 5);
    assert.equal(await styles.getByText("Plain", { exact: true }).count(), 0);
    const custom = main.getByRole("region", { name: "Custom controls" });
    const status = custom.getByRole("link", { name: "Status toggle" });
    assert.equal(await status.getAttribute("href"), "/status");
    const secondary = styles.getByRole("button", { name: "Duplicate", exact: true });
    const primary = styles.getByRole("button", { name: "Save", exact: true });
    const colors = (button) =>
      button.evaluate((element) => {
        const style = getComputedStyle(element);
        return [style.backgroundColor, style.color];
      });
    const [restBackground, restText] = await colors(secondary);
    const [primaryBackground] = await colors(primary);
    assert.equal(restBackground, "rgba(0, 0, 0, 0)");
    assert.notEqual(restText, primaryBackground);
    await secondary.hover();
    assert.deepEqual(await colors(secondary), [restBackground, primaryBackground]);
    const layouts = main.getByRole("region", { name: "Button layouts" });
    const toolbar = layouts.getByRole("group", { name: "Photo navigation" });
    const next = toolbar.getByRole("button", { name: "Next photo" });
    await next.hover();
    assert.equal(
      await next.evaluate((button) => getComputedStyle(button).borderColor),
      "rgb(255, 255, 255)",
    );
    await next.click();
    await layouts.getByRole("img", { name: "Open linen notebook" }).waitFor();
    await toolbar.getByRole("button", { name: "Previous photo" }).click();
    await layouts.getByRole("img", { name: "Closed linen notebook" }).waitFor();
    const projects = layouts.getByRole("button", { name: "Project updates", exact: true });
    const employees = layouts.getByRole("button", { name: "Team directory", exact: true });
    const rowColors = (button) =>
      button.evaluate((element) => {
        const style = getComputedStyle(element.parentElement);
        return [style.backgroundColor, style.borderColor];
      });
    assert.equal(await projects.getAttribute("aria-current"), "page");
    const [selectedBackground, selectedBorder] = await rowColors(projects);
    assert.equal(selectedBackground, restBackground);
    assert.notEqual(selectedBorder, restBackground);
    assert.deepEqual(await rowColors(employees), [restBackground, restBackground]);
    for (const button of [projects, employees]) {
      await button.hover();
      assert.deepEqual(await rowColors(button), [restBackground, primaryBackground]);
    }
    await secondary.hover();
    await employees.focus();
    assert.deepEqual(await rowColors(employees), [restBackground, primaryBackground]);
    await employees.press("Enter");
    await primary.focus();
    assert.equal(await employees.getAttribute("aria-current"), "page");
    assert.equal(await projects.getAttribute("aria-current"), null);
    assert.deepEqual(await rowColors(employees), [restBackground, selectedBorder]);
    assert.deepEqual(await rowColors(projects), [restBackground, restBackground]);
    assert.equal(
      await layouts
        .getByRole("button", { name: "Delete conversation: Team directory" })
        .isEnabled(),
      true,
    );
    const faq = main.getByRole("link", { name: "FAQ", exact: true });
    const [fill, background] = await faq.evaluate((link) => [
      getComputedStyle(link).backgroundColor,
      getComputedStyle(document.body).backgroundColor,
    ]);
    assert.notEqual(fill, background, `FAQ fill should be visible in ${theme} mode`);
    await faq.press("Enter");
    await page.waitForURL("**/en/faq");
    await page.getByRole("heading", { name: "Your questions" }).waitFor();
    await page.close();
  }
});
