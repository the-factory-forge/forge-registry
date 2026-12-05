import assert from "node:assert/strict";
import test from "node:test";

import { chromium } from "playwright";
import { createServer } from "vite";

await test("Reports preserves a failing draft and retires late completion when its scope changes", async (t) => {
  const server = await createServer({
    configFile: false,
    resolve: { tsconfigPaths: true },
    server: { host: "127.0.0.1", port: 0 },
  });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route("**/report-fixture", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" }),
  );
  await page.goto(server.resolvedUrls.local[0] + "report-fixture");
  await page.evaluate(async () => {
    window.fixture = await import("/tests/fixtures/reports-recovery.tsx");
  });
  const draft = page.getByRole("region", { name: "Draft", exact: true });
  const field = draft.getByRole("textbox");
  const advance = draft.getByRole("button", { name: "Continue" });
  await page.getByRole("heading", { name: "Report", exact: true }).waitFor();
  await page.getByText("Loading", { exact: true }).waitFor();
  assert.equal(await field.isDisabled(), true);
  assert.equal(await page.getByRole("button", { name: "Save draft" }).count(), 0);

  await page.evaluate(() => window.fixture.show(0, true, false));
  await field.fill("My report");
  await page.evaluate(() => window.fixture.show(0, true, true));
  assert.equal(await field.inputValue(), "My report");
  assert.equal(await advance.isEnabled(), true);
  await page.evaluate(() => window.fixture.show(0, true, false));
  await advance.click();
  await page.getByText("Saving", { exact: true }).waitFor();
  await page.evaluate(() => window.fixture.finish(false));
  await page.getByRole("alert").waitFor();
  assert.equal(await field.inputValue(), "My report");
  assert.equal(await advance.isEnabled(), true);

  await advance.click();
  await page.getByText("Saving", { exact: true }).waitFor();
  await page.evaluate(() => window.fixture.show(1, true, false));
  await field.fill("Independent draft");
  await page.evaluate(() => window.fixture.finish(true));
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  assert.equal(await field.inputValue(), "Independent draft");
  assert.equal(await draft.isVisible(), true);
  assert.equal(await page.getByRole("alert").count(), 0);
});
