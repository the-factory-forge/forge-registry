import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { chromium } from "./showroom-browser.mjs";

const baseURL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";
let browser;
before(async () => {
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
});

void test("lightbox traps focus, preserves image clicks and restores focus after dismissal", async (t) => {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  t.after(() => page.close());
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${baseURL}/lightbox`);
  await page.waitForURL("**/attachments");
  const card = page.getByRole("group", { name: "Image without alt text", exact: true });
  await card.getByRole("button", { name: /^Photo/ }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /maple-ruler.jpg/ })
    .click();
  const trigger = card.getByRole("button", { name: /Click to enlarge.*Maple ruler/ });
  const dialog = page.getByRole("dialog", { name: "Maple ruler", exact: true });
  const image = trigger.getByRole("img", { name: "Maple ruler" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await trigger.hover();
  assert.deepEqual(
    await image.evaluate((node) => ({
      scale: getComputedStyle(node).scale,
      transition: getComputedStyle(node).transitionDuration,
    })),
    { scale: "none", transition: "0s" },
  );
  await page.mouse.move(0, 0);
  for (const [width, dark] of [
    [1440, false],
    [320, true],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    const theme = page.shell.getByRole("button", { name: "Dark mode", exact: true });
    if ((await theme.getAttribute("aria-pressed")) !== String(dark)) await theme.click();
    await trigger.focus();
    await trigger.press("Enter");
    await dialog.waitFor();
    const close = dialog.getByRole("button", { name: "Close", exact: true });
    await close.focus();
    for (const key of ["Tab", "Shift+Tab"]) {
      await page.keyboard.press(key);
      await close.and(page.locator(":focus")).waitFor();
    }
    await dialog.getByRole("img", { name: "Maple ruler" }).click();
    assert.equal(await dialog.isVisible(), true);
    const bounds = await dialog.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= width);
    await page.screenshot({ path: `/tmp/forge-lightbox-${width}.png` });
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await trigger.and(page.locator(":focus")).waitFor();
    await trigger.click();
    await close.click();
    await dialog.waitFor({ state: "hidden" });
    await trigger.and(page.locator(":focus")).waitFor();
    await trigger.click();
    await dialog.waitFor();
    await page.mouse.click(2, 2);
    await dialog.waitFor({ state: "hidden" });
    await trigger.and(page.locator(":focus")).waitFor();
  }
  assert.deepEqual(errors, []);
});

void test("media links restore the preview and Back closes it in one step", async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  const route = `${baseURL}/attachments`;
  const initial = `${route}?search=desk#factory-image-attachments`;
  await page.goto(initial);
  const card = page.getByRole("group", { name: "Image with alt text", exact: true });
  await card.getByRole("textbox").fill("Notebook draft");
  const trigger = card.getByRole("button", { name: /Click to enlarge.*Notebook draft/ });
  await trigger.click();
  await page.waitForURL((url) => url.searchParams.get("media") === "linen-notebook.jpg");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Next", exact: true }).click();
  await page.waitForURL((url) => url.searchParams.get("media") === "notebook-open");
  const mediaLink = page.url();
  assert.equal(new URL(mediaLink).searchParams.get("search"), "desk");
  assert.equal(new URL(mediaLink).hash, "#factory-image-attachments");

  await page.goBack();
  await page.waitForURL(initial);
  await dialog.waitFor({ state: "hidden" });
  await trigger.and(page.locator(":focus")).waitFor();
  assert.equal(await card.getByRole("textbox").textContent(), "Notebook draft");
  await page.goForward();
  await dialog.getByRole("img", { name: "Open linen notebook" }).waitFor();
  await page.reload();
  await dialog.getByRole("img", { name: "Open linen notebook" }).waitFor();

  const direct = await browser.newPage();
  t.after(() => direct.close());
  await direct.goto(mediaLink);
  const directDialog = direct.getByRole("dialog");
  await directDialog.getByRole("img", { name: "Open linen notebook" }).waitFor();
  await directDialog.getByRole("button", { name: "Close", exact: true }).click();
  await direct.waitForURL(initial);
  await directDialog.waitFor({ state: "hidden" });

  await direct.goto(`${route}?media=unknown`);
  await directDialog.waitFor({ state: "hidden" });
});

void test("collection keeps navigation usable across touch, keyboard and image failures", async (t) => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } });
  t.after(() => page.close());
  await page.goto(`${baseURL}/attachments/lightbox`);
  await page.waitForURL("**/attachments");
  await page.route("**/linen-notebook-open.jpg", (route) => route.abort(), { times: 1 });
  const trigger = page.getByRole("button", { name: /Click to enlarge.*Closed linen notebook/ });
  await trigger.click();
  const dialog = page.getByRole("dialog");
  const first = dialog.getByRole("img", { name: "Closed linen notebook" });
  await first.waitFor();
  await dialog.getByText("linen-notebook.jpg", { exact: true }).waitFor();
  await dialog.getByText("153.8 kB", { exact: true }).waitFor();
  await dialog.locator("dd").getByText("Closed linen notebook", { exact: true }).waitFor();
  await dialog.getByRole("status").filter({ hasText: "1 / 2" }).waitFor();
  await dialog.getByRole("button", { name: "Next", exact: true }).press("ArrowRight");
  await dialog.getByRole("status").filter({ hasText: "This image could not be loaded." }).waitFor();
  await dialog.getByRole("status").filter({ hasText: "2 / 2" }).waitFor();
  await dialog.getByText("linen-notebook-open.jpg", { exact: true }).waitFor();
  await dialog.getByText("99.7 kB", { exact: true }).waitFor();
  await dialog.locator("dd").getByText("Open linen notebook", { exact: true }).waitFor();
  assert.equal(await dialog.getByText("linen-notebook.jpg", { exact: true }).count(), 0);
  await dialog.getByRole("button", { name: "Next", exact: true }).click();
  await first.waitFor();
  const bounds = await first.boundingBox();
  assert.ok(bounds && bounds.width > 72);
  const touch = await page.context().newCDPSession(page);
  const point = { x: bounds.x + bounds.width * 0.8, y: bounds.y + bounds.height / 2 };
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ ...point, x: point.x - 68 }],
  });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await dialog.getByRole("img", { name: "Open linen notebook" }).waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await trigger.and(page.locator(":focus")).waitFor();
});

void test("the attachment card opens the selected image and keeps library selection independent", async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(`${baseURL}/attachments`);
  const card = page.getByRole("group", { name: "Image with alt text", exact: true });
  const empty = page.getByRole("group", { name: "Image without alt text", exact: true });
  assert.equal(await empty.locator("img").count(), 0);
  assert.equal(await empty.getByRole("textbox").count(), 0);
  await empty.getByRole("button", { name: "Photo — Image without alt text" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /maple-ruler.jpg/ })
    .click();
  await empty.getByRole("img", { name: "Maple ruler" }).waitFor();
  assert.equal(await empty.getByRole("textbox").count(), 0);
  await card.getByRole("img", { name: "Closed linen notebook" }).waitFor();
  const change = card.getByRole("button", { name: "Change — Image with alt text" });
  await change.click();
  const library = page.getByRole("dialog", { name: "Choose from library" });
  await library.getByRole("searchbox").fill("ruler");
  await library.getByRole("button", { name: /maple-ruler.jpg/ }).click();
  await change.and(page.locator(":focus")).waitFor();
  await card.getByRole("textbox").fill("Wooden ruler");
  const trigger = card.getByRole("button", { name: /Click to enlarge.*Wooden ruler/ });
  await trigger.press("Enter");
  const preview = page.getByRole("dialog", { name: "Wooden ruler" });
  assert.match(await preview.getByRole("img").getAttribute("src"), /maple-ruler\.jpg$/);
  await preview.locator("dd").getByText("Wooden ruler", { exact: true }).waitFor();
  await preview.getByRole("button", { name: "Close" }).press("Escape");
  await trigger.and(page.locator(":focus")).waitFor();
  await card.getByRole("button", { name: "Remove image — Image with alt text" }).click();
  assert.equal(await card.getByRole("button", { name: /enlarge/ }).count(), 0);
  await card.getByRole("button", { name: "Photo — Image with alt text" }).click();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    library.getByRole("button", { name: "Upload new" }).click(),
  ]);
  await chooser.setFiles(
    new URL("../public/showroom/products/linen-notebook-open.jpg", import.meta.url).pathname,
  );
  await card
    .locator('[data-slot="attachment-file-name"]')
    .getByText("linen-notebook-open.jpg", { exact: true })
    .waitFor();
  await card.getByRole("button", { name: "Click to enlarge", exact: true }).click();
  assert.match(await page.getByRole("dialog").locator("img").getAttribute("src"), /^blob:/);
  await page.getByRole("dialog").locator("dd").getByText("—", { exact: true }).waitFor();
});

void test("attachment filename edits stay inline and preserve the extension", async (t) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10000);
  t.after(() => page.close());
  await page.goto(`${baseURL}/attachments`);
  const card = page.getByRole("group", { name: "Image with alt text", exact: true });
  const empty = page.getByRole("group", { name: "Image without alt text", exact: true });
  const fileName = card.locator('[data-slot="attachment-file-name"]');
  const media = card.locator('[data-slot="attachment-media"]');
  const rename = fileName.getByRole("button", { name: "Rename file", exact: true });
  const editor = fileName.getByRole("textbox", { name: "Rename file", exact: true });

  assert.equal(await empty.getByRole("button", { name: "Rename file" }).count(), 0);
  assert.equal(await rename.evaluate((el) => getComputedStyle(el).opacity), "0");
  await fileName.getByText("linen-notebook", { exact: true }).hover();
  assert.equal(await rename.evaluate((el) => getComputedStyle(el).opacity), "1");
  const initialMedia = await media.boundingBox();
  await rename.click();
  assert.equal(await editor.getAttribute("contenteditable"), "plaintext-only");
  assert.equal(await editor.textContent(), "linen-notebook");
  assert.equal(await page.evaluate(() => getSelection()?.toString()), "linen-notebook");
  assert.equal(await fileName.getByText(".jpg", { exact: true }).isVisible(), true);
  assert.deepEqual(await media.boundingBox(), initialMedia);
  await editor.fill("Desk notebook");
  await editor.press("Enter");
  await fileName.getByText("Desk notebook.jpg", { exact: true }).waitFor();
  await rename.and(page.locator(":focus-visible")).waitFor();

  for (const [text, key] of [
    ["discarded", "Escape"],
    ["  ", "Enter"],
    ["folder/path", "Enter"],
  ]) {
    await rename.press("Enter");
    await editor.fill(text);
    await editor.press(key);
    await fileName.getByText("Desk notebook.jpg", { exact: true }).waitFor();
  }
  await rename.press("Enter");
  await editor.fill("Office\nnotebook");
  assert.deepEqual(await media.boundingBox(), initialMedia);
  await editor.press("Tab");
  await fileName.getByText("Office notebook.jpg", { exact: true }).waitFor();

  const download = page.waitForEvent("download");
  await card.getByRole("button", { name: /^Download image/ }).click();
  assert.equal((await download).suggestedFilename(), "Office notebook.jpg");
  await card.getByRole("button", { name: /^Change/ }).click();
  const picker = page.getByRole("dialog", { name: "Choose from library", exact: true });
  await picker.getByRole("searchbox").fill("Office notebook");
  await picker.getByRole("button", { name: /Office notebook\.jpg/ }).click();
  await fileName.getByText("Office notebook.jpg", { exact: true }).waitFor();
});

void test("attachment cards keep their height when selecting or removing an image", async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  const cards = page.locator('[data-slot="attachment"]');
  const heights = () =>
    cards.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().height),
    );
  const editable = page.getByRole("group", { name: "Image with alt text", exact: true });
  const empty = page.getByRole("group", { name: "Image without alt text", exact: true });
  for (const width of [1056, 700, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${baseURL}/attachments`);
    const [filledHeight, emptyHeight] = await heights();
    assert.equal(emptyHeight, filledHeight, `initial card height at ${width}px`);
    const photo = empty.getByRole("button", { name: /^Photo/ });
    const emptyPreview = await empty.locator('[data-slot="attachment-media"]').boundingBox();
    const upload = await photo.boundingBox();
    assert.equal(upload.y - emptyPreview.y, 8);
    assert.equal(emptyPreview.x + emptyPreview.width - upload.x - upload.width, 8);
    await photo.click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /maple-ruler.jpg/ })
      .click();
    await empty.getByRole("img", { name: "Maple ruler" }).waitFor();
    assert.deepEqual(await heights(), [filledHeight, filledHeight], `selected at ${width}px`);
    const remove = editable.getByRole("button", { name: /^Remove image/ });
    const preview = await editable.locator('[data-slot="attachment-media"]').boundingBox();
    const button = await remove.boundingBox();
    const change = editable.getByRole("button", { name: /^Change/ });
    assert.equal(await change.textContent(), "");
    const pencil = await change.boundingBox();
    assert.equal(pencil.y, button.y);
    assert.ok(pencil.x + pencil.width <= button.x);
    assert.equal(button.y - preview.y, 8);
    assert.equal(
      preview.x + preview.width - button.x - button.width,
      8,
      `remove button right inset at ${width}px`,
    );
    await remove.click();
    await editable.getByRole("button", { name: /^Photo/ }).waitFor();
    assert.deepEqual(await heights(), [filledHeight, filledHeight], `removed at ${width}px`);
  }
});

void test("attachment errors sit beside the alt text or empty label", async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(`${baseURL}/attachments`);
  for (const label of ["Image with alt text", "Image without alt text"]) {
    const field = page.getByRole("group", { name: label, exact: true });
    await field.locator('input[type="file"]').setInputFiles({
      name: "example.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("example"),
    });
    const status = field
      .getByRole("status")
      .filter({ hasText: "Choose a JPEG, PNG or WebP image." });
    await status.waitFor();
    for (const width of [1056, 700, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const caption = field.locator('[data-slot="attachment-title"]');
      assert.ok(await caption.evaluate((el) => el.scrollWidth <= el.clientWidth));
      const title = await caption.boundingBox();
      const badge = await status.boundingBox();
      assert.ok(
        badge.x >= title.x + title.width,
        `${label} places the status to the right at ${width}px`,
      );
      assert.ok(
        title.y < badge.y + badge.height && badge.y < title.y + title.height,
        `${label} keeps both on one row at ${width}px`,
      );
      const card = await field.locator('[data-slot="attachment"]').boundingBox();
      assert.ok(badge.x + badge.width <= card.x + card.width);
    }
  }
});

void test("attachment crop previews the selection, preserves it on cancel and resets", async (t) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  t.after(() => page.close());
  await page.goto(`${baseURL}/attachments#factory-attachment-crop`);
  const demo = page.getByRole("figure", { name: "Attachment crop" });
  const image = demo.getByRole("img");
  const edit = demo.getByRole("button", { name: "Crop and annotate" });
  const editor = page.getByRole("dialog", { name: "Edit image" });
  const width = () =>
    image.evaluate(async (photo) => {
      await photo.decode();
      return photo.naturalWidth;
    });
  const original = await width();
  await edit.click();
  await editor.getByRole("button", { name: "Crop", exact: true }).click();
  await editor.getByRole("button", { name: "Attach selection" }).click();
  await editor.waitFor({ state: "hidden" });
  const cropped = await width();
  assert.ok(cropped > 0 && cropped < original);

  await edit.click();
  await editor.getByRole("button", { name: "Cancel" }).click();
  assert.equal(await width(), cropped);
  await demo.getByRole("button", { name: "Reset image" }).click();
  assert.equal(await width(), original);
});
