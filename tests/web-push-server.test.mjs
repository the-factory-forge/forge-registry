import assert from "node:assert/strict";
import { createECDH, randomBytes, subtle } from "node:crypto";
import { test } from "node:test";

import {
  createPushSender,
  parseSubscription,
} from "../registry/components/core/web-push/server.ts";

const secret = "dummy test secret ".repeat(2);
const subject = "mailto:support@example.test";
const subscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/example",
  keys: {
    auth: randomBytes(16).toString("base64url"),
    p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
  },
};
const message = {
  title: "Updates",
  body: "Your ticket has changed",
  url: "/tickets/1",
  tag: "ticket-1",
};

void test("accepts browser endpoints and stores only required subscription fields", () => {
  for (const endpoint of [
    subscription.endpoint,
    "https://updates.push.services.mozilla.com/wpush/v2/example",
    "https://web.push.apple.com/example",
    "https://wns2-bl2p.notify.windows.com/w/?token=example",
  ]) {
    const data = { ...subscription, endpoint };
    assert.deepEqual(parseSubscription({ ...data, expirationTime: null, userId: 123 }), data);
  }
});

void test("invalid destinations and keys fail before any network call", async (t) => {
  const network = t.mock.method(globalThis, "fetch", () => new Response());
  const sender = createPushSender(secret, subject);
  const badPoint = Buffer.alloc(65);
  badPoint[0] = 4;
  for (const input of [
    null,
    ...[
      "https://127.0.0.1/private",
      "http://fcm.googleapis.com/fcm/send/example",
      "https://fcm.googleapis.com:8888/private",
      "https://web.push.apple.com@evil.test/example",
      "https://user:password@updates.push.services.mozilla.com/wpush/v2/example",
      "https://fcm.googleapis.com.evil.test/example",
      "https://evilnotify.windows.com/example",
      "https://web.push.apple.com/token#fragment",
    ].map((endpoint) => ({ ...subscription, endpoint })),
    { ...subscription, keys: { ...subscription.keys, auth: "short" } },
    { ...subscription, keys: { ...subscription.keys, p256dh: badPoint.toString("base64url") } },
  ]) {
    assert.throws(() => parseSubscription(input), { message: "Invalid push subscription." });
    assert.equal(await sender.send(input, message), "failed");
  }
  assert.equal(network.mock.callCount(), 0);
});

void test("the deployed VAPID identity is stable and signs encrypted requests for this site", async (t) => {
  const sender = createPushSender(secret, subject);
  assert.equal(
    sender.publicKey,
    "BB0rUxOyRjKW5Vp7nA6ozxagx4af4gu_Fh0SN-TySXUpXYOYqSEoMehX65pnYVbMYzlnD4rV9-s786S06Gz-YZ4",
  );
  assert.notEqual(sender.publicKey, createPushSender(secret + "2", subject).publicKey);
  assert.throws(() => createPushSender("short", subject));
  assert.throws(() => createPushSender(secret, "http://example.test"));
  assert.throws(() => createPushSender(secret, "mailto:"));
  assert.throws(() => createPushSender(secret, "private"), {
    message: "Invalid Web Push configuration.",
  });
  assert.throws(() => createPushSender(secret, "https://user:pass@example.test"));
  assert.equal(sender.publicKey, createPushSender(secret, "https://example.test").publicKey);
  const network = t.mock.method(globalThis, "fetch", () => new Response(null, { status: 201 }));
  assert.equal(await sender.send(subscription, message), "sent");
  const [url, init] = network.mock.calls[0].arguments;
  const request = new Request(url, init);
  assert.equal(request.url, subscription.endpoint);
  assert.equal(request.method, "POST");
  assert.equal(request.redirect, "manual");
  assert.ok(init.signal instanceof AbortSignal);
  assert.equal(request.headers.get("content-encoding"), "aes128gcm");
  assert.ok(!Buffer.from(await request.arrayBuffer()).includes(message.body));

  const [, jwt, key] = /^vapid t=(.+), k=(.+)$/.exec(request.headers.get("authorization"));
  assert.equal(key, sender.publicKey);
  const [header, claims, signature] = jwt.split(".");
  const token = JSON.parse(Buffer.from(claims, "base64url").toString());
  assert.equal(token.sub, subject);
  assert.equal(token.aud, new URL(subscription.endpoint).origin);
  const publicKey = await subtle.importKey(
    "raw",
    Buffer.from(key, "base64url"),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
  assert.ok(
    await subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      publicKey,
      Buffer.from(signature, "base64url"),
      Buffer.from(header + "." + claims),
    ),
  );
});

void test("distinguishes expired subscriptions from permanent and retryable delivery failures", async (t) => {
  const sender = createPushSender(secret, subject);
  const network = t.mock.method(globalThis, "fetch", () => {
    throw new Error("Private provider information");
  });
  assert.equal(await sender.send(subscription, message), "retry");
  for (const [status, outcome] of [
    [202, "sent"],
    [307, "failed"],
    [403, "failed"],
    [404, "expired"],
    [410, "expired"],
    [413, "failed"],
    [408, "retry"],
    [429, "retry"],
    [503, "retry"],
  ]) {
    network.mock.mockImplementation(() => new Response(null, { status }));
    assert.equal(await sender.send(subscription, message), outcome);
  }
});
