import "../drive-storage/register.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { drizzle } from "drizzle-orm/libsql";
const { createInterventionsService } =
  await import("../../registry/components/plugins/interventions/server/service.server.ts");
import { initializeStorage, sqliteFixture } from "./migrations.mjs";
await test("intervention storage authorizes actors, resolves participants and rejects competing writes", async (t) => {
  const pool = await sqliteFixture(t);
  await initializeStorage(pool);
  const person = { id: randomUUID(), name: "Actual employee", email: "employee@example.test" };
  const options = {
    db: drizzle({ client: pool.client }),
    authorize: async (actor) => actor === "admin",
    people: async (_actor, _tx, ids) => (ids.includes(person.id) ? [person] : []),
  };
  const service = createInterventionsService(options);
  const draft = {
    title: "Planned visit",
    location: "Workshop",
    startsAt: "2026-12-14T08:00:00Z",
    endsAt: "2026-12-14T10:00:00Z",
    notes: "Private",
    participants: [{ ...person, lead: true, name: "Forged name", email: "wrong@example.test" }],
  };
  await assert.rejects(() => service.create("employee", draft), /FORBIDDEN/);
  const saved = await service.create("admin", draft);
  assert.equal(saved.participants[0].name, person.name);
  assert.equal(saved.participants[0].email, person.email);
  assert.equal(saved.revision, 1);
  assert.equal((await service.get("admin", saved.id)).participants[0].lead, true);
  const siteContact = { name: "Robin Lee", email: "robin@example.test" };
  const visit = await service.create("admin", { ...draft, siteContact });
  assert.deepEqual((await service.get("admin", visit.id)).siteContact, siteContact);
  assert.deepEqual((await service.save("admin", visit.id, 1, draft)).siteContact, siteContact);
  await service.save("admin", visit.id, 2, { ...draft, siteContact: null });
  assert.equal((await service.get("admin", visit.id)).siteContact, null);
  await service.save("admin", visit.id, 3, { ...draft, participants: [person] });
  assert.equal((await service.get("admin", visit.id)).participants[0].lead, undefined);
  const guest = { id: randomUUID(), external: true, name: "Jo", email: "jo@example.test" };
  const mixed = { ...draft, participants: [...draft.participants, guest] };
  await assert.rejects(() => service.create("admin", mixed), /FORBIDDEN/);
  const guestsAllowed = createInterventionsService({
    ...options,
    people: async (actor, tx, ids, guests) => {
      assert.deepEqual(ids, [person.id]);
      return [
        ...(await options.people(actor, tx, ids)),
        ...guests.filter((g) => g.id === guest.id),
      ];
    },
  });
  const details = await guestsAllowed.create("admin", {
    ...draft,
    participants: [
      { ...person, phone: "+41 21 555 01 02", contact: true, invitation: "none" },
      { ...guest, customerId: "authorized-customer" },
    ],
  });
  const stored = await guestsAllowed.get("admin", details.id);
  assert.equal(stored.participants[0].contact, true);
  assert.equal(stored.participants[0].phone, "+41 21 555 01 02");
  assert.equal(stored.participants[0].invitation, "none");
  assert.equal(stored.participants[1].customerId, "authorized-customer");
  const withGuest = await guestsAllowed.create("admin", mixed);
  assert.deepEqual((await guestsAllowed.get("admin", withGuest.id)).participants, [
    { ...person, lead: true },
    guest,
  ]);
  await assert.rejects(
    () =>
      guestsAllowed.save("admin", withGuest.id, 1, {
        ...mixed,
        participants: [...draft.participants, { ...guest, email: person.email.toUpperCase() }],
      }),
    /duplicate/,
  );
  await assert.rejects(
    () =>
      guestsAllowed.save("admin", withGuest.id, 1, {
        ...mixed,
        participants: [...draft.participants, { ...guest, id: randomUUID() }],
      }),
    /FORBIDDEN/,
  );
  assert.equal((await guestsAllowed.save("admin", withGuest.id, 1, draft)).participants.length, 1);
  assert.equal((await service.list("admin", { search: "visit", pageSize: 1 })).items.length, 1);
  await assert.rejects(() => service.get("employee", saved.id), /FORBIDDEN/);
  const outcomes = await Promise.allSettled([
    service.save("admin", saved.id, 1, { ...draft, title: "A" }),
    service.save("admin", saved.id, 1, { ...draft, title: "B" }),
  ]);
  assert.equal(outcomes.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal((await service.get("admin", saved.id)).revision, 2);
  await assert.rejects(
    () =>
      service.save("admin", saved.id, 2, {
        ...draft,
        participants: [{ ...person, id: randomUUID() }],
      }),
    /FORBIDDEN/,
  );
  assert.equal((await service.get("admin", saved.id)).revision, 2);
});
