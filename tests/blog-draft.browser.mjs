import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { chromium } from "playwright";
import { createServer } from "vite";

import { actionToast } from "./action-toast-helpers.mjs";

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
async function fixture(t, legacy = false, missingImages = false) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(10000);
  t.after(() => page.close());
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(
    `${base}tests/fixtures/blog-draft.html${legacy ? "?legacy" : missingImages ? "?missing-images" : ""}`,
  );
  await page.waitForFunction(() => !!window.draftTest);
  return page;
}
const calls = (page, kind, count) =>
  page.waitForFunction(([k, n]) => window.draftTest.calls[k].length === n, [kind, count]);
const resolve = (page, kind, index) =>
  page.evaluate(([k, i]) => window.draftTest.calls[k][i].resolve(), [kind, index]);
const reject = (page, kind, index, code) =>
  page.evaluate(([k, i, c]) => window.draftTest.calls[k][i].reject(c), [kind, index, code]);
const inputs = (page) => page.evaluate(() => window.draftTest.calls.save.map((call) => call.input));
const title = (page) => page.getByRole("textbox", { name: "Title", exact: true });
const panel = (page) => page.getByRole("complementary", { name: "History · EN", exact: true });
const leave = (page) => page.getByRole("dialog", { name: "Keep your changes?", exact: true });
const save = (page) => page.getByRole("button", { name: "Save", exact: true });
async function history(page) {
  await page.getByRole("button", { name: "History", exact: true }).click();
  await calls(page, "list", 1);
  await resolve(page, "list", 0);
  await panel(page).locator('ol[aria-busy="false"]').waitFor();
}
async function inspect(page, number) {
  await panel(page)
    .getByRole("button", {
      name: typeof number === "number" ? new RegExp(`^v${number}\\b`) : /^Draft\b/,
    })
    .click();
}

void test("cancel restores the latest saved draft and settings in place", async (t) => {
  const page = await fixture(t);
  const cancel = page.getByRole("button", { name: "Cancel", exact: true });
  const author = page.getByRole("combobox", { name: "Author", exact: true });
  const draftMode = page.getByRole("checkbox", { name: "As draft", exact: true });
  const savedAuthor = await author.inputValue();
  assert.equal(await cancel.count(), 0);

  await draftMode.check();
  await page.evaluate(() => window.draftTest.hold("save", true));
  await title(page).fill("Latest saved draft");
  await save(page).click();
  await calls(page, "save", 1);
  assert.equal(await cancel.isDisabled(), true);
  await resolve(page, "save", 0);
  await cancel.waitFor({ state: "hidden" });

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await title(page).fill("Unsaved title");
    await author.selectOption("alex");
    const deleteButton = page.getByRole("button", { name: "Delete post", exact: true });
    const [deleteBox, cancelBox] = await Promise.all([
      deleteButton.boundingBox(),
      cancel.boundingBox(),
    ]);
    assert.ok(deleteBox && cancelBox && cancelBox.x >= deleteBox.x + deleteBox.width + 4);
    assert.equal(await cancel.evaluate((button) => button.innerText), "Cancel");
    const url = page.url();
    await cancel.focus();
    await cancel.press("Enter");
    await cancel.waitFor({ state: "hidden" });
    assert.equal(await title(page).inputValue(), "Latest saved draft");
    assert.equal(await author.inputValue(), savedAuthor);
    assert.equal(await page.url(), url);
    await calls(page, "save", 1);
    assert.equal(await page.evaluate(() => window.draftTest.accepted.length), 1);
    assert.equal(await page.evaluate(() => window.draftTest.dirtyChanges.at(-1)), false);
  }
});

void test("late history responses cannot replace the current client or selection", async (t) => {
  const page = await fixture(t);
  await page.getByRole("button", { name: "History", exact: true }).click();
  await calls(page, "list", 1);
  await page.evaluate(() => {
    window.draftTest.correct();
    window.draftTest.replaceClient();
  });
  await calls(page, "list", 2);
  await resolve(page, "list", 1);
  const count = panel(page).getByText("Publications 5 / 5 · Drafts 1 / 1", { exact: true });
  await count.waitFor();
  await resolve(page, "list", 0);
  assert.equal(await count.isVisible(), true);
  await inspect(page, "Draft");
  await calls(page, "body", 1);
  await inspect(page, 22);
  await calls(page, "body", 2);
  await resolve(page, "body", 1);
  await page.getByRole("heading", { name: "v22", exact: true }).waitFor();
  await reject(page, "body", 0, "NOT_FOUND");
  assert.equal(await page.getByRole("heading", { name: "v22", exact: true }).isVisible(), true);
  await inspect(page, 21);
  await calls(page, "body", 3);
  await inspect(page, 20);
  await calls(page, "body", 4);
  await resolve(page, "body", 3);
  await page.getByRole("heading", { name: "v20", exact: true }).waitFor();
  await resolve(page, "body", 2);
  assert.equal(await page.getByRole("heading", { name: "v20", exact: true }).isVisible(), true);
  await inspect(page, 18);
  await calls(page, "body", 5);
  await page.evaluate(() => window.draftTest.unmount());
  await resolve(page, "body", 4);
  assert.equal(await page.getByRole("heading").count(), 0);
});

void test("failed save keeps the navigation dialog and draft; retry continues only after acceptance", async (t) => {
  const page = await fixture(t);
  await history(page);
  await page.evaluate(() => window.draftTest.hold("save", true));
  await title(page).fill("Keep my draft");
  await page.getByRole("tab", { name: "Français", exact: true }).click();
  await leave(page).getByRole("button", { name: "Save draft", exact: true }).click();
  await calls(page, "save", 1);
  await reject(page, "save", 0, "STORAGE");
  await leave(page)
    .getByRole("button", { name: "Save draft", exact: true })
    .waitFor({ state: "visible" });
  assert.equal(await leave(page).isVisible(), true);
  // The modal makes the background inaccessible, but its draft must stay mounted.
  assert.equal(await page.locator('input[id$="-title"]').inputValue(), "Keep my draft");
  assert.equal(await page.locator('[role="tab"][aria-selected="true"]').textContent(), "English");
  await leave(page).getByRole("button", { name: "Save draft", exact: true }).click();
  await calls(page, "save", 2);
  assert.equal((await inputs(page))[0].requestId, (await inputs(page))[1].requestId);
  await resolve(page, "save", 1);
  await page.getByRole("tabpanel", { name: "Français", exact: true }).waitFor();
  assert.equal(await leave(page).count(), 0);
  await page.getByRole("tab", { name: "English", exact: true }).click();
  assert.equal(await title(page).inputValue(), "Keep my draft");
});

void test("explicit refresh rebases a resumed dirty draft without replacing its content, settings or origin", async (t) => {
  const page = await fixture(t);
  await history(page);
  await inspect(page, 22);
  await calls(page, "body", 1);
  await resolve(page, "body", 0);
  await page.getByRole("button", { name: "Resume as draft", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Replace the current draft?", exact: true })
    .getByRole("button", { name: "Replace draft", exact: true })
    .click();
  await title(page).fill("My resumed article");
  await page.getByRole("combobox", { name: "Author", exact: true }).selectOption("alex");
  await page.evaluate(() => {
    window.draftTest.correct();
    window.draftTest.hold("save", true);
  });
  await page.getByRole("checkbox", { name: "As draft", exact: true }).check();
  await save(page).click();
  await calls(page, "save", 1);
  await reject(page, "save", 0, "CONFLICT");
  await page.evaluate(() => window.draftTest.hold("article", true));
  const refresh = page.getByRole("button", { name: "Refresh article", exact: true });
  await refresh.click();
  await calls(page, "article", 1);
  assert.equal(await refresh.isDisabled(), true);
  assert.equal(await refresh.getAttribute("aria-busy"), "true");
  await reject(page, "article", 0, "STORAGE");
  const retry = page.getByRole("button", { name: "Error – Refresh article", exact: true });
  await retry.click();
  await calls(page, "article", 2);
  await resolve(page, "article", 1);
  await refresh.waitFor({ state: "hidden" });
  await save(page).click();
  await page
    .getByRole("dialog", { name: "Replace the current draft?", exact: true })
    .getByRole("button", { name: "Replace draft", exact: true })
    .click();
  await calls(page, "save", 2);
  const [before, after] = await inputs(page);
  assert.equal(after.version, before.version + 1);
  assert.notEqual(after.requestId, before.requestId);
  assert.deepEqual(after.content, before.content);
  assert.deepEqual(after.shared, before.shared);
  assert.equal(after.shared.author.id, "alex");
  assert.deepEqual(after.origin, before.origin);
  assert.ok(after.origin.versionId);
  await resolve(page, "save", 1);
  await actionToast(page, "Draft saved.");
  assert.equal(await title(page).inputValue(), "My resumed article");
  assert.equal(await page.evaluate(() => window.draftTest.dirtyChanges.at(-1)), false);
});

for (const legacy of [false, true]) {
  void test(`Publish saves the revision and can retry without another draft save (${legacy ? "legacy" : "history"} client)`, async (t) => {
    const page = await fixture(t, legacy);
    const asDraft = page.getByRole("checkbox", { name: "As draft", exact: true });
    const publish = page.getByRole("button", { name: "Publish", exact: true });
    assert.equal(await asDraft.isChecked(), false);
    const operation = legacy ? "publish" : "historyPublish";
    await page.evaluate((kind) => window.draftTest.hold(kind, true), operation);
    await title(page).fill("Publish this revision");
    await publish.click();
    await calls(page, "save", 1);
    await calls(page, operation, 1);
    const firstRequest = await page.evaluate(
      (kind) => window.draftTest.calls[kind][0].input,
      operation,
    );
    assert.equal(firstRequest.version, (await inputs(page))[0].version + 1);
    assert.equal(await asDraft.isDisabled(), true);
    await reject(page, operation, 0, "STORAGE");
    await page.getByRole("alert").filter({ hasText: "Storage is unavailable" }).waitFor();
    assert.equal(await title(page).inputValue(), "Publish this revision");
    await publish.click();
    await calls(page, operation, 2);
    assert.equal((await inputs(page)).length, 1);
    if (legacy) {
      const retry = await page.evaluate(() => window.draftTest.calls.publish[1].input);
      assert.equal(retry.requestId, firstRequest.requestId);
    }
    await resolve(page, operation, 1);
    await actionToast(page, "This language is now published.");
    assert.equal(
      await page.evaluate(() => window.draftTest.current().translations.en.published.title),
      "Publish this revision",
    );
  });
}

void test("clients without history retain direct publication and edit sessions reset only at navigation boundaries", async (t) => {
  const page = await fixture(t, true);
  assert.equal(await page.getByRole("button", { name: "History", exact: true }).count(), 0);
  await page.getByRole("button", { name: "Publication status", exact: true }).click();
  await actionToast(page, "This language is no longer public.");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await actionToast(page, "This language is now published.");
  await title(page).fill("Local edit");
  await page.evaluate(() => {
    window.draftTest.correct();
    window.draftTest.rerenderArticle();
  });
  assert.equal(await title(page).inputValue(), "Local edit");
  await page.getByRole("tab", { name: "Français", exact: true }).click();
  await leave(page).getByRole("button", { name: "Close", exact: true }).click();
  assert.equal(await title(page).inputValue(), "Local edit");
  await page.getByRole("tab", { name: "Français", exact: true }).click();
  await leave(page).getByRole("button", { name: "Discard changes", exact: true }).click();
  await page.getByRole("tabpanel", { name: "Français", exact: true }).waitFor();
  await page.getByRole("tab", { name: "English", exact: true }).click();
  assert.notEqual(await title(page).inputValue(), "Local edit");
  await title(page).fill("Another local edit");
  await page.evaluate(() => window.draftTest.switchArticle());
  assert.notEqual(await title(page).inputValue(), "Another local edit");
  assert.equal(await page.evaluate(() => window.draftTest.dirtyChanges.at(-1)), false);
});

void test("category navigation protects drafts and preserves keyboard access", async (t) => {
  const page = await fixture(t, true);
  const link = page.getByRole("link", { name: "Manage categories", exact: true });
  assert.equal(await link.getAttribute("href"), "#categories");
  await link.focus();
  await page.getByRole("tooltip", { name: "Manage categories", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await title(page).fill("Keep this category draft");
  await link.click();
  await leave(page).getByRole("button", { name: "Close", exact: true }).click();
  assert.equal(await title(page).inputValue(), "Keep this category draft");
  assert.equal(new URL(page.url()).hash, "");
  await link.click();
  await leave(page).getByRole("button", { name: "Save draft", exact: true }).click();
  await page.waitForURL("**#categories");
  assert.equal(
    await page.evaluate(() => window.draftTest.current().translations.en.draft.title),
    "Keep this category draft",
  );
});

void test("replacing an editor during save cannot resume its previous navigation", async (t) => {
  const page = await fixture(t, true);
  await page.evaluate(() => window.draftTest.hold("save", true));
  await title(page).fill("Old session");
  await page.getByRole("tab", { name: "Français", exact: true }).click();
  await leave(page).getByRole("button", { name: "Save draft", exact: true }).click();
  await calls(page, "save", 1);
  await page.evaluate(() => window.draftTest.switchArticle());
  await title(page).waitFor();
  const replacement = await title(page).inputValue();
  await resolve(page, "save", 0);
  await page.waitForFunction(
    () => window.draftTest.current().translations.en.draft.title === "Old session",
  );
  assert.equal(await title(page).inputValue(), replacement);
  assert.equal(
    await page.getByRole("tab", { name: "English", exact: true }).getAttribute("aria-selected"),
    "true",
  );
  assert.equal(await leave(page).count(), 0);
});

async function flush(page) {
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
}
async function noCompletion(page) {
  await flush(page);
  assert.deepEqual(await page.evaluate(() => window.draftTest.accepted), []);
  assert.deepEqual(await page.evaluate(() => window.draftTest.deleted), []);
  assert.equal(await page.getByRole("dialog").count(), 0);
}

for (const replacement of ["article", "client", "unmount"]) {
  void test(`late refresh cannot affect ${replacement} replacement`, async (t) => {
    const page = await fixture(t);
    await history(page);
    await page.evaluate(() => {
      window.draftTest.correct();
      window.draftTest.hold("article", true);
    });
    await page.getByRole("button", { name: "Publication status", exact: true }).click();
    await page.getByRole("button", { name: "Refresh article", exact: true }).click();
    await calls(page, "article", 1);
    await page.evaluate((replacement) => {
      if (replacement === "article") window.draftTest.switchArticle();
      else if (replacement === "client") window.draftTest.replaceClient();
      else window.draftTest.unmount();
    }, replacement);
    await flush(page);
    const before = replacement === "unmount" ? undefined : await title(page).inputValue();
    await resolve(page, "article", 0);
    await noCompletion(page);
    if (before !== undefined) assert.equal(await title(page).inputValue(), before);
    else assert.equal(await title(page).count(), 0);
  });
}

void test("client replacement preserves inputs and an old failure cannot unlock or notify a newer save", async (t) => {
  const page = await fixture(t, true);
  await page.evaluate(() => window.draftTest.hold("save", true));
  await page.getByRole("checkbox", { name: "As draft", exact: true }).check();
  await title(page).fill("Keep this unsaved draft");
  await save(page).click();
  await calls(page, "save", 1);
  await page.evaluate(() => window.draftTest.replaceClient());
  await save(page).waitFor();
  assert.equal(await title(page).inputValue(), "Keep this unsaved draft");
  await save(page).click();
  await calls(page, "save", 2);
  await reject(page, "save", 0, "STORAGE_NOT_CONFIGURED");
  await noCompletion(page);
  assert.equal(
    (await page.getByRole("button", { name: "Please wait…", exact: true }).count()) > 0,
    true,
  );
  assert.equal(await page.getByRole("alert").count(), 0);
  await resolve(page, "save", 1);
  await actionToast(page, "Draft saved.");
  assert.equal((await page.evaluate(() => window.draftTest.accepted)).length, 1);
  assert.equal(await title(page).inputValue(), "Keep this unsaved draft");
});

void test("a late library selection cannot replace the cover after the blog client changes", async (t) => {
  const page = await fixture(t, true);
  const field = page.getByRole("group", { name: "Thumbnail", exact: true });
  const original = await field.locator("img").getAttribute("src");
  await page.evaluate(() => window.draftTest.hold("upload", true));
  await field.getByRole("button", { name: "Change — Thumbnail", exact: true }).click();
  const library = page.getByRole("dialog", { name: "Choose from library" });
  await library.getByRole("button", { name: /coffee-mug/ }).click();
  await calls(page, "upload", 1);
  await field.locator('[data-state="uploading"]').waitFor();
  await page.evaluate(() => window.draftTest.replaceClient());
  await resolve(page, "upload", 0);
  await flush(page);
  assert.equal(await field.locator("img").getAttribute("src"), original);
  assert.equal(await field.locator('[data-state="error"],[data-state="uploading"]').count(), 0);
});

for (const articleOnly of [false, true]) {
  void test(`Markdown inserts a ${articleOnly ? "local article" : "Drive"} image at the selection`, async (t) => {
    const page = await fixture(t, true);
    if (articleOnly) await page.goto(page.url() + "&article-library");
    const markdown = page.getByRole("textbox", { name: "Content", exact: true });
    const insert = page.getByRole("button", { name: "Insert image", exact: true });
    const library = page.getByRole("dialog", { name: "Choose from library" });
    const initial = "Before pencil [cup] after";
    await markdown.fill(initial);
    await markdown.evaluate((node) => node.setSelectionRange(7, 19));
    await insert.press("Enter");
    await library.waitFor();
    await library.getByRole("searchbox").and(page.locator(":focus")).waitFor();
    await page.keyboard.press("Escape");
    await library.waitFor({ state: "hidden" });
    await markdown.and(page.locator(":focus")).waitFor();
    assert.equal(await markdown.inputValue(), initial);
    await insert.click();
    if (articleOnly)
      assert.equal(await library.getByRole("button", { name: "Upload new" }).count(), 0);
    await library.getByRole("button", { name: /pencil-cup/ }).click();
    await page.waitForFunction(
      () =>
        document.activeElement?.tagName === "TEXTAREA" &&
        document.activeElement.value.includes("./assets/"),
    );
    const value = await markdown.inputValue();
    assert.match(value, /^Before !\[pencil \\\[cup\\\]\]\(\.\/assets\/[\da-f-]+\) after$/);
    await page
      .getByRole("region", { name: "Preview", exact: true })
      .getByRole("img", { name: "pencil [cup]", exact: true })
      .waitFor();
    await calls(page, "upload", articleOnly ? 0 : 1);
    await page.getByRole("checkbox", { name: "As draft", exact: true }).check();
    await save(page).click();
    await actionToast(page, "Draft saved.");
    assert.equal((await inputs(page))[0].content.markdown, value);
  });
}

void test("an obsolete inline library selection leaves the Markdown draft intact", async (t) => {
  const page = await fixture(t, true);
  const markdown = page.getByRole("textbox", { name: "Content", exact: true });
  await markdown.fill("Keep this text");
  await page.evaluate(() => window.draftTest.hold("upload", true));
  await page.getByRole("button", { name: "Insert image" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /coffee-mug/ })
    .click();
  await calls(page, "upload", 1);
  await page.evaluate(() => window.draftTest.replaceClient());
  await resolve(page, "upload", 0);
  await noCompletion(page);
  assert.equal(await markdown.inputValue(), "Keep this text");
});

for (const operation of ["publish", "unpublish", "upload", "delete"]) {
  void test(`obsolete ${operation} cannot accept results or produce feedback`, async (t) => {
    const page = await fixture(t, true);
    if (operation === "publish") {
      await page.getByRole("button", { name: "Publication status", exact: true }).click();
      await actionToast(page, "This language is no longer public.");
      await page.evaluate(() => {
        window.draftTest.accepted.length = 0;
      });
    }
    await page.evaluate((kind) => window.draftTest.hold(kind, true), operation);
    if (operation === "publish") {
      await page.getByRole("button", { name: "Publish", exact: true }).click();
    } else if (operation === "unpublish") {
      await page.getByRole("button", { name: "Publication status", exact: true }).click();
    } else if (operation === "upload") {
      await page.getByRole("button", { name: "Insert image" }).click();
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser"),
        page.getByRole("dialog").getByRole("button", { name: "Upload new" }).click(),
      ]);
      await chooser.setFiles({
        name: "tiny.png",
        mimeType: "image/png",
        buffer: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
          "base64",
        ),
      });
    } else {
      await page.getByRole("button", { name: "Delete post", exact: true }).click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Delete permanently", exact: true })
        .click();
    }
    await calls(page, operation, 1);
    await page.evaluate(() => window.draftTest.replaceClient());
    await flush(page);
    const before = await title(page).inputValue();
    const markdownBefore = await page
      .getByRole("textbox", { name: "Content", exact: true })
      .inputValue();
    await resolve(page, operation, 0);
    await noCompletion(page);
    assert.equal(await title(page).inputValue(), before);
    assert.equal(await page.getByRole("alert").count(), 0);
    if (operation === "upload")
      assert.equal(
        await page.getByRole("textbox", { name: "Content", exact: true }).inputValue(),
        markdownBefore,
      );
    if (operation === "unpublish")
      assert.equal(
        await page.getByRole("button", { name: "Publication status", exact: true }).isEnabled(),
        true,
      );
  });
}

void test("obsolete history plan cannot start publication or reopen a confirmation", async (t) => {
  const page = await fixture(t);
  await history(page);
  await inspect(page, "Draft");
  await calls(page, "body", 1);
  await resolve(page, "body", 0);
  await page.evaluate(() => window.draftTest.hold("plan", true));
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await calls(page, "plan", 1);
  await page.evaluate(() => window.draftTest.replaceClient());
  await calls(page, "list", 2);
  await resolve(page, "plan", 0);
  await noCompletion(page);
  assert.equal(
    await page.getByRole("dialog", { name: "Review publication", exact: true }).count(),
    0,
  );
  assert.equal(await page.evaluate(() => window.draftTest.calls.historyPublish.length), 0);
});

void test("client replacement discards a prepared publication confirmation", async (t) => {
  const page = await fixture(t, false, true);
  await history(page);
  await inspect(page, "Draft");
  await calls(page, "body", 1);
  await resolve(page, "body", 0);
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByRole("dialog", { name: "Review publication", exact: true }).waitFor();
  await page.evaluate(() => window.draftTest.replaceClient());
  await flush(page);
  assert.equal(
    await page.getByRole("dialog", { name: "Review publication", exact: true }).count(),
    0,
  );
});

for (const operation of ["historyPublish", "historyDelete"]) {
  void test(`late ${operation} cannot replace the new article`, async (t) => {
    const page = await fixture(t, false, true);
    await history(page);
    await page.evaluate((kind) => window.draftTest.hold(kind, true), operation);
    if (operation === "historyPublish") {
      await inspect(page, "Draft");
      await calls(page, "body", 1);
      await resolve(page, "body", 0);
      await page.getByRole("button", { name: "Publish", exact: true }).click();
      await page
        .getByRole("dialog", { name: "Review publication", exact: true })
        .getByLabel("Publish without the missing illustrations", { exact: true })
        .check();
      await page
        .getByRole("dialog", { name: "Review publication", exact: true })
        .getByRole("button", { name: "Publish", exact: true })
        .click();
    } else {
      await panel(page).getByRole("button", { name: "Actions: v18", exact: true }).click();
      await page.getByRole("menuitem", { name: "Delete version", exact: true }).click();
      await page
        .getByRole("dialog", { name: "Delete version v18", exact: true })
        .getByRole("button", { name: "Delete permanently", exact: true })
        .click();
    }
    await calls(page, operation, 1);
    await page.evaluate(() => window.draftTest.switchArticle());
    await flush(page);
    const before = await title(page).inputValue();
    await resolve(page, operation, 0);
    await noCompletion(page);
    assert.equal(await title(page).inputValue(), before);
  });
}

void test("category save preserves inputs after client replacement and suppresses its obsolete callback", async (t) => {
  const page = await fixture(t, true);
  await page.goto(`${base}tests/fixtures/blog-draft.html?category`);
  await page.waitForFunction(() => !!window.draftTest);
  const name = page
    .getByRole("group", { name: "English", exact: true })
    .getByRole("textbox")
    .first();
  await name.fill("Keep my category");
  await page.evaluate(() => window.draftTest.hold("saveCategory", true));
  await page.getByRole("button", { name: "Save category", exact: true }).click();
  await calls(page, "saveCategory", 1);
  await page.evaluate(() => window.draftTest.replaceClient());
  await resolve(page, "saveCategory", 0);
  await noCompletion(page);
  assert.equal(await name.inputValue(), "Keep my category");
});

void test("returning to the same client object does not revive its old save", async (t) => {
  const page = await fixture(t, true);
  await page.evaluate(() => window.draftTest.hold("save", true));
  await page.getByRole("checkbox", { name: "As draft", exact: true }).check();
  await title(page).fill("Retain across A B A");
  await save(page).click();
  await calls(page, "save", 1);
  await page.evaluate(() => window.draftTest.replaceClient(1));
  await save(page).waitFor();
  await flush(page);
  await page.evaluate(() => window.draftTest.replaceClient(0));
  await flush(page);
  await resolve(page, "save", 0);
  await noCompletion(page);
  assert.equal(await title(page).inputValue(), "Retain across A B A");
  assert.equal(await save(page).isEnabled(), true);
});

void test("category deletion suppresses obsolete exit but current deletion still exits", async (t) => {
  const page = await fixture(t, true);
  await page.goto(`${base}tests/fixtures/blog-draft.html?category`);
  await page.waitForFunction(() => !!window.draftTest);
  await page.evaluate(() => window.draftTest.hold("deleteCategory", true));
  await page.getByRole("button", { name: "Delete category", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete permanently", exact: true })
    .click();
  await calls(page, "deleteCategory", 1);
  await page.evaluate(() => window.draftTest.replaceClient());
  await reject(page, "deleteCategory", 0, "STORAGE");
  await noCompletion(page);
  await page.getByRole("button", { name: "Delete category", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete permanently", exact: true })
    .click();
  await calls(page, "deleteCategory", 2);
  await resolve(page, "deleteCategory", 1);
  await flush(page);
  assert.equal(await page.evaluate(() => window.draftTest.deleted.length), 1);
});

void test("history deletion cannot notify or accept into a replacement language", async (t) => {
  const page = await fixture(t);
  await history(page);
  await page.evaluate(() => window.draftTest.hold("historyDelete", true));
  await panel(page).getByRole("button", { name: "Actions: v18", exact: true }).click();
  await page.getByRole("menuitem", { name: "Delete version", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Delete version v18", exact: true })
    .getByRole("button", { name: "Delete permanently", exact: true })
    .click();
  await calls(page, "historyDelete", 1);
  // Client invalidation releases the old dialog without discarding the draft.
  await page.evaluate(() => window.draftTest.replaceClient());
  await page.getByRole("tab", { name: "Français", exact: true }).click();
  await page.getByRole("tabpanel", { name: "Français", exact: true }).waitFor();
  const before = await title(page).inputValue();
  await resolve(page, "historyDelete", 0);
  await noCompletion(page);
  assert.equal(await title(page).inputValue(), before);
});

void test("category page keeps its client stable and replaces pending optimistic operations", async (t) => {
  const page = await fixture(t);
  await page.goto(`${base}tests/fixtures/blog-draft.html?category-page`);
  await page.waitForFunction(() => !!window.draftTest);
  await page.evaluate(() => window.draftTest.hold("saveCategory", true));
  const name = page
    .getByRole("group", { name: "English", exact: true })
    .getByRole("textbox", { name: "Category name", exact: true });
  await name.fill("Preserved category");
  await page.getByRole("button", { name: "Save category", exact: true }).click();
  await calls(page, "saveCategory", 1);
  await page.evaluate(() => window.draftTest.replaceClient());
  assert.equal(await name.inputValue(), "Preserved category");
  await page.getByRole("button", { name: "Save category", exact: true }).click();
  await calls(page, "saveCategory", 2);
  await reject(page, "saveCategory", 0, "STORAGE");
  await flush(page);
  assert.equal(await name.isDisabled(), true);
  assert.deepEqual(await page.evaluate(() => window.draftTest.accepted), []);
  await resolve(page, "saveCategory", 1);
  await page.waitForFunction(() => window.draftTest.accepted.length === 1);
  assert.equal(await name.inputValue(), "Preserved category");
  assert.equal(await name.isDisabled(), false);
});

void test("Blog list replacement retires a pending publication overlay", async (t) => {
  const page = await fixture(t);
  await page.goto(`${base}tests/fixtures/blog-draft.html?list-page`);
  await page.waitForFunction(() => !!window.draftTest);
  await page.evaluate(() => window.draftTest.hold("unpublish", true));
  await page.getByRole("button", { name: "Publication status: EN", exact: true }).first().click();
  await calls(page, "unpublish", 1);
  await page.evaluate(() => window.draftTest.replaceClient());
  await flush(page);
  const publish = page.getByRole("button", { name: "Publication status: EN", exact: true }).first();
  await publish.waitFor();
  assert.equal(await publish.isEnabled(), true);
  await reject(page, "unpublish", 0, "STORAGE");
  await flush(page);
  assert.equal(await page.getByRole("alert").count(), 0);
});

void test("history publication previews status only after confirmation and rolls back on failure", async (t) => {
  const page = await fixture(t, false, true);
  await history(page);
  // Publish from the menu so the editor status stays mounted behind the review dialog.
  const status = page.getByRole("button", {
    name: "Publication status",
    exact: true,
    includeHidden: true,
  });
  assert.equal(await status.textContent(), "Draft");
  await page.evaluate(() => window.draftTest.hold("historyPublish", true));
  await panel(page).getByRole("button", { name: "Actions: Draft", exact: true }).click();
  await page.getByRole("menuitem", { name: "Publish", exact: true }).click();
  const confirm = page.getByRole("dialog", { name: "Review publication", exact: true });
  await confirm.waitFor();
  assert.equal(await status.textContent(), "Draft");
  assert.equal(await page.evaluate(() => window.draftTest.calls.historyPublish.length), 0);
  await confirm.getByLabel("Publish without the missing illustrations", { exact: true }).check();
  await confirm.getByRole("button", { name: "Publish", exact: true }).click();
  await calls(page, "historyPublish", 1);
  await status.filter({ hasText: /^Published$/ }).waitFor();
  await reject(page, "historyPublish", 0, "STORAGE");
  await confirm.getByRole("alert").waitFor();
  assert.equal(await status.textContent(), "Draft");
  assert.equal(await confirm.isVisible(), true);
});

void test("a replaced Blog list cannot turn its late article lookup into a publication plan", async (t) => {
  const page = await fixture(t);
  await page.goto(`${base}tests/fixtures/blog-draft.html?list-page`);
  await page.waitForFunction(() => !!window.draftTest);
  const status = page.getByRole("button", { name: "Publication status: EN", exact: true });
  await status.click();
  await calls(page, "unpublish", 1);
  await page.waitForFunction(() => !window.draftTest.current().translations.en.published);
  await page.evaluate(() => {
    window.draftTest.rerenderArticle();
    window.draftTest.hold("article", true);
  });
  await flush(page);
  await status.click();
  await calls(page, "article", 1);
  await page.evaluate(() => window.draftTest.replaceClient());
  await flush(page);
  await resolve(page, "article", 0);
  await flush(page);
  assert.equal(await page.evaluate(() => window.draftTest.calls.plan.length), 0);
  assert.equal(
    await page.getByRole("dialog", { name: "Review publication", exact: true }).count(),
    0,
  );
});
