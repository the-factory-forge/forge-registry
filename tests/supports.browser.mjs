import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import test from "node:test";

import { actionToast } from "./action-toast-helpers.mjs";
import { chromium } from "./showroom-browser.mjs";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6f4sAAAAASUVORK5CYII=",
  "base64",
);
const gif = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

await test("support workflow preserves drafts, renders safe Markdown and keeps closed replies closed", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const remote = [];
  page.on("request", (request) => {
    if (request.url().includes("support-tracker.invalid")) remote.push(request.url());
  });
  await page.goto(`${base}/en/intranet/supports`);
  await page.getByRole("table").waitFor();
  assert.equal(await page.getByRole("columnheader").nth(2).textContent(), "Priority");
  await page.getByRole("button", { name: "Refresh tickets", exact: true }).click();
  const firstTicket = page.getByRole("row").filter({
    has: page.getByRole("link", { name: "Bug: Contact form confirmation is missing", exact: true }),
  });
  assert.equal(await firstTicket.getByRole("cell").nth(2).textContent(), "No priority");
  assert.equal(await firstTicket.locator("time").textContent(), "Oct 25, 2026, 00:00");
  await page.getByRole("button", { name: "Ticket", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New support ticket" });
  await dialog.waitFor();
  await page.waitForFunction(() =>
    document.querySelector('[role="dialog"]')?.contains(document.activeElement),
  );
  await page.getByRole("heading", { name: "Support", exact: true }).click();
  assert.ok(await dialog.isVisible());
  await dialog.getByRole("textbox", { name: "Title", exact: true }).fill("Screenshot support test");
  const type = dialog.getByRole("combobox", { name: "Type", exact: true });
  const description = dialog.getByRole("textbox", { name: "Description", exact: true });
  await type.selectOption("bug");
  assert.equal(
    await description.getAttribute("placeholder"),
    "Problem:\n1. I do …\n2. I see …\n\nI expected it to …",
  );
  assert.equal(await description.inputValue(), "");
  const priority = dialog.getByRole("combobox", { name: "Priority" });
  assert.deepEqual(await priority.getByRole("option").allTextContents(), [
    "No priority",
    "Urgent",
    "High",
    "Medium",
    "Low",
  ]);
  await priority.selectOption({ label: "High" });
  const markdown =
    '**Visible description**\n\n```html\n<img onerror="alert(1)">\n```\n\n![External](https://support-tracker.invalid/pixel.png)\n\n[Unsafe](javascript:alert(1))\n\n<script>window.supportScriptRan=true</script>';
  await description.fill(markdown);
  await type.selectOption("feature");
  assert.equal(
    await description.getAttribute("placeholder"),
    "I’d like to …\nThis would help me …",
  );
  await type.selectOption("support");
  assert.equal(
    await description.getAttribute("placeholder"),
    "I need help with …\nI’ve already tried …",
  );
  assert.equal(await description.inputValue(), markdown);
  await type.selectOption("bug");
  await dialog.getByLabel("Images", { exact: true }).setInputFiles([
    { name: "screen.png", mimeType: "image/png", buffer: png },
    { name: "follow-up.gif", mimeType: "image/gif", buffer: gif },
  ]);
  assert.equal(await dialog.locator('[data-slot="attachment"]').count(), 2);
  await dialog.getByRole("button", { name: "Remove image: follow-up.gif" }).waitFor();
  assert.equal(await dialog.getByRole("button", { name: "Preview", exact: true }).count(), 0);
  await dialog.getByRole("button", { name: "Create ticket", exact: true }).click();
  await page.getByRole("heading", { name: "Screenshot support test", exact: true }).waitFor();
  await actionToast(page, "Ticket created.");
  const savedPriority = page.getByRole("combobox", { name: "Priority" });
  assert.equal(await savedPriority.inputValue(), "P1");
  await savedPriority.selectOption({ label: "No priority" });
  await actionToast(page, "Priority updated.");
  assert.equal(await savedPriority.inputValue(), "");
  assert.equal(await page.locator('article figure [data-slot="attachment"]').count(), 2);
  assert.equal(await page.locator('article a[href^="javascript:"]').count(), 0);
  assert.equal(await page.locator('article img[src*="support-tracker.invalid"]').count(), 0);
  assert.equal(await page.getByRole("button", { name: "Preview", exact: true }).count(), 0);
  assert.equal(await page.evaluate(() => window.supportScriptRan), undefined);
  assert.deepEqual(remote, []);
  await page.getByLabel("Simulate action failures", { exact: true }).check();
  await page.getByRole("textbox", { name: "Reply", exact: true }).fill("**Keep my draft**");
  await page.getByLabel("Images", { exact: true }).setInputFiles([
    { name: "other.png", mimeType: "image/png", buffer: png },
    { name: "reply.gif", mimeType: "image/gif", buffer: gif },
  ]);
  await page.getByRole("button", { name: "Post reply", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Could not save" }).waitFor();
  assert.equal(
    await page.getByRole("textbox", { name: "Reply", exact: true }).inputValue(),
    "**Keep my draft**",
  );
  assert.equal(await page.getByRole("button", { name: /^Remove image: / }).count(), 2);
  await page.getByLabel("Simulate action failures", { exact: true }).uncheck();
  await page.getByRole("button", { name: "Edit image: reply.gif" }).click();
  await page
    .getByRole("dialog", { name: "Edit image" })
    .getByRole("button", { name: "Save changes" })
    .click();
  await page.getByRole("button", { name: "Edit image: reply.png" }).waitFor();
  await page.getByRole("button", { name: "Post reply", exact: true }).click();
  await actionToast(page, "Reply posted.");
  await page.locator("article").getByRole("img", { name: "reply.png", exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: /^Edit image:/ }).count(), 0);
  assert.equal(await page.locator('article figure [data-slot="attachment"]').count(), 4);
  await page.getByRole("button", { name: "Close ticket", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Close this ticket?", exact: true })
    .getByRole("button", { name: "Close ticket", exact: true })
    .click();
  await page.getByRole("button", { name: "Reopen ticket", exact: true }).waitFor();
  await page.getByRole("textbox", { name: "Reply", exact: true }).fill("Thank you");
  await page.getByRole("textbox", { name: "Reply", exact: true }).press("Control+Enter");
  await page.getByText("Thank you", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Reopen ticket", exact: true }).count(), 1);
  await page.getByRole("button", { name: "Reopen ticket", exact: true }).click();
  await page.getByRole("button", { name: "Close ticket", exact: true }).waitFor();
  if (process.env.TEST_CAPTURE_DIR) {
    await mkdir(process.env.TEST_CAPTURE_DIR, { recursive: true });
    for (const [width, theme] of [
      [1440, "light"],
      [390, "dark"],
    ]) {
      await page.setViewportSize({ width, height: 1000 });
      const toggle = page.getByRole("button", { name: "Dark mode", exact: true });
      if ((await toggle.getAttribute("aria-pressed")) !== String(theme === "dark"))
        await toggle.click();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        animations: "disabled",
        path: `${process.env.TEST_CAPTURE_DIR}/supports-${width}.png`,
        fullPage: true,
      });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    }
  }
  await page.getByRole("article").getByRole("link", { name: "Support", exact: true }).click();
  await page.getByRole("link", { name: "Bug: Screenshot support test", exact: true }).waitFor();
  assert.deepEqual(errors, []);
});

await test("new ticket captures the scrolled page behind the panel and shares the file limit", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1200, height: 720 },
    reducedMotion: "reduce",
  });
  await page.goto(`${base}/en/intranet/supports`);
  await page.getByRole("button", { name: "Ticket", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "New support ticket" });
  const title = panel.getByRole("textbox", { name: "Title", exact: true });
  await title.fill("Keep this draft");
  const box = await panel.boundingBox();
  assert.ok(box.x > 0 && box.x + box.width === 1200 && box.y === 0 && box.height === 720);
  // A marker behind the panel distinguishes the scrolled page from the draft.
  await page.evaluate(() => {
    const marker = document.createElement("div");
    marker.style.cssText =
      "position:absolute;top:400px;right:40px;width:40px;height:40px;background:#ff00ff;z-index:30";
    document.body.append(marker);
    document.body.style.minHeight = "1800px";
    window.scrollTo({ top: 200, behavior: "instant" });
  });
  const camera = panel.getByRole("button", { name: "Take a screenshot of this page" });
  const images = panel.getByLabel("Images", { exact: true });
  const inputBox = await images.boundingBox();
  assert.ok((await camera.boundingBox()).x >= inputBox.x + inputBox.width);
  await camera.click();
  const editor = page.getByRole("dialog", { name: "Edit screenshot" });
  await editor.getByRole("button", { name: "Attach full image" }).click();
  const preview = panel.getByRole("img", { name: "screenshot.png" });
  const capture = await preview.evaluate(async (image) => {
    await image.decode();
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.drawImage(image, 1140, 220, 1, 1, 0, 0, 1, 1);
    return [image.naturalWidth, image.naturalHeight, ...ctx.getImageData(0, 0, 1, 1).data];
  });
  assert.deepEqual(capture, [1200, 720, 255, 0, 255, 255]);
  assert.equal(await title.inputValue(), "Keep this draft");
  await images.setInputFiles(
    Array.from({ length: 4 }, (_, i) => ({
      name: `image-${i}.png`,
      mimeType: "image/png",
      buffer: png,
    })),
  );
  assert.ok(await camera.isDisabled());
  await panel.getByRole("button", { name: "Remove image: screenshot.png" }).click();
  await preview.waitFor({ state: "detached" });
  assert.ok(await camera.isEnabled());
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
});

async function dragOnImage(page, editor, x1, y1, x2, y2) {
  const box = await editor.locator("canvas").boundingBox();
  await page.mouse.move(box.x + box.width * x1, box.y + box.height * y1);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * x2, box.y + box.height * y2, { steps: 8 });
  await page.mouse.up();
}

await test("Edit replaces only the chosen draft image and keeps the original on cancel", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1200, height: 720 },
    reducedMotion: "reduce",
  });
  await page.goto(`${base}/en/intranet/supports`);
  const upload = {
    name: "details.jpg",
    mimeType: "image/jpeg",
    buffer: await page.screenshot({ type: "jpeg" }),
  };
  await page.getByRole("button", { name: "Ticket", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "New support ticket" });
  const editor = page.getByRole("dialog", { name: "Edit image", exact: true });
  const edit = panel.getByRole("button", { name: "Edit image: details.jpg" });
  const first = { name: "first.png", mimeType: "image/png", buffer: png };
  await panel
    .getByLabel("Images", { exact: true })
    .setInputFiles([first, upload, ...[1, 2, 3].map((i) => ({ ...first, name: `next-${i}.png` }))]);
  const original = await panel.getByRole("img", { name: upload.name }).getAttribute("src");
  const toolbar = panel
    .locator('[data-slot="attachment-actions"]')
    .filter({ has: page.getByRole("button", { name: "Edit image: details.jpg" }) });
  assert.deepEqual(
    await toolbar
      .getByRole("button")
      .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label"))),
    ["Edit image: details.jpg", "Remove image: details.jpg"],
  );
  await edit.click();
  await editor.getByRole("button", { name: "Crop", exact: true }).click();
  await editor.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.equal(await panel.getByRole("img", { name: upload.name }).getAttribute("src"), original);
  await edit.click();
  await editor.getByRole("button", { name: "Crop", exact: true }).click();
  await editor.getByRole("button", { name: "Red pen" }).click();
  await dragOnImage(page, editor, 0.2, 0.5, 0.8, 0.5);
  await editor.getByRole("button", { name: "Save changes" }).click();
  const edited = panel.getByRole("img", { name: "details.png" });
  const result = await edited.evaluate(async (image) => {
    await image.decode();
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.drawImage(image, 480, 288, 1, 1, 0, 0, 1, 1);
    return [image.naturalWidth, image.naturalHeight, ...ctx.getImageData(0, 0, 1, 1).data];
  });
  assert.deepEqual(result, [960, 576, 255, 0, 0, 255]);
  assert.deepEqual(
    await panel.getByRole("img").evaluateAll((images) => images.map((image) => image.alt)),
    ["first.png", "details.png", "next-1.png", "next-2.png", "next-3.png"],
  );
  await panel.getByRole("button", { name: "Remove image: details.png" }).click();
  await edited.waitFor({ state: "detached" });
});

await test("a screenshot can be discarded or cropped and marked before submission", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1200, height: 720 },
    reducedMotion: "reduce",
  });
  await page.goto(`${base}/en/intranet/supports`);
  await page.getByRole("button", { name: "Ticket", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "New support ticket" });
  const title = panel.getByRole("textbox", { name: "Title", exact: true });
  await title.fill("Marked issue");
  const camera = panel.getByRole("button", { name: "Take a screenshot of this page" });
  const editor = page.getByRole("dialog", { name: "Edit screenshot" });
  await camera.click();
  await editor.waitFor();
  await page.keyboard.press("Escape");
  await editor.waitFor({ state: "hidden" });
  assert.equal(await title.inputValue(), "Marked issue");
  assert.equal(await panel.locator('[data-slot="attachment"]').count(), 0);

  await camera.click();
  await dragOnImage(page, editor, 0.2, 0.2, 0.7, 0.7);
  await editor.getByRole("button", { name: "Red pen" }).click();
  await dragOnImage(page, editor, 0.1, 0.25, 0.9, 0.25);
  await dragOnImage(page, editor, 0.1, 0.75, 0.9, 0.75);
  await editor.getByRole("button", { name: "Undo last line" }).click();
  await editor.getByRole("button", { name: "Crop", exact: true }).click();
  await editor.getByRole("button", { name: "Attach selection" }).click();
  await panel.getByRole("img", { name: "screenshot.png" }).waitFor();
  await panel.getByRole("combobox", { name: "Type", exact: true }).selectOption("bug");
  await panel.getByRole("textbox", { name: "Description", exact: true }).fill("See the red line");
  await panel.getByRole("button", { name: "Create ticket" }).click();
  const saved = page.locator("article").getByRole("img", { name: "screenshot.png" });
  const result = await saved.evaluate(async (image) => {
    await image.decode();
    const ctx = document.createElement("canvas").getContext("2d");
    function redAt(fraction) {
      ctx.drawImage(
        image,
        image.naturalWidth / 2,
        image.naturalHeight * fraction - 3,
        1,
        6,
        0,
        0,
        1,
        6,
      );
      const pixels = ctx.getImageData(0, 0, 1, 6).data;
      return pixels.some(
        (r, i) => i % 4 === 0 && r > 240 && pixels[i + 1] < 20 && pixels[i + 2] < 20,
      );
    }
    return {
      width: image.naturalWidth,
      height: image.naturalHeight,
      marked: redAt(0.25),
      undone: redAt(0.75),
    };
  });
  assert.ok(Math.abs(result.width - 600) <= 2 && Math.abs(result.height - 360) <= 2);
  assert.equal(result.marked, true);
  assert.equal(result.undone, false);
});

await test("the Support table header keeps its actions usable when mobile search collapses", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 390, height: 820 },
    reducedMotion: "reduce",
  });
  await page.goto(`${base}/en/intranet/supports`);
  const panel = page.locator(".bg-card").filter({ has: page.getByRole("table") });
  const header = panel.locator("header");
  const title = header.getByRole("heading", { name: "Support", exact: true });
  await title.waitFor();
  assert.equal(await title.locator("svg").count(), 0);
  await header.getByRole("button", { name: "Refresh tickets", exact: true }).waitFor();
  await header.getByRole("button", { name: "Search tickets", exact: true }).click();
  await header.getByRole("searchbox").waitFor();
  await header.getByRole("button", { name: "Ticket", exact: true }).click();
  const creation = page.getByRole("dialog", { name: "New support ticket" });
  assert.equal((await creation.boundingBox()).width, 390);
  await creation.getByRole("button", { name: "Take a screenshot of this page" }).click();
  const editor = page.getByRole("dialog", { name: "Edit screenshot" });
  await editor.getByRole("button", { name: "Crop", exact: true }).click();
  const handle = editor.getByLabel(/south east drag handle/);
  const start = await handle.boundingBox();
  await handle.press("Shift+ArrowLeft");
  assert.ok((await handle.boundingBox()).x < start.x);
  await editor.getByRole("button", { name: "Attach selection" }).click();
  await creation.getByRole("img", { name: "screenshot.png" }).waitFor();
  assert.ok(await creation.evaluate((element) => element.scrollWidth <= element.clientWidth));
});

await test("support sorting restores the selected field, direction and rows across pages, history and discussions", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const queue = `${base}/en/intranet/supports`;
  const heading = (field) => page.getByRole("columnheader", { name: field, exact: true });
  const button = (field) => heading(field).getByRole("button");
  const opacity = (field) =>
    heading(field)
      .locator("svg")
      .evaluate((arrow) => getComputedStyle(arrow).opacity);
  const firstTicket = page.locator("tbody tr:first-child td:first-child a");
  const view = async (field, direction, title) => {
    await page
      .locator(`th[aria-sort="${direction}"]`)
      .getByRole("button", { name: field, exact: true })
      .waitFor();
    await firstTicket.filter({ hasText: title }).waitFor();
    assert.equal(await page.locator("th[aria-sort]").count(), 1);
    assert.equal(await opacity(field), "1");
  };
  await page.goto(`${queue}?search=website&page=2&keep=notes#queue`);
  await view("Updated", "descending", "Website review 22");
  assert.deepEqual(await page.locator("thead button").allInnerTexts(), [
    "Title",
    "Status",
    "Created by",
    "Updated",
  ]);
  assert.equal(await opacity("Title"), "0");
  const titleBounds = await button("Title").boundingBox();
  await button("Title").hover();
  assert.equal(await opacity("Title"), "1");
  assert.deepEqual(await button("Title").boundingBox(), titleBounds);
  await page.mouse.move(0, 0);
  await button("Title").focus();
  await page.keyboard.press("Tab");
  assert.equal(await opacity("Status"), "1");
  assert.equal(await opacity("Title"), "0");
  await page.keyboard.press("Enter");
  await view("Status", "ascending", "Change the contact page layout");
  assert.equal(await opacity("Updated"), "0");
  const sortedUrl = new URL(page.url());
  assert.equal(sortedUrl.searchParams.get("sort"), "status");
  assert.equal(sortedUrl.searchParams.get("direction"), "asc");
  assert.equal(sortedUrl.searchParams.get("search"), "website");
  assert.equal(sortedUrl.searchParams.get("keep"), "notes");
  assert.equal(sortedUrl.hash, "#queue");
  assert(!sortedUrl.searchParams.has("page"));

  await button("Status").click();
  await view("Status", "descending", "Add opening hours to the contact page");
  await page.reload();
  await view("Status", "descending", "Add opening hours to the contact page");
  await page.goBack();
  await view("Status", "ascending", "Change the contact page layout");
  await page.goForward();
  await view("Status", "descending", "Add opening hours to the contact page");
  await firstTicket.click();
  await page.getByRole("article").getByRole("link", { name: "Support", exact: true }).click();
  await view("Status", "descending", "Add opening hours to the contact page");
  assert.equal(new URL(page.url()).searchParams.get("keep"), "notes");
  assert.equal(new URL(page.url()).hash, "#queue");
  await button("Status").click();
  await view("Status", "ascending", "Change the contact page layout");
  await button("Updated").click();
  await view("Updated", "descending", "Add opening hours to the contact page");
  await button("Updated").click();
  await view("Updated", "ascending", "Website review 23");
  await button("Updated").click();
  await view("Updated", "descending", "Add opening hours to the contact page");
  assert.equal(new URL(page.url()).searchParams.get("sort"), "updatedAt");
  assert.equal(new URL(page.url()).searchParams.get("direction"), "desc");
  await button("Created by").click();
  await view("Created by", "ascending", "Update the team photo");
  await page.setViewportSize({ width: 390, height: 840 });
  await button("Title").click();
  await view("Title", "ascending", "Change the contact page layout");
  await button("Title").click();
  await view("Title", "descending", "Website review 9");
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await button("Title").click();
  await view("Title", "ascending", "Change the contact page layout");
  await page.goto(queue);
  await view("Title", "ascending", "Change the contact page layout");
  await page.goto(`${queue}?sort=type&direction=desc`);
  await view("Title", "descending", "Website review 9");
  await page.goto(`${queue}?sort=status&direction=invalid`);
  await view("Title", "ascending", "Change the contact page layout");
  await page.goto(`${queue}?sort=updatedAt&direction=desc`);
  await view("Updated", "descending", "Contact form confirmation is missing");
});

await test("support status filter reveals the colored label and restores the filtered queue from the URL", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const queue = `${base}/en/intranet/supports`;
  const filter = page.getByRole("button", { name: /^Filter by status/ });
  const option = (name) => page.getByRole("menuitemradio", { name, exact: true });
  const color = (element) => element.evaluate((node) => getComputedStyle(node).color);
  const labels = filter.locator("span[aria-hidden]");
  const visibleLabels = () =>
    labels.evaluateAll(async (elements) => {
      await Promise.all(
        elements.flatMap((element) =>
          element.getAnimations().map((animation) => animation.finished),
        ),
      );
      return elements
        .filter((element) => element.getBoundingClientRect().width > 0)
        .map((element) => element.textContent);
    });
  const expectStatus = async (name, total) => {
    await page.getByRole("button", { name: `Filter by status: ${name}`, exact: true }).waitFor();
    await page.getByText(`${total} tickets`, { exact: true }).waitFor();
    const badges = page.locator("tbody tr td:nth-child(2) span");
    const expected = Array(Math.min(total, 20)).fill(name);
    if (name === "Open") {
      expected[0] = "Pending";
      expected[expected.length - 1] = "Pending";
    }
    assert.deepEqual(await page.locator("tbody tr td:nth-child(2)").allTextContents(), expected);
    assert.deepEqual(await visibleLabels(), [name]);
    assert.equal(await color(labels.filter({ hasText: name })), await color(badges.first()));
    assert.equal(await color(filter.locator("svg")), await color(badges.first()));
    const url = new URL(page.url());
    assert.equal(url.searchParams.get("status"), name.toLowerCase());
    assert.equal(url.searchParams.get("search"), "website");
    assert.equal(url.searchParams.get("sort"), "updatedAt");
    assert.equal(url.searchParams.get("keep"), "notes");
    assert(!url.searchParams.has("page"));
    assert.equal(url.hash, "#queue");
  };
  await page.goto(
    `${queue}?search=website&sort=updatedAt&direction=desc&page=2&status=unknown&keep=notes#queue`,
  );
  await page.getByRole("button", { name: "Filter by status", exact: true }).waitFor();
  assert.deepEqual(await visibleLabels(), []);
  assert.equal((await filter.boundingBox()).width, 32);
  await filter.press("Enter");
  assert.equal(await option("All statuses").getAttribute("aria-checked"), "true");
  await option("Closed").press("Enter");
  await expectStatus("Closed", 1);
  assert.equal(
    await labels.first().evaluate((element) => getComputedStyle(element).transitionDuration),
    "0.15s",
  );
  await page.reload();
  await expectStatus("Closed", 1);
  await page.setViewportSize({ width: 390, height: 840 });
  await page.getByRole("button", { name: "Dark mode", exact: true }).click();
  await filter.click();
  assert.equal(await option("Closed").getAttribute("aria-checked"), "true");
  await option("Canceled").click();
  await expectStatus("Canceled", 1);
  await page.goBack();
  await expectStatus("Closed", 1);
  await page.goForward();
  await expectStatus("Canceled", 1);
  await filter.click();
  await option("Open").click();
  await expectStatus("Open", 20);
  await filter.click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await option("All statuses").click();
  await page.getByRole("button", { name: "Filter by status", exact: true }).waitFor();
  assert.equal(
    await labels.first().evaluate((element) => getComputedStyle(element).transitionDuration),
    "0s",
  );
  assert.deepEqual(await visibleLabels(), []);
  assert.equal((await filter.boundingBox()).width, 40);
  await page.getByText("22 tickets", { exact: true }).waitFor();
  assert(!new URL(page.url()).searchParams.has("status"));
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
});

await test("manual Support refresh retries Pending tickets across pages and recovers after failure", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`${base}/en/intranet/supports`);
  const pending = page.getByRole("button", { name: /^Pending.*Retry delivery/ });
  await pending.waitFor();
  const failures = page.getByLabel("Simulate action failures", { exact: true });
  await failures.check();
  await page.getByRole("button", { name: "Refresh tickets", exact: true }).click();
  const retry = page.getByRole("button", { name: "Error – Try again" });
  await retry.waitFor();
  assert(await pending.isVisible());
  await failures.uncheck();
  await page.getByLabel("Delay actions", { exact: true }).check();
  await retry.click();
  assert(await pending.isDisabled());
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await page
    .getByRole("row")
    .filter({ hasText: "Website review 23" })
    .getByText("Open", { exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Previous page", exact: true }).click();
  await page
    .getByRole("row")
    .filter({ hasText: "Add opening hours" })
    .getByText("Open", { exact: true })
    .waitFor();
  assert.equal(await pending.count(), 0);
});

await test("Pending delivery can be retried from the Support queue or discussion", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const queue = `${base}/en/intranet/supports`;
  const row = page.getByRole("row").filter({ hasText: "Add opening hours to the contact page" });
  const pending = page.getByRole("button", { name: /^Pending.*Retry delivery/ });
  await page.goto(queue);
  await row.locator("button svg.lucide-unplug").waitFor();
  await row.getByRole("link", { name: /^Feat:/ }).click();
  await page
    .getByRole("article")
    .getByRole("button", { name: /^Pending/ })
    .click();
  await page.getByRole("article").getByText("Open", { exact: true }).waitFor();
  await page.getByRole("article").getByRole("link", { name: "Support", exact: true }).click();
  await row.getByText("Open", { exact: true }).waitFor();
  await page.reload();
  await pending.press("Enter");
  await row.getByText("Open", { exact: true }).waitFor();
});

await test("support navigation, URL history, validation and pending dialog guards", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(`${base}/en/intranet`);
  const footer = page.getByRole("navigation", { name: "Agents and Support" });
  await footer.getByRole("button", { name: "New support ticket" }).click();
  const panel = page.getByRole("dialog", { name: "New support ticket" });
  await panel.getByRole("button", { name: "Take a screenshot of this page" }).click();
  const editor = page.getByRole("dialog", { name: "Edit screenshot" });
  await editor.locator("canvas").waitFor();
  assert.equal(page.url(), `${base}/en/intranet`);
  await editor.getByRole("button", { name: "Cancel" }).click();
  await panel.getByRole("button", { name: "Cancel" }).click();
  await page
    .getByRole("navigation", { name: "Agents and Support" })
    .getByRole("link", { name: "Support", exact: true })
    .click();
  const table = page.getByRole("table");
  await table.waitFor();
  assert.equal(await table.getByRole("columnheader", { name: "Type", exact: true }).count(), 0);
  await table
    .getByRole("link", { name: "Feat: Add opening hours to the contact page", exact: true })
    .waitFor();
  await table.getByRole("link", { name: "Sup: Update the team photo", exact: true }).waitFor();
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await page.waitForURL((url) => Number(JSON.parse(url.searchParams.get("page") ?? "1")) === 2);
  await page.reload();
  assert.equal(await page.getByRole("table").locator("tbody tr").count(), 3);
  await page.getByRole("button", { name: "Previous page", exact: true }).click();
  await page.goBack();
  await page.waitForURL((url) => Number(JSON.parse(url.searchParams.get("page") ?? "1")) === 2);
  await page.getByRole("button", { name: "Search tickets", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search tickets", exact: true }).fill("Contact form");
  await page
    .getByRole("link", { name: "Bug: Contact form confirmation is missing", exact: true })
    .waitFor();
  assert(!new URL(page.url()).searchParams.has("page"));
  await page.reload();
  assert.equal(
    await page.getByRole("searchbox", { name: "Search tickets", exact: true }).inputValue(),
    "Contact form",
  );
  await page.getByLabel("Simulate action failures", { exact: true }).check();
  await page.getByRole("button", { name: "Ticket", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New support ticket" });
  await dialog.getByRole("textbox", { name: "Title", exact: true }).fill("Retained creation");
  await dialog
    .getByRole("textbox", { name: "Description", exact: true })
    .fill("Steps to reproduce");
  await dialog.getByRole("button", { name: "Create ticket", exact: true }).click();
  assert.equal(await dialog.count(), 1);
  await dialog.getByRole("combobox", { name: "Type", exact: true }).selectOption("support");
  await dialog.getByLabel("Images", { exact: true }).setInputFiles({
    name: "unsafe.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<svg/>"),
  });
  await dialog.getByRole("alert").waitFor();
  await dialog.getByRole("button", { name: "Create ticket", exact: true }).click();
  await dialog.getByRole("alert").filter({ hasText: "Could not save" }).waitFor();
  assert.equal(
    await dialog.getByRole("textbox", { name: "Title", exact: true }).inputValue(),
    "Retained creation",
  );
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  assert(
    await page
      .getByRole("button", { name: "Ticket", exact: true })
      .evaluate((element) => element === document.activeElement),
  );
  await page.getByLabel("Simulate action failures", { exact: true }).uncheck();
  await page.getByLabel("Delay actions", { exact: true }).check();
  await page.getByRole("button", { name: "Ticket", exact: true }).click();
  await dialog.getByRole("textbox", { name: "Title", exact: true }).fill("Delayed creation");
  await dialog.getByRole("textbox", { name: "Description", exact: true }).fill("Details");
  await dialog.getByRole("combobox", { name: "Type", exact: true }).selectOption("feature");
  await dialog.getByRole("button", { name: "Create ticket", exact: true }).click();
  await dialog.getByRole("button", { name: "Saving…", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await dialog.count(), 1);
  await page.getByRole("heading", { name: "Delayed creation", exact: true }).waitFor();
});

await test("support row actions view requests and cancel with rollback and retry", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${base}/en/intranet/supports`);
  await page.addStyleTag({ content: "* { transition: none !important; }" });
  const title = "Contact form confirmation is missing";
  const row = page.getByRole("row").filter({ hasText: title });
  const cancel = row.getByRole("button", { name: `Cancel request: ${title}`, exact: true });
  const view = row.getByRole("link", { name: `View request: ${title}`, exact: true });
  const closed = page.getByRole("row").filter({ hasText: "Update the team photo" });
  const canceled = page.getByRole("row").filter({ hasText: "Change the contact page layout" });
  await cancel.waitFor();
  await canceled.getByText("Canceled", { exact: true }).waitFor();
  assert.equal(await canceled.getByRole("button", { name: /^Cancel request:/ }).isDisabled(), true);
  assert.equal(await closed.getByRole("button", { name: /^Cancel request:/ }).isDisabled(), true);
  await view.focus();
  await page.getByRole("tooltip", { name: "View request", exact: true }).waitFor();
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: title, exact: true }).waitFor();
  await page.getByText("I can reproduce this on mobile too.", { exact: true }).waitFor();
  await page.getByRole("article").getByRole("link", { name: "Support", exact: true }).click();
  await cancel.waitFor();

  await page.getByLabel("Delay actions", { exact: true }).check();
  await page.getByLabel("Simulate action failures", { exact: true }).check();
  await cancel.click();
  await row.getByText("Canceled", { exact: true }).waitFor();
  assert.equal(await cancel.isDisabled(), true);
  assert.equal(
    await page
      .getByRole("button", { name: /^Cancel request:/ })
      .filter({ visible: true })
      .count(),
    20,
  );
  assert.equal(
    await page
      .getByRole("button", { name: /^Cancel request:/ })
      .evaluateAll((buttons) => buttons.every((button) => button.disabled)),
    true,
  );
  await page.getByRole("alert").filter({ hasText: "Could not cancel this request" }).waitFor();
  assert.equal(await row.getByText("Open", { exact: true }).count(), 1);
  assert.equal(await cancel.isEnabled(), true);

  await page.getByLabel("Simulate action failures", { exact: true }).uncheck();
  await cancel.click();
  await actionToast(page, "Ticket status updated.");
  assert.equal(await row.getByText("Canceled", { exact: true }).count(), 1);
  assert.equal(await cancel.isDisabled(), true);
  assert.equal(await page.getByRole("alert").count(), 0);
  await view.click();
  await page.getByRole("heading", { name: title, exact: true }).waitFor();
  assert.equal(await page.getByText("canceled this request", { exact: true }).count(), 1);
  await page.getByRole("button", { name: "Reopen ticket", exact: true }).click();
  await actionToast(page, "Ticket status updated.");
  await page.getByRole("article").getByRole("link", { name: "Support", exact: true }).click();
  await row.getByText("Open", { exact: true }).waitFor();

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const theme of ["light", "dark"]) {
      const toggle = page.getByRole("button", { name: "Dark mode", exact: true });
      if ((await toggle.getAttribute("aria-pressed")) !== String(theme === "dark"))
        await toggle.click();
      const colors = await canceled.getByText("Canceled", { exact: true }).evaluate((badge) => {
        const context = document.createElement("canvas").getContext("2d");
        const style = getComputedStyle(badge);
        return [style.color, style.backgroundColor].map((color) => {
          context.clearRect(0, 0, 1, 1);
          context.fillStyle = color;
          context.fillRect(0, 0, 1, 1);
          return Array.from(context.getImageData(0, 0, 1, 1).data);
        });
      });
      for (const [red, green, blue, alpha] of colors) {
        assert.equal(red, green, "Canceled uses neutral gray colors");
        assert.equal(green, blue);
        assert(alpha > 0);
      }
      const actions = row.locator("td").last();
      const before = await actions.boundingBox();
      const closedActions = await closed.locator("td").last().boundingBox();
      assert(Math.abs(before.x - closedActions.x) < 1);
      await page.getByRole("table").evaluate((table) => {
        table.parentElement.scrollLeft = table.scrollWidth;
      });
      const after = await actions.boundingBox();
      assert(Math.abs(before.x - after.x) < 1, "Actions stay visible while the table scrolls");
      assert(after.x >= 0 && after.x + after.width <= width);
      const disabledColor = await closed
        .getByRole("button", { name: /^Cancel request:/ })
        .evaluate((button) => getComputedStyle(button).color);
      const paginationColor = await page
        .getByRole("button", { name: "Previous page", exact: true })
        .evaluate((button) => getComputedStyle(button).color);
      assert.equal(disabledColor, paginationColor);
      if (process.env.TEST_CAPTURE_DIR) {
        await mkdir(process.env.TEST_CAPTURE_DIR, { recursive: true });
        await page.screenshot({
          animations: "disabled",
          path: `${process.env.TEST_CAPTURE_DIR}/support-actions-${width}-${theme}.png`,
          fullPage: true,
        });
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      await page.getByRole("table").evaluate((table) => {
        table.parentElement.scrollLeft = 0;
      });
    }
  }
  assert.deepEqual(errors, []);
});

await test("ticket actions stay visible on overflow and closing requires recoverable confirmation", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 720 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${base}/en/intranet/supports`);
  await page
    .getByRole("link", { name: "Bug: Contact form confirmation is missing", exact: true })
    .click();
  const article = page.locator("article");
  const close = article.getByRole("button", { name: "Close ticket", exact: true });
  const post = article.getByRole("button", { name: "Post reply", exact: true });
  const reply = page.getByRole("textbox", { name: "Reply", exact: true, includeHidden: true });
  const confirmation = page.getByRole("dialog", { name: "Close this ticket?", exact: true });
  await reply.fill("Keep this reply while closing");

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 720 });
    for (const theme of ["light", "dark"]) {
      const toggle = page.getByRole("button", { name: "Dark mode", exact: true });
      if ((await toggle.getAttribute("aria-pressed")) !== String(theme === "dark"))
        await toggle.click();
      for (const fraction of [0, 0.5, 1]) {
        await page.evaluate((fraction) => {
          window.scrollTo(0, fraction * (document.documentElement.scrollHeight - innerHeight));
        }, fraction);
        const closeBox = await close.boundingBox();
        const postBox = await post.boundingBox();
        assert(closeBox.y >= 0 && closeBox.y + closeBox.height <= 720);
        assert(postBox.y >= 0 && postBox.y + postBox.height <= 720);
        assert(Math.abs(closeBox.y - postBox.y) < 1, "Both actions share the bottom bar");
        assert(closeBox.x >= 0 && postBox.x + postBox.width <= width);
      }
      await close.click();
      await confirmation.waitFor();
      await page.waitForFunction(() => document.activeElement?.textContent?.trim() === "Cancel");
      assert.equal(await article.getByText("Open", { exact: true }).count(), 1);
      assert.equal(await article.getByText("closed this ticket", { exact: true }).count(), 0);
      const confirm = confirmation.getByRole("button", { name: "Close ticket", exact: true });
      assert(
        await confirm.evaluate((button) => {
          const context = document.createElement("canvas").getContext("2d");
          context.fillStyle = getComputedStyle(button).color;
          context.fillRect(0, 0, 1, 1);
          const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
          return red > green && red > blue;
        }),
        "Confirmation uses danger color in both themes",
      );
      if (process.env.TEST_CAPTURE_DIR) {
        await mkdir(process.env.TEST_CAPTURE_DIR, { recursive: true });
        await page.screenshot({
          path: `${process.env.TEST_CAPTURE_DIR}/support-close-${width}-${theme}.png`,
        });
      }
      await page.keyboard.press("Escape");
      await confirmation.waitFor({ state: "hidden" });
      await page.waitForFunction(
        () => document.activeElement?.textContent?.trim() === "Close ticket",
      );
      assert.equal(await reply.inputValue(), "Keep this reply while closing");
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.env.TEST_CAPTURE_DIR) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: `${process.env.TEST_CAPTURE_DIR}/support-sticky-${width}-${theme}.png`,
        });
      }
    }
  }

  await close.click();
  await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
  await confirmation.waitFor({ state: "hidden" });
  await close.click();
  await confirmation.getByRole("button", { name: "Close", exact: true }).click();
  await confirmation.waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 1440, height: 720 });
  await page.getByLabel("Delay actions", { exact: true }).check();
  await page.getByLabel("Simulate action failures", { exact: true }).check();
  await close.click();
  await confirmation.getByRole("button", { name: "Close ticket", exact: true }).click();
  await confirmation.getByRole("button", { name: "Saving…", exact: true }).waitFor();
  assert(await confirmation.getByRole("button", { name: "Saving…", exact: true }).isDisabled());
  assert(await confirmation.getByRole("button", { name: "Cancel", exact: true }).isDisabled());
  assert(await confirmation.getByRole("button", { name: "Close", exact: true }).isDisabled());
  await page.keyboard.press("Escape");
  assert.equal(await confirmation.count(), 1);
  await confirmation.getByRole("alert").waitFor();
  assert.equal(await article.getByText("Open", { exact: true }).count(), 1);
  assert.equal(await reply.inputValue(), "Keep this reply while closing");
  await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByLabel("Simulate action failures", { exact: true }).uncheck();
  await close.click();
  await confirmation.getByRole("button", { name: "Close ticket", exact: true }).click();
  await confirmation.waitFor({ state: "hidden" });
  await actionToast(page, "Ticket status updated.");
  assert.equal(await article.getByText("closed this ticket", { exact: true }).count(), 1);
  assert.equal(await reply.inputValue(), "Keep this reply while closing");
  await post.click();
  await actionToast(page, "Reply posted.");
  assert.equal(await article.getByText("Closed", { exact: true }).count(), 1);
  assert.equal(await reply.inputValue(), "");
  assert.deepEqual(errors, []);
});
