import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";

await test("Child header keeps its breadcrumb and divider with or without optional content", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base);
  const example = page.locator('main a[href="/child-header"]');
  await example.waitFor();
  await page.getByRole("button", { name: "Component", exact: true }).click();
  await example.getByText("Component", { exact: true }).waitFor();
  await example.click();

  const stage = page.getByRole("main", { name: "Component preview" });
  await stage.getByRole("heading", { name: "Headers", level: 1 }).waitFor();
  const preview = stage.getByRole("figure", { name: "Child header", exact: true });
  const pagePreview = stage.getByRole("figure", { name: "Page header", exact: true });
  const childOptions = page.getByRole("group", { name: "Child header" });
  const header = preview.locator("header");
  const trail = header.getByRole("navigation", { name: "Breadcrumb" });
  const title = header.getByRole("heading", { name: "Site visit", level: 1 });
  const status = header.getByRole("button", { name: "Visit status: Planned" });
  await status.waitFor();
  const navBox = await trail.boundingBox();
  const statusBox = await status.boundingBox();
  const stageBox = await stage.boundingBox();
  const previewBox = await preview.boundingBox();
  const pagePreviewBox = await pagePreview.boundingBox();
  assert.ok(previewBox.x > stageBox.x && navBox.x > previewBox.x);
  assert.ok(pagePreviewBox.y + pagePreviewBox.height <= previewBox.y);
  assert.ok(navBox.x + navBox.width <= statusBox.x);
  assert.ok(statusBox.y < (await title.boundingBox()).y);
  assert.equal(await trail.locator('[aria-current="page"]').textContent(), "Site visit");

  await status.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitemradio", { name: "Completed" }).focus();
  await page.keyboard.press("Enter");
  await header.getByRole("button", { name: "Visit status: Completed" }).waitFor();
  await header.getByText("24 Station Road").waitFor();
  const coordinator = header.getByRole("link", { name: "View coordinator profile" });
  assert.equal(await coordinator.getAttribute("href"), "/en/employees/admin");
  await header.getByText("Visit coordinator", { exact: true }).waitFor();
  await childOptions.getByLabel("Icon and role").uncheck();
  assert.equal(await coordinator.count(), 0);
  assert.equal(await header.getByText("Visit coordinator", { exact: true }).count(), 0);
  await childOptions.getByLabel("Actions").uncheck();
  await childOptions.getByLabel("Subtitle").uncheck();
  await pagePreview
    .getByText("The shared header for FAQ, Contact, and other inner pages.")
    .waitFor();
  assert.equal(await header.getByRole("button").count(), 0);
  assert.equal(await header.getByText("24 Station Road").count(), 0);
  assert.equal(await title.isVisible(), true);
  assert.equal(await trail.isVisible(), true);
  assert.equal(await header.evaluate((el) => getComputedStyle(el).borderBottomWidth), "1px");

  await childOptions.getByLabel("Actions").check();
  await childOptions.getByLabel("Subtitle").check();
  await childOptions.getByLabel("Icon and role").check();
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  const narrowStatus = await header
    .getByRole("button", { name: "Visit status: Completed" })
    .boundingBox();
  const narrowHeader = await header.boundingBox();
  assert.ok(
    Math.abs(narrowStatus.x + narrowStatus.width - narrowHeader.x - narrowHeader.width) < 2,
  );
  assert.ok(narrowHeader.x + narrowHeader.width <= 320);
  assert.ok(await header.evaluate((el) => el.scrollWidth <= el.clientWidth));
  assert.ok(await stage.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  for (const { figure, item } of [
    { figure: preview, item: "child-header" },
    { figure: pagePreview, item: "page-hero" },
  ]) {
    const caption = figure.locator("figcaption");
    const command = `pnpm dlx shadcn add @forge/${item}`;
    assert.equal(await caption.locator("code").textContent(), command);
    await caption.getByRole("button", { name: /Copy install command/ }).click();
    await page.waitForFunction(
      async (expected) => (await navigator.clipboard.readText()) === expected,
      command,
    );
  }
  await trail.getByRole("link", { name: "Components" }).focus();
  await page.keyboard.press("Enter");
  await example.waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Component", exact: true }).getAttribute("aria-pressed"),
    "true",
  );
});
