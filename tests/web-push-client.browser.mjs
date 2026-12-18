import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { chromium } from "playwright";
import { createServer } from "vite";

void test("device settings use the scoped worker, ask on click and unlink on disable or logout", async (t) => {
  const server = await createServer({
    configFile: false,
    plugins: [
      {
        name: "push-test",
        configureServer(server) {
          server.middlewares.use("/notifications/worker.js", (_request, response) => {
            response.setHeader("content-type", "application/javascript");
            response.end(readFileSync("registry/components/core/web-push/worker.js"));
          });
        },
      },
    ],
    resolve: { tsconfigPaths: true },
    server: { host: "127.0.0.1", port: 0 },
  });
  t.after(() => server.close());
  await server.listen();
  const base = server.resolvedUrls.local[0] + "tests/fixtures/web-push.html";
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.addInitScript(() => {
    const query = new URLSearchParams(location.search);
    let permission = query.get("permission") || "granted";
    Object.defineProperty(Notification, "permission", { get: () => permission });
    Notification.requestPermission = async () => {
      window.events.push(["prompt", navigator.userActivation.isActive]);
      permission = "granted";
      return permission;
    };
    const subscription = (endpoint, applicationServerKey) => ({
      endpoint,
      options: { applicationServerKey },
      toJSON: () => ({ keys: { auth: "auth", p256dh: "public" } }),
      unsubscribe: async () => {
        window.events.push(["revoke", endpoint]);
        current = null;
        return true;
      },
    });
    let current = query.has("existing")
      ? subscription("old", new Uint8Array([4, 1, query.has("rotate") ? 3 : 2]).buffer)
      : null;
    PushManager.prototype.getSubscription = async () => current;
    PushManager.prototype.subscribe = async (options) => {
      const { userVisibleOnly, applicationServerKey } = options;
      window.events.push(["create", userVisibleOnly, ...applicationServerKey]);
      current = subscription("new", applicationServerKey.buffer);
      return current;
    };
  });
  const events = () => page.evaluate(() => window.events);
  const enable = page.getByRole("button", { name: "Enable" });
  const disable = page.getByRole("button", { name: "Disable" });
  await page.goto(base + "?permission=default");
  await enable.waitFor();
  assert.deepEqual(await events(), []);
  await enable.click();
  await disable.waitFor();
  assert.deepEqual(await events(), [
    ["prompt", true],
    ["create", true, 4, 1, 2],
    ["subscribe", { endpoint: "new", keys: { auth: "auth", p256dh: "public" } }],
  ]);
  await disable.click();
  await enable.waitFor();
  assert.deepEqual((await events()).slice(-2), [
    ["unsubscribe", "new"],
    ["revoke", "new"],
  ]);
  await page.goto(base + "?existing&mine");
  await disable.waitFor();
  assert.deepEqual(await events(), [["check", "old"]]);
  await page.evaluate(() => window.logout());
  assert.deepEqual((await events()).slice(1).sort(), [
    ["revoke", "old"],
    ["unsubscribe", "old"],
  ]);
  for (const query of ["?existing", "?existing&mine&rotate"]) {
    await page.goto(base + query);
    await enable.click();
    await disable.waitFor();
    assert.deepEqual((await events()).slice(-4, -1), [
      ["unsubscribe", "old"],
      ["revoke", "old"],
      ["create", true, 4, 1, 2],
    ]);
  }
  await page.goto(base + "?permission=denied&locale=fr");
  await page.getByText(/Autorisez les notifications/).waitFor();
  assert.deepEqual(await events(), []);
  const phone = await browser.newPage({ userAgent: "iPhone" });
  await phone.goto(base);
  await phone.getByText(/Add to Home Screen/).waitFor();
});
