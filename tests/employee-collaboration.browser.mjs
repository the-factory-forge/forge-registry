import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { chromium } from "./showroom-browser.mjs";
import { openPreviewControls } from "./showroom-helpers.mjs";

let browser;
before(async () => {
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
});
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
async function preview(t, path, options = {}) {
  const context = await browser.newContext(options);
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(base + path);
  await page.locator('[data-preview-ready="true"]').waitFor();
  await openPreviewControls(page);
  return page;
}

void test("employee deletion reviews linked groups and retains failure feedback before retry", async (t) => {
  const page = await preview(t, "/en/employees", {
    viewport: { width: 390, height: 900 },
    colorScheme: "dark",
  });
  await page.getByLabel("Review related plugin data").check();
  await page.getByLabel("Fail deletion confirmation").check();
  await page.shell.getByRole("button", { name: "Dark mode", exact: true }).click();
  await page.getByRole("button", { name: "Delete Sam Rivera", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Delete employee", exact: true });
  await dialog.getByText("Blogs", { exact: true }).waitFor();
  await dialog.getByText("Affected items (1)", { exact: true }).first().click();
  const link = dialog.getByRole("link", { name: "Make room for better ideas" });
  assert.match(await link.getAttribute("href"), /admin\/blogs/);
  const confirm = dialog.getByRole("button", { name: "Delete", exact: true });
  assert.equal(await confirm.isDisabled(), true);
  await dialog.getByLabel("Reassign articles", { exact: true }).check();
  await dialog.getByLabel("Keep pages", { exact: true }).check();
  assert.equal(await confirm.isDisabled(), true);
  await dialog.getByLabel("Replacement", { exact: true }).selectOption("admin");
  await page.screenshot({
    path: "/private/tmp/registry-intranet-delete-mobile.png",
    fullPage: true,
  });
  await confirm.click();
  await dialog.getByRole("alert").waitFor();
  assert.equal(await confirm.isDisabled(), true);
  assert.equal(
    await page.getByRole("cell", { name: "Sam Rivera", exact: true, includeHidden: true }).count(),
    1,
  );
  // Switch the demo failure before reopening; background controls are intentionally modal-inert.
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByLabel("Simulate action failures").check();
  await page.getByRole("button", { name: "Delete Sam Rivera", exact: true }).click();
  await dialog.getByRole("alert").waitFor();
  assert.equal(await confirm.isDisabled(), true);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByLabel("Simulate action failures").uncheck();
  await page.getByLabel("Fail deletion confirmation").uncheck();
  // The bulk trigger must use the same retention flow.
  await page.getByRole("checkbox", { name: "Select row: Sam Rivera", exact: true }).check();
  await page.getByRole("button", { name: "Delete selected items", exact: true }).click();
  await dialog.getByLabel("Keep articles and their author signature", { exact: true }).check();
  await dialog.getByLabel("Keep pages", { exact: true }).check();
  await confirm.click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await page.getByRole("cell", { name: "Sam Rivera", exact: true }).count(), 0);
});

void test("optional employee photos crop to WebP and preserve the editor on invalid input", async (t) => {
  const page = await preview(t, "/en/employees");
  await page.getByRole("link", { name: "Edit Sam Rivera", exact: true }).click();
  const editor = page.getByRole("region", { name: "Edit employee", exact: true });
  await editor.getByRole("textbox", { name: "Name", exact: true }).fill("Unsaved employee name");
  const header = editor.locator("header");
  const library = page.getByRole("dialog", { name: "Choose from library" });
  const upload = library.getByRole("button", { name: "Upload new" });
  const choosePhoto = header.getByRole("button", { name: "Upload photo", exact: true });
  const badge = choosePhoto.locator("span");
  const opacity = () => badge.evaluate((element) => getComputedStyle(element).opacity);
  assert.equal(await editor.locator('form input[type="file"]').count(), 0);
  assert.equal(await opacity(), "0");
  await choosePhoto.hover({ position: { x: 10, y: 10 } });
  assert.equal(await opacity(), "1");
  await header.getByRole("heading").hover();
  assert.equal(await opacity(), "0");
  await header.getByRole("link", { name: "sam@example.test", exact: true }).focus();
  await page.keyboard.press("Shift+Tab");
  assert.equal(await choosePhoto.evaluate((button) => button.matches(":focus-visible")), true);
  assert.equal(await opacity(), "1");
  await choosePhoto.press("Enter");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), upload.press("Enter")]);
  await chooser.setFiles({
    name: "broken.png",
    mimeType: "image/png",
    buffer: Buffer.from("not an image"),
  });
  const crop = page.getByRole("dialog", { name: "Crop image", exact: true });
  await crop.getByRole("alert").waitFor();
  await crop.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.equal(await choosePhoto.isEnabled(), true);
  assert.equal(
    await editor.getByRole("textbox", { name: "Name", exact: true }).inputValue(),
    "Unsaved employee name",
  );
  const bytes = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 600;
    canvas.height = 400;
    const context = canvas.getContext("2d");
    context.fillStyle = "teal";
    context.fillRect(0, 0, 600, 400);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await choosePhoto.click();
  const [newPhoto] = await Promise.all([page.waitForEvent("filechooser"), upload.click()]);
  await newPhoto.setFiles({
    name: "portrait.png",
    mimeType: "image/png",
    buffer: Buffer.from(bytes, "base64"),
  });
  await crop.getByRole("button", { name: "Use image", exact: true }).click();
  await crop.waitFor({ state: "hidden" });
  const image = header.locator("img");
  await image.waitFor();
  assert.equal(
    await editor.getByRole("button", { name: "Change photo", exact: true }).isEnabled(),
    true,
  );
  assert.equal(
    await image.evaluate(async (el) => (await (await fetch(el.src)).blob()).type),
    "image/webp",
  );
  await header.getByRole("button", { name: "Change photo" }).click();
  await library.getByRole("searchbox").fill("portrait-employee.webp");
  await library.getByRole("button", { name: /portrait-employee/ }).waitFor();
  await library.getByRole("button", { name: "Close" }).click();
  assert.equal(await image.evaluate((element) => element.naturalWidth), 512);
  assert.equal(
    await editor.getByRole("textbox", { name: "Name", exact: true }).inputValue(),
    "Unsaved employee name",
  );
});

void test("touch users can access profile actions on the Time tab", async (t) => {
  const page = await preview(t, "/en/employees/user?tab=time", {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const editor = page.getByRole("region", { name: "Edit employee" });
  const header = editor.locator("header");
  const button = header.getByRole("button", { name: "Upload photo" });
  const copy = header.getByRole("button", { name: "Copy email address" });
  assert.equal(await copy.evaluate((element) => getComputedStyle(element).opacity), "1");
  assert.equal(
    await editor.getByRole("tab", { name: "Time" }).getAttribute("aria-selected"),
    "true",
  );
  assert.equal(
    await button.locator("span").evaluate((element) => getComputedStyle(element).opacity),
    "1",
  );
  await button.tap();
  const library = page.getByRole("dialog", { name: "Choose from library" });
  const crop = page.getByRole("dialog", { name: "Crop image" });
  const imagePath = "**/showroom/products/maple-ruler.jpg";
  await page.route(imagePath, (route) =>
    route.request().resourceType() === "fetch" ? route.abort() : route.continue(),
  );
  await library.getByRole("button", { name: /maple-ruler/ }).tap();
  await header.getByRole("alert").filter({ hasText: "Could not load images" }).waitFor();
  assert.equal(await crop.count(), 0);
  await page.unroute(imagePath);
  await button.tap();
  await library.getByRole("searchbox").fill("maple");
  await library.getByRole("button", { name: /maple-ruler/ }).tap();
  await crop.getByRole("button", { name: "Use image" }).tap();
  await crop.waitFor({ state: "hidden" });
  await header.locator("img").waitFor();
  assert.equal(await header.getByRole("alert").count(), 0);
  assert.equal(await header.locator("img").evaluate((el) => el.naturalWidth), 512);
  assert.equal(
    await editor.getByRole("tab", { name: "Time" }).getAttribute("aria-selected"),
    "true",
  );
});
