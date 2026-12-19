import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync("registry/components/core/web-push/worker.js", "utf8");
const origin = "https://example.org";

function worker() {
  const handlers = {};
  const notifications = [];
  const opened = [];
  const windows = [];
  const self = {
    location: { origin },
    addEventListener: (name, handler) => {
      handlers[name] = handler;
    },
    registration: {
      showNotification: async (title, options) => {
        notifications.push({ title, ...options });
      },
    },
    clients: {
      matchAll: async () => windows,
      openWindow: async (url) => {
        opened.push(url);
      },
    },
  };
  runInNewContext(source, { self, URL });
  function dispatch(name, event) {
    let done = Promise.resolve();
    handlers[name]({
      ...event,
      waitUntil: (task) => {
        done = task;
      },
    });
    return done;
  }
  return {
    push: (message) => dispatch("push", { data: { json: () => JSON.parse(message) } }),
    click: (data) => dispatch("notificationclick", { notification: { data, close() {} } }),
    opened,
    notifications,
    windows,
  };
}

const payload = {
  title: "Support",
  body: "New reply",
  tag: "ticket-123",
  url: "/fr/intranet/supports/123",
};

void test("push displays the update and a click opens or focuses the linked ticket", async () => {
  const { push, click, opened, windows, notifications } = worker();
  await push(JSON.stringify(payload));
  const [{ title, body, tag, data }] = notifications;
  assert.equal(title, payload.title);
  assert.equal(body, payload.body);
  assert.equal(tag, payload.tag);
  await click(data);
  assert.deepEqual(opened, [origin + payload.url]);
  let focused = false;
  windows.push({
    url: origin + payload.url,
    focus() {
      focused = true;
    },
  });
  await click(data);
  assert.equal(focused, true);
  assert.equal(opened.length, 1);
});

void test("malformed push data and cross-origin targets cannot create or open a notification", async () => {
  const { push, click, opened, notifications } = worker();
  await push("{");
  await push(JSON.stringify({ ...payload, body: [] }));
  for (const url of [
    "//invalid.example",
    "/\\invalid.example",
    "https://invalid.example",
    "//[",
    null,
  ]) {
    await push(JSON.stringify({ ...payload, url }));
    await click({ url });
  }
  assert.deepEqual(opened, []);
  assert.deepEqual(notifications, []);
});
