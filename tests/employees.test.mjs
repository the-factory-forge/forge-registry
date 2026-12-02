import "./drive-storage/register.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
const { createEmployeeService } =
  await import("../registry/components/plugins/employees/server/employees.server.ts");

const admin = { id: "admin", role: "admin", mustChangePassword: false };
void test("removal delegates the whole transaction and cannot fall back after failure", async () => {
  const decisions = { token: "reviewed-version", choice: "keep" };
  let received;
  const { service, calls } = fixture({
    removeEmployee: async (id, decision) => {
      received = { id, decision };
      throw new Error("Related record changed");
    },
  });
  await assert.rejects(service.remove({ id: "employee" }, decisions), /Related record changed/);
  assert.deepEqual(received, { id: "employee", decision: decisions });
  assert.equal(
    calls.some(([operation]) => operation === "remove"),
    false,
  );
  await assert.rejects(service.remove({ id: "admin" }, decisions), /own account/);
});
function fixture({ employee: overrides, failInvitation = false, ...options } = {}) {
  let employee = {
    id: "employee",
    name: "Alex",
    email: "alex@example.test",
    role: "user",
    emailVerified: true,
    websitePublished: true,
    ...overrides,
  };
  const calls = [];
  const api = {
    listUsers: async (input) => {
      calls.push(["list", input]);
      return { users: [employee], total: 1 };
    },
    createUser: async (input) => {
      calls.push(["create", input]);
      const { data, ...fields } = input.body;
      return { user: { ...employee, ...fields, ...data } };
    },
    getUser: async (input) => {
      calls.push(["get", input]);
      return employee;
    },
    adminUpdateUser: async (input) => {
      calls.push(["update", input]);
      employee = { ...employee, ...input.body.data };
      return employee;
    },
    banUser: async (input) => {
      calls.push(["ban", input]);
      return { user: { ...employee, banned: true } };
    },
    unbanUser: async (input) => {
      calls.push(["unban", input]);
      return { user: { ...employee, banned: false } };
    },
    removeUser: async (input) => {
      calls.push(["remove", input]);
      return { success: true };
    },
    sendVerificationEmail: async (input) => {
      calls.push(["send", input]);
      return { status: true };
    },
  };
  const headers = new Headers({ cookie: "administrator-session" });
  return {
    calls,
    headers,
    service: createEmployeeService({
      api,
      headers,
      actor: admin,
      verificationEnabled: true,
      sendInvitation: async (employee, invitationURL) => {
        calls.push(["invite", { email: employee.email, invitationURL }]);
        if (failInvitation) throw new Error("Delivery failed");
      },
      ...options,
    }),
  };
}

await test("employee operations require a fresh eligible administrator supplied by the host", () => {
  for (const actor of [
    null,
    { id: "no-role" },
    { id: "user", role: "user" },
    { id: "unknown", role: "unknown" },
    { id: "customer", role: "customer" },
    { id: "employee", role: "employee" },
    { id: "similar-role", role: "superadmin" },
    { ...admin, banned: true },
    { ...admin, mustChangePassword: true },
  ]) {
    assert.throws(() => fixture({ actor }), /Administrator access required/);
  }
  assert.doesNotThrow(() => fixture({ actor: { ...admin, role: "user,admin" } }));
});

await test("employee detail reads check directory membership before fetching the account by ID", async () => {
  const { service, calls, headers } = fixture({
    directory: { contains: async (id) => ["admin", "employee"].includes(id) },
  });
  await assert.rejects(service.get({ id: "customer" }), /Employee access required/);
  assert.deepEqual(calls, []);
  assert.equal((await service.get({ id: "employee" })).id, "employee");
  assert.deepEqual(calls, [["get", { headers, query: { id: "employee" } }]]);
});

await test("creation strips supplied passwords and invites the new account without credentials", async () => {
  const { service, calls, headers } = fixture();
  await assert.rejects(() =>
    service.create({ name: " ", email: "bad", password: "short", role: "admin" }),
  );
  assert.deepEqual(calls, []);
  const created = await service.create(
    {
      name: " Alex ",
      email: "alex@example.test",
      password: "Temporary-password-123",
      role: "user",
    },
    "https://site.example/fr/reset-password?invitation=true",
  );
  assert.equal(created.user.name, "Alex");
  assert.equal(created.invitationSent, true);
  assert.equal("password" in calls[0][1].body, false);
  assert.deepEqual(calls[1], [
    "invite",
    {
      email: "alex@example.test",
      invitationURL: "https://site.example/fr/reset-password?invitation=true",
    },
  ]);
  assert.equal(calls[0][1].body.data.mustChangePassword, true);
  assert.equal(calls[0][1].headers, headers);
  assert.throws(() => service.list({ offset: -1 }));
  assert.deepEqual(await service.list({ offset: 25 }), {
    users: [
      {
        id: "employee",
        name: "Alex",
        email: "alex@example.test",
        role: "user",
        emailVerified: true,
        websitePublished: true,
      },
    ],
    total: 1,
  });
});

await test("all employee roles reach the provider and unsupported roles are rejected", async () => {
  const { service, calls } = fixture();
  const details = { name: "Alex", email: "alex@example.test" };
  const invitationURL = "https://site.example/reset-password?invitation=true";
  assert.equal((await service.create(details, invitationURL)).user.role, "employee");

  for (const role of ["unknown", "customer", "employee", "admin"]) {
    assert.equal((await service.create({ ...details, role }, invitationURL)).user.role, role);
    assert.equal((await service.update({ ...details, role, id: "employee" })).role, role);
  }
  const callCount = calls.length;
  await assert.rejects(service.create({ ...details, role: "superadmin" }, invitationURL));
  await assert.rejects(service.update({ ...details, role: "superadmin", id: "employee" }));
  assert.equal(calls.length, callCount);
});

await test("employee function is validated and persisted while omitted updates preserve it", async () => {
  const { service, calls } = fixture({ employee: { employeeFunction: "apprentice" } });
  const details = { name: "Alex", email: "alex@example.test", role: "employee" };
  const invitationURL = "https://site.example/reset-password?invitation=true";
  const created = await service.create({ ...details, employeeFunction: "junior" }, invitationURL);
  assert.equal(created.user.employeeFunction, "junior");
  assert.equal(calls[0][1].body.data.employeeFunction, "junior");
  const input = { ...details, id: "employee" };
  assert.equal((await service.update(input)).employeeFunction, "apprentice");
  assert.equal(
    (await service.update({ ...input, employeeFunction: "senior" })).employeeFunction,
    "senior",
  );
  assert.equal((await service.update({ ...input, employeeFunction: null })).employeeFunction, null);
  const callCount = calls.length;
  await assert.rejects(service.update({ ...input, employeeFunction: "manager" }));
  assert.equal(calls.length, callCount);
});

await test("editing protects the current administrator and resets verification only for a new address", async () => {
  const { service, calls } = fixture();
  await assert.rejects(
    () => service.update({ id: "admin", name: "Admin", email: "admin@example.test", role: "user" }),
    /own administrator/,
  );
  assert.deepEqual(calls, []);
  const unchanged = await service.update({
    id: "employee",
    name: "New name",
    email: "ALEX@example.test",
    role: "admin",
    websitePublished: false,
  });
  assert.equal(unchanged.emailVerified, true);
  assert.equal(unchanged.websitePublished, true);
  assert.equal(
    "websitePublished" in calls.find(([action]) => action === "update")[1].body.data,
    false,
  );
  assert.equal(unchanged.email, "alex@example.test");
  const changed = await service.update({
    id: "employee",
    name: "New name",
    email: "new@example.test",
    role: "user",
  });
  assert.equal(changed.emailVerified, false);
  assert.equal(changed.role, "user");
});

await test("verification sends only to the authorized recipient without forwarding administrator cookies", async () => {
  const { service, calls } = fixture();
  const callbackURL = "https://site.example/fr/login";
  assert.deepEqual(
    await service.sendVerification(
      { id: "employee" },
      callbackURL,
      "https://site.example/fr/reset-password?invitation=true",
    ),
    {
      status: "verified",
    },
  );
  assert.equal(calls.filter(([name]) => name === "send").length, 0);
  await service.update({
    id: "employee",
    name: "Alex",
    email: "changed@example.test",
    role: "user",
  });
  assert.deepEqual(
    await service.sendVerification(
      { id: "employee", email: "injected@example.test" },
      callbackURL,
      "https://site.example/fr/reset-password?invitation=true",
    ),
    { status: "sent" },
  );
  assert.deepEqual(calls.at(-1), [
    "send",
    { body: { email: "changed@example.test", callbackURL } },
  ]);
  const unavailable = fixture({ verificationEnabled: false });
  await unavailable.service.update({
    id: "employee",
    name: "Alex",
    email: "changed@example.test",
    role: "user",
  });
  assert.deepEqual(
    await unavailable.service.sendVerification(
      { id: "employee" },
      callbackURL,
      "https://site.example/fr/reset-password?invitation=true",
    ),
    {
      status: "unavailable",
    },
  );
  assert.equal(unavailable.calls.filter(([name]) => name === "send").length, 0);
});

await test("access changes and deletion use native auth operations with the authenticated request", async () => {
  const { service, calls, headers } = fixture();
  assert.equal((await service.setBan({ id: "employee", banned: true })).banned, true);
  assert.equal((await service.setBan({ id: "employee", banned: false })).banned, false);
  assert.deepEqual(await service.remove({ id: "employee" }), { success: true });
  for (const [index, name] of ["ban", "unban", "remove"].entries()) {
    assert.equal(calls[index][0], name);
    assert.deepEqual(calls[index][1], { headers, body: { userId: "employee" } });
  }
});

await test("auth and employees keep host configuration and server imports out of UI", async () => {
  const manifest = JSON.parse(
    await readFile(new URL("../registry/registry.json", import.meta.url), "utf8"),
  );
  for (const name of ["auth", "employees", "employees-server"]) {
    const item = manifest.items.find((item) => item.name === name);
    for (const file of item.files) {
      const source = await readFile(new URL(`../${file.path}`, import.meta.url), "utf8");
      assert.doesNotMatch(source, /from ["']varlock/);
      assert.doesNotMatch(source, /process\.env|ENV\.|SITE_NAME|SITE_LOGO/);
      if (name !== "employees-server") assert.doesNotMatch(source, /from ["'][^"']*\/server\//);
    }
  }
});

const invitationURL = "https://site.example/fr/reset-password?invitation=true";
await test("invitation delivery failures preserve the new account and expose a retryable result", async () => {
  const { service, calls } = fixture({ failInvitation: true });
  const result = await service.create({ name: "Alex", email: "alex@example.test" }, invitationURL);
  assert.equal(result.invitationSent, false);
  assert.equal(result.user.id, "employee");
  assert.equal(
    calls.some(([action]) => action === "remove"),
    false,
  );
  const unavailable = fixture({ verificationEnabled: false });
  await assert.rejects(
    () => unavailable.service.create({ name: "Alex", email: "alex@example.test" }, invitationURL),
    /not configured/,
  );
  assert.deepEqual(unavailable.calls, []);
});
await test("pending accounts receive invitations rather than verification emails", async () => {
  const { service, calls } = fixture({ employee: { mustChangePassword: true } });
  assert.deepEqual(
    await service.sendVerification(
      { id: "employee", email: "injected@example.test" },
      "https://site.example/fr/login",
      invitationURL,
    ),
    { status: "sent" },
  );
  assert.deepEqual(
    calls.filter(([action]) => action !== "get"),
    [["invite", { email: "alex@example.test", invitationURL }]],
  );
  const blocked = fixture({ employee: { banned: true, mustChangePassword: true } });
  await assert.rejects(
    () =>
      blocked.service.sendVerification(
        { id: "employee" },
        "https://site.example/fr/login",
        invitationURL,
      ),
    /disabled/,
  );
  assert.equal(
    blocked.calls.some(([action]) => action === "invite"),
    false,
  );
});

await test("derived employee fields sort the authorized directory before taking a page", async () => {
  const users = Array.from({ length: 27 }, (_, i) => ({
    id: String(i).padStart(2, "0"),
    name: String(i),
    websitePublished: i > 24,
    banned: i > 24 ? true : null,
  }));
  const { service } = fixture({
    directory: {
      contains: async () => true,
      list: async (offset, limit) => ({
        users: users.slice(offset, offset + limit),
        total: users.length,
      }),
    },
  });
  const sort = { field: "website", direction: "desc" };
  const first = await service.list({ sort });
  const last = await service.list({ offset: 25, sort });
  assert.deepEqual(
    first.users.slice(0, 2).map((user) => user.id),
    ["25", "26"],
  );
  assert.deepEqual(
    last.users.map((user) => user.id),
    ["23", "24"],
  );
  const disabled = await service.list({ status: "disabled", sort });
  assert.deepEqual(
    disabled.users.map((user) => user.id),
    ["25", "26"],
  );
  assert.equal(disabled.total, 2);
  assert.equal((await service.list({ status: "active" })).total, 25);
  assert.throws(() => service.list({ status: "unknown" }));
  assert.throws(() => service.list({ sort: { field: "unknown", direction: "desc" } }));
});
