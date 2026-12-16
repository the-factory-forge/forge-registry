import assert from "node:assert/strict";
import test from "node:test";

import "./drive-storage/register.mjs";

const { createTimeTrackingExtensionHandler } =
  await import("../registry/components/plugins/time-tracking/server/extension.server.ts");
const origin = "chrome-extension://hlhbbgmbfabhkeijojpahcfnkehdjagl";
const actor = { id: "me" };
const start = {
  action: "start",
  actorId: "me",
  expected: null,
  projectId: "p",
  taskName: "Fix search",
};
function fixture(overrides = {}) {
  const options = {
    extensionOrigin: origin,
    authenticateSession: async (request) =>
      request.headers.get("Cookie") === "session=active" ? actor : null,
    projectOptions: async () => [{ id: "p", name: "Project", customer: "private" }],
    running: async () => null,
    timer: async () => {},
    ...overrides,
  };
  const handler = createTimeTrackingExtensionHandler(options);
  return (input, overrides = {}, method = "POST") => {
    const headers = new Headers({
      "Content-Type": "application/json",
      Cookie: "session=active",
      Origin: origin,
    });
    for (const [key, value] of Object.entries(overrides)) {
      if (value === null) headers.delete(key);
      else headers.set(key, value);
    }
    return handler(
      new Request("https://example.test/api/extensions/time-tracking", {
        method,
        headers,
        ...(method === "POST" && { body: JSON.stringify(input) }),
      }),
    );
  };
}

const { isExtensionConnected, requestExtensionConnection, storeExtensionId, unpackedExtensionId } =
  await import("../registry/components/plugins/time-tracking/browser-extension.ts");
const storeOrigin = `chrome-extension://${storeExtensionId}`;
const nonce = "2dcfcd65-46db-477d-9a6d-fc881ba21d21";

await test("a read-only connection check accepts confirmation from either extension build", async (t) => {
  const sendMessage = t.mock.fn(async () => ({ connected: true }));
  const message = { type: "forge-time-tracking:connection-status" };
  assert.equal(await isExtensionConnected({ sendMessage }), true);
  assert.deepEqual(
    sendMessage.mock.calls.map((call) => call.arguments),
    [[storeExtensionId, message]],
  );
  sendMessage.mock.mockImplementationOnce(async () => ({ connected: false }));
  assert.equal(await isExtensionConnected({ sendMessage }), true);
  assert.deepEqual(sendMessage.mock.calls.at(-1).arguments, [unpackedExtensionId, message]);
});

await test("missing, older and malformed extension replies leave pairing available", async () => {
  assert.equal(await isExtensionConnected(), false);
  for (const reply of [undefined, null, { nonce }, { connected: "true" }, { connected: false }]) {
    const sendMessage = async (id) => {
      if (id === storeExtensionId) throw new Error("No receiver");
      return reply;
    };
    assert.equal(await isExtensionConnected({ sendMessage }), false);
  }
});

await test("pairing opens a confirmation only for a known build and a valid nonce", async (t) => {
  const sendMessage = t.mock.fn(async () => ({ nonce, url: "https://example.test/untrusted" }));
  const message = { type: "forge-time-tracking:connect" };
  assert.equal(
    await requestExtensionConnection({ sendMessage }),
    storeOrigin + "/connect.html#" + nonce,
  );
  assert.deepEqual(sendMessage.mock.calls[0].arguments, [storeExtensionId, message]);

  sendMessage.mock.mockImplementationOnce(async () => {
    throw new Error("No receiver");
  });
  assert.equal(
    await requestExtensionConnection({ sendMessage }),
    origin + "/connect.html#" + nonce,
  );
  assert.deepEqual(sendMessage.mock.calls.at(-1).arguments, [unpackedExtensionId, message]);
  sendMessage.mock.mockImplementation(async () => ({ nonce: "https://example.test/untrusted" }));
  assert.equal(await requestExtensionConnection({ sendMessage }), undefined);
  assert.equal(await requestExtensionConnection(), undefined);
});

await test("store builds work by default and legacy hosts keep their exact origin policy", async () => {
  const custom = "moz-extension://site-owned";
  for (const [configured, accepted] of [
    [undefined, [storeOrigin]],
    [origin, [origin, storeOrigin]],
    [custom, [custom]],
  ]) {
    const send = fixture({ extensionOrigin: configured });
    for (const Origin of [storeOrigin, origin, custom]) {
      for (const method of ["POST", "OPTIONS"]) {
        const response = await send({ action: "state" }, { Origin }, method);
        assert.equal(
          response.status,
          accepted.includes(Origin) ? (method === "OPTIONS" ? 204 : 200) : 403,
        );
        assert.equal(
          response.headers.get("Access-Control-Allow-Origin"),
          accepted.includes(Origin) ? Origin : null,
        );
      }
    }
  }
});

await test("extension timer checks the exact origin, request method and JSON type before session lookup", async (t) => {
  const authenticateSession = t.mock.fn(async () => null);
  const send = fixture({ authenticateSession });
  const preflight = await send(null, { Cookie: null }, "OPTIONS");
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal(preflight.headers.get("Access-Control-Allow-Credentials"), "true");
  assert.equal(preflight.headers.get("Access-Control-Allow-Headers"), "Content-Type");
  for (const Origin of [null, "null", "https://github.com", origin + ".other"]) {
    for (const method of ["POST", "OPTIONS"]) {
      const denied = await send(start, { Origin }, method);
      assert.equal(denied.status, 403);
      assert.equal(denied.headers.has("Access-Control-Allow-Origin"), false);
      assert.equal(denied.headers.has("Access-Control-Allow-Credentials"), false);
    }
  }
  assert.equal((await send(null, {}, "GET")).status, 405);
  assert.equal((await send(start, { "Content-Type": "text/plain" })).status, 415);
  assert.equal((await send(start, { Cookie: null })).status, 401);
  assert.equal(authenticateSession.mock.callCount(), 0);
  assert.equal((await send(start)).status, 401);
  assert.equal(authenticateSession.mock.callCount(), 1);
});

await test("the extension forwards renewed or cleared session cookies and checks employee eligibility", async (t) => {
  const cookies = ["session=renewed; HttpOnly; Secure", "session-age=1; Secure"];
  const authenticateSession = t.mock.fn(async (request, appendSetCookie) => {
    assert.equal(request.headers.get("Cookie"), "session=active");
    for (const cookie of cookies) appendSetCookie(cookie);
    return { id: "signed-in" };
  });
  const send = fixture({ authenticateSession });
  const response = await send({ action: "state" });
  assert.equal((await response.json()).actorId, "signed-in");
  assert.deepEqual(response.headers.getSetCookie(), cookies);
  assert.equal((await send(start)).status, 409);

  const clearCookie = "session=; Max-Age=0; HttpOnly; Secure";
  authenticateSession.mock.mockImplementationOnce(async (_request, appendSetCookie) => {
    appendSetCookie(clearCookie);
    throw new Error("FORBIDDEN");
  });
  const forbidden = await send({ action: "state" });
  assert.equal(forbidden.status, 403);
  assert.deepEqual(forbidden.headers.getSetCookie(), [clearCookie]);
});

await test("passive status returns only the employee’s running flag", async (t) => {
  const authenticateSession = t.mock.fn(async () => actor);
  const running = t.mock.fn(async () => null);
  const projectOptions = t.mock.fn();
  const legacy = fixture({ authenticateSession, running, projectOptions });
  assert.equal((await legacy({ action: "status" })).status, 400);
  assert.equal(authenticateSession.mock.callCount(), 0);
  assert.equal(running.mock.callCount(), 0);
  const authenticateStatusSession = t.mock.fn(async () => actor);
  const send = fixture({ authenticateSession, authenticateStatusSession, running, projectOptions });
  for (const entry of [null, { projectId: "private", taskName: "private" }]) {
    running.mock.mockImplementationOnce(async () => entry);
    const response = await send({ action: "status" });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { running: entry !== null });
    assert.equal(authenticateSession.mock.callCount(), 0);
    assert.deepEqual(running.mock.calls.at(-1).arguments, [actor]);
  }
  assert.equal(projectOptions.mock.callCount(), 0);
  authenticateStatusSession.mock.mockImplementationOnce(async () => null);
  assert.equal((await send({ action: "status" })).status, 401);
  assert.equal(running.mock.callCount(), 2);
});

await test("extension state returns only the employee's project choices and current timer", async () => {
  const running = {
    id: "entry",
    projectId: "p",
    taskName: "Fix",
    start: 12,
    end: null,
    billable: true,
  };
  const send = fixture({
    running: async (employee) => {
      assert.equal(employee, actor);
      return running;
    },
  });
  const response = await send({ action: "state" });
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(await response.json(), {
    actorId: "me",
    projects: [{ id: "p", name: "Project" }],
    running: {
      projectId: "p",
      taskName: "Fix",
      version: JSON.stringify(["entry", "p", 12, null, "Fix", true, []]),
    },
  });
  assert.equal((await (await fixture()({ action: "state" })).json()).running, null);
});

await test("confirmed creation uses the current employee’s project permission and reviewed timer", async (t) => {
  const create = {
    action: "createAndStart",
    actorId: actor.id,
    expected: null,
    repo: "ngx-translate/core",
    taskName: "ngx-translate/core#350 Refactor directive",
  };
  const canCreate = t.mock.fn(async () => true);
  const createAndStart = t.mock.fn(async () => {});
  const running = t.mock.fn(async () => null);
  const send = fixture({ projectCreation: { canCreate, createAndStart }, running });
  assert.equal((await (await send({ action: "state" })).json()).canCreateProject, true);
  assert.equal((await fixture()(create)).status, 403);
  canCreate.mock.mockImplementationOnce(async () => false);
  assert.equal("canCreateProject" in (await (await send({ action: "state" })).json()), false);
  canCreate.mock.mockImplementationOnce(async () => false);
  assert.equal((await send(create)).status, 403);
  assert.equal((await send({ ...create, actorId: "other" })).status, 409);
  for (const invalid of [
    { ...create, repo: "https://github.com/ngx-translate/core" },
    { ...create, repo: "ngx-translate/.." },
    { ...create, taskName: "ngx-translate/core-tools#350 Refactor directive" },
    { ...create, taskName: "ngx-translate/core#0 Refactor directive" },
    { ...create, taskName: "ngx-translate/core#350" },
  ])
    assert.equal((await send(invalid)).status, 400);
  assert.equal((await send({ ...create, expected: "old revision" })).status, 409);
  assert.equal(createAndStart.mock.callCount(), 0);
  assert.equal((await send(create)).status, 200);
  assert.deepEqual(createAndStart.mock.calls[0].arguments, [
    actor,
    create.repo,
    create.taskName,
    null,
  ]);
  const entry = { id: "active", projectId: "other", start: 123, end: null, billable: false };
  running.mock.mockImplementation(async () => entry);
  const state = await (await send({ action: "state" })).json();
  assert.equal((await send(create)).status, 409);
  assert.equal((await send({ ...create, expected: state.running.version })).status, 200);
  assert.deepEqual(createAndStart.mock.calls[1].arguments, [
    actor,
    create.repo,
    create.taskName,
    state.running.version,
  ]);
  createAndStart.mock.mockImplementationOnce(async () => {
    throw new Error("STALE_ENTRY");
  });
  assert.equal((await send({ ...create, expected: state.running.version })).status, 409);
});

await test("extension writes reuse reviewed timer revisions, project authorization and same-project switching", async (t) => {
  const timer = t.mock.fn(async () => {});
  const send = fixture({ timer });
  assert.equal((await send({ ...start, actorId: "someone" })).status, 409);
  for (const invalid of [
    { ...start, extra: "x" },
    { ...start, taskName: "s".repeat(251) },
    { action: "stop", expected: null, actorId: "me" },
  ]) {
    assert.equal((await send(invalid)).status, 400);
  }
  assert.equal(timer.mock.callCount(), 0);
  assert.equal((await send(start)).status, 200);
  assert.deepEqual(timer.mock.calls[0].arguments, [
    actor,
    "p",
    null,
    { taskName: "Fix search" },
    "new-entry",
  ]);
  assert.equal((await send({ ...start, expected: "reviewed" })).status, 200);
  assert.deepEqual(timer.mock.calls[1].arguments, [
    actor,
    "p",
    "reviewed",
    { taskName: "Fix search" },
    "new-entry",
  ]);
  const stop = { action: "stop", actorId: "me", expected: "reviewed" };
  assert.equal((await send(stop)).status, 200);
  assert.deepEqual(timer.mock.calls[2].arguments, [actor, null, "reviewed"]);
  for (const [message, status, code] of [
    ["STALE_ENTRY", 409, "STALE_ENTRY"],
    ["FORBIDDEN", 403, "FORBIDDEN"],
    ["private diagnostic", 500, "TIMER_UNAVAILABLE"],
  ]) {
    timer.mock.mockImplementationOnce(async () => {
      throw new Error(message);
    });
    const response = await send(stop);
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { error: code });
  }
});

await test("deleting the reviewed running entry requires host support and the current employee", async (t) => {
  const running = t.mock.fn(async () => null);
  const deleteRunning = t.mock.fn(async () => {});
  const timer = t.mock.fn();
  const send = fixture({ running, deleteRunning, timer });
  const entry = { id: "active", projectId: "p", start: 123, end: null, billable: false };
  const state = () => send({ action: "state" }).then((response) => response.json());
  assert.equal("canDeleteRunning" in (await state()), false);
  running.mock.mockImplementationOnce(async () => ({ ...entry, projectId: "hidden" }));
  assert.equal("canDeleteRunning" in (await state()), false);
  running.mock.mockImplementation(async () => entry);
  const available = await state();
  assert.equal(available.canDeleteRunning, true);
  const command = {
    action: "deleteRunning",
    actorId: actor.id,
    expected: available.running.version,
  };
  assert.equal((await fixture()(command)).status, 403);
  assert.equal((await send(command, { Cookie: "expired" })).status, 401);
  assert.equal((await send({ ...command, actorId: "other" })).status, 409);
  for (const invalid of [
    { ...command, expected: null },
    { ...command, expected: undefined },
    { ...command, expected: "" },
    { ...command, entryId: "another" },
  ])
    assert.equal((await send(invalid)).status, 400);
  assert.equal(deleteRunning.mock.callCount(), 0);
  const response = await send(command);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.deepEqual(deleteRunning.mock.calls[0].arguments, [actor, available.running.version]);
  for (const [error, status] of [
    ["STALE_ENTRY", 409],
    ["FORBIDDEN", 403],
  ]) {
    deleteRunning.mock.mockImplementationOnce(async () => {
      throw new Error(error);
    });
    assert.equal((await send(command)).status, status);
  }
  assert.equal(timer.mock.callCount(), 0);
});

await test("legacy extension clients can stop unassigned timers with many categories", async (t) => {
  const entry = {
    id: "unassigned",
    projectId: null,
    taskName: "x".repeat(250),
    start: 1,
    end: null,
    categoryIds: Array.from(
      { length: 100 },
      (_, i) => `8358328c-e894-4c88-8ab2-${String(i).padStart(12, "0")}`,
    ),
  };
  const timer = t.mock.fn(async () => {});
  const send = fixture({ running: async () => entry, timer });
  const state = await (await send({ action: "state" })).json();
  assert.equal(typeof state.running.projectId, "string");
  assert.ok(state.running.projectId.length > 0);
  assert.equal(
    state.projects.some((p) => p.id === state.running.projectId),
    false,
  );
  assert.ok(state.running.version.length < 4000);
  assert.equal(
    (await send({ action: "stop", actorId: actor.id, expected: state.running.version })).status,
    200,
  );
  assert.equal(
    timer.mock.calls[0].arguments[2],
    JSON.stringify([entry.id, null, 1, null, entry.taskName, false, entry.categoryIds]),
  );
  entry.taskName = "Changed elsewhere";
  assert.equal(
    (await send({ action: "stop", actorId: actor.id, expected: state.running.version })).status,
    409,
  );
});

await test("v2 starts empty, edits metadata in place and stops with current fields", async (t) => {
  const timer = t.mock.fn(async () => {});
  const send = fixture({ timer });
  assert.equal(
    (await send({ action: "start", actorId: actor.id, expected: null, projectId: null })).status,
    200,
  );
  assert.deepEqual(timer.mock.calls.at(-1).arguments, [
    actor,
    null,
    null,
    { taskName: "" },
    "start",
  ]);
  const ids = ["8358328c-e894-4c88-8ab2-304ce8dfdd81", "a4ecf4a1-aca3-4b10-9dd9-223016d23777"];
  const fields = { projectId: null, taskName: "  Exact text  ", categoryIds: ids, billable: false };
  assert.equal(
    (await send({ action: "update", actorId: actor.id, expected: "v1", ...fields })).status,
    200,
  );
  assert.deepEqual(timer.mock.calls.at(-1).arguments, [
    actor,
    null,
    "v1",
    { taskName: fields.taskName, categoryIds: ids, billable: false },
    "update",
  ]);
  assert.equal(
    (await send({ action: "stop", actorId: actor.id, expected: "v2", ...fields })).status,
    200,
  );
  assert.equal(timer.mock.calls.at(-1).arguments[4], "stop");
});
await test("v2 state provides safe metadata and permitted inline creation while legacy state is unchanged", async () => {
  const entry = {
    id: "entry",
    projectId: null,
    taskName: "",
    start: 123,
    end: null,
    categoryIds: [],
    billable: false,
  };
  const send = fixture({
    running: async () => entry,
    deleteRunning: async () => {},
    categories: {
      list: async () => [
        { id: "8358328c-e894-4c88-8ab2-304ce8dfdd81", name: "Work", private: "no" },
      ],
      create: async (_, name) => ({ id: "8358328c-e894-4c88-8ab2-304ce8dfdd81", name }),
    },
    projectCreation: {
      canCreate: async () => true,
      create: async (_, name) => ({ id: "new", name, allowBillable: false }),
      createAndStart: async () => {},
    },
  });
  const legacy = await (await send({ action: "state" })).json();
  assert.equal(legacy.apiVersion, undefined);
  assert.equal(legacy.running.projectId, "__unassigned__");
  const state = await (await send({ action: "state", apiVersion: 2 })).json();
  assert.equal(state.apiVersion, 2);
  assert.equal(state.running.projectId, null);
  assert.equal(state.running.start, 123);
  assert.equal(state.canCreateProject, true);
  assert.equal(state.canCreateCategory, true);
  assert.equal(state.canDeleteRunning, true);
  assert.deepEqual(Object.keys(state.categories[0]).sort(), ["id", "name"]);
  assert.equal(
    (await send({ action: "createProject", actorId: actor.id, name: "Internal" })).status,
    200,
  );
  assert.equal(
    (await send({ action: "createCategory", actorId: actor.id, name: "General" })).status,
    200,
  );
  assert.equal(
    (await send({ action: "createProject", actorId: "other", name: "Internal" })).status,
    409,
  );
  const denied = fixture();
  assert.equal(
    (await denied({ action: "createProject", actorId: actor.id, name: "Internal" })).status,
    403,
  );
  assert.equal(
    (await denied({ action: "createCategory", actorId: actor.id, name: "General" })).status,
    403,
  );
  assert.equal(
    (
      await send({
        action: "update",
        actorId: actor.id,
        projectId: null,
        expected: "v1",
        categoryIds: ["bad"],
      })
    ).status,
    400,
  );
});

await test("workspace links stay relative behind proxies and reject cross-origin paths", async () => {
  const send = fixture({ workspacePath: "/internal/time-tracker?tab=tracking" });
  const state = await (await send({ action: "state", apiVersion: 2 })).json();
  assert.equal(state.workspaceUrl, "/internal/time-tracker?tab=tracking");
  for (const workspacePath of [
    "//external.test",
    "/\\external.test",
    "https://external.test",
    "/safe\\evil",
  ]) {
    assert.throws(() => fixture({ workspacePath }));
  }
});
