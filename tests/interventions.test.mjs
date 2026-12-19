import assert from "node:assert/strict";
import test from "node:test";

import {
  interventionDraftSchema,
  invitationChanges,
  interventionInvitation,
  interventionMailing,
  reviseIntervention,
} from "../registry/components/plugins/interventions/model.ts";
const draft = {
  title: "Visit",
  location: "Workshop",
  startsAt: "2026-12-14T08:00:00.000Z",
  endsAt: "2026-12-14T10:00:00.000Z",
  participants: [
    {
      id: "10000000-0000-4000-8000-000000000001",
      name: "Alex",
      email: "alex@example.test",
    },
  ],
  notes: "Bring safety equipment.\nMeet at the workshop entrance.",
};
const record = { ...draft, id: "20000000-0000-4000-8000-000000000001", revision: 1 };
await test("interventions validate planning without recording performed work", () => {
  assert.equal("minutes" in interventionDraftSchema.parse(draft).participants[0], false);
  for (const invalid of [
    { ...draft, endsAt: draft.startsAt },
    { ...draft, startsAt: "2026-12-14T08:00:00.500Z", endsAt: "2026-12-14T08:00:00Z" },
    { ...draft, startsAt: "invalid" },
    { ...draft, participants: [...draft.participants, ...draft.participants] },
    { ...draft, participants: [{ ...draft.participants[0], minutes: -2 }] },
    { ...draft, title: " " },
    { ...draft, projectId: "untrusted-scope" },
  ])
    assert.equal(interventionDraftSchema.safeParse(invalid).success, false);
});
await test("an on-site contact is saved separately and never enters the invitation", () => {
  const siteContact = { name: "Robin Lee", phone: "+41 21 555 01 02", email: "robin@example.test" };
  const revised = reviseIntervention(record, { ...draft, siteContact }, 1);
  assert.deepEqual(revised.siteContact, siteContact);
  assert.deepEqual(
    interventionInvitation(revised),
    interventionInvitation({ ...record, revision: 2 }),
  );
  assert.throws(() => interventionInvitation({ ...revised, participants: [] }), /missing/);
  for (const phone of [undefined, "", "  "]) {
    const contact = { name: siteContact.name, email: siteContact.email, phone };
    const visit = reviseIntervention(record, { ...draft, siteContact: contact }, 1);
    assert.equal(visit.siteContact.email, siteContact.email);
    assert.ok(!visit.siteContact.phone);
    assert.deepEqual(interventionInvitation(visit), interventionInvitation(revised));
  }
  for (const invalid of [
    { name: " " },
    { phone: "abc" },
    { phone: "()" },
    { email: "invalid" },
    { id: "employee" },
  ]) {
    assert.equal(
      interventionDraftSchema.safeParse({ ...draft, siteContact: { ...siteContact, ...invalid } })
        .success,
      false,
    );
  }
  assert.equal(reviseIntervention(revised, { ...draft, siteContact: null }, 2).siteContact, null);
});

await test("revision checks prevent overwriting a concurrent change and keep record identity", () => {
  assert.throws(() => reviseIntervention(record, draft, 0), /conflict/);
  const revised = reviseIntervention(record, { ...draft, notes: "Updated" }, 1);
  assert.equal(revised.id, record.id);
  assert.equal(revised.revision, 2);
  assert.equal(record.notes, draft.notes);
});
await test("calendar invitations include the exact saved notes and host link without unrelated private fields", () => {
  const url = "https://example.test/interventions/visit?view=detail";
  const invite = interventionInvitation(
    { ...record, instructions: "Private host instructions", reportNotes: "Confidential report" },
    url,
  );
  assert.equal(invite.recipients[0].email, "alex@example.test");
  assert.equal(invite.description, record.notes);
  assert.equal(invite.url, url);
  assert.equal("notes" in invite, false);
  assert.equal("instructions" in invite, false);
  assert.equal("reportNotes" in invite, false);
  assert.equal("minutes" in invite.recipients[0], false);
  const next = interventionInvitation(
    reviseIntervention(record, { ...draft, title: "Replanned visit" }, 1),
  );
  assert.equal(next.uid, invite.uid);
  assert.equal(next.sequence, 2);
  assert.equal(next.url, undefined);
  assert.throws(() => interventionInvitation({ ...record, participants: [] }), /missing/);
  assert.throws(
    () =>
      interventionInvitation({
        ...record,
        participants: [{ ...draft.participants[0], email: "" }],
      }),
    /missing/,
  );
  assert.throws(
    () =>
      interventionInvitation({
        ...record,
        participants: [
          ...draft.participants,
          {
            ...draft.participants[0],
            id: "10000000-0000-4000-8000-000000000002",
            email: "ALEX@example.test",
          },
        ],
      }),
    /duplicate/,
  );
});

await test("calendar invitation links must be bounded, absolute HTTP(S) URLs without credentials or controls", () => {
  for (const url of [
    "",
    "/interventions/visit",
    "//example.test/interventions/visit",
    "https:example.test/interventions/visit",
    "javascript:alert(1)",
    "data:text/plain,private",
    "file:///interventions/visit",
    "https://secret:password@example.test/interventions/visit",
    "https://example.test/\r\nBAD:value",
    "https://example.test/unsafe\u007f",
    " https://example.test/interventions/visit",
    "https://example.test/" + "a".repeat(2049),
  ])
    assert.throws(() => interventionInvitation(record, url));
  const longestUrl = "https://example.test/".padEnd(2048, "a");
  assert.equal(interventionInvitation(record, longestUrl).url, longestUrl);
  assert.equal(
    interventionInvitation({ ...record, notes: " " + "a".repeat(19998) + "\n" }).description.length,
    20000,
  );
  assert.equal(
    interventionInvitation(record, "http://localhost:3000/interventions/visit").url,
    "http://localhost:3000/interventions/visit",
  );
});

await test("participant identifiers remain host-owned", () => {
  const input = {
    title: "Visit",
    location: "",
    startsAt: "2026-12-14T08:00:00Z",
    endsAt: "2026-12-14T09:00:00Z",
    notes: "",
    participants: [{ id: "employee_external_1", name: "Employee", email: "person@example.test" }],
  };
  assert.equal(interventionDraftSchema.parse(input).participants[0].id, "employee_external_1");
});

await test("guests need a unique valid address and only their contact details reach the invitation", () => {
  const guest = { id: "host-guest-1", external: true, name: "Jo Lee", email: "jo@example.test" };
  const withGuest = { ...record, participants: [...draft.participants, guest] };
  assert.deepEqual(interventionInvitation(withGuest).recipients[1], {
    name: guest.name,
    email: guest.email,
  });
  for (const email of ["", "not-an-address", "ALEX@EXAMPLE.TEST"]) {
    assert.throws(() =>
      interventionInvitation({
        ...record,
        participants: [{ ...guest, email }, ...draft.participants],
      }),
    );
  }
  assert.throws(
    () =>
      interventionInvitation({ ...withGuest, participants: [guest, { ...guest, id: "other" }] }),
    /duplicate/,
  );
  assert.throws(() =>
    interventionInvitation({ ...record, participants: [{ ...guest, name: "  " }] }),
  );
});

await test("only one employee can be the lead and that role stays private", () => {
  const lead = { ...draft.participants[0], lead: true };
  const next = { ...draft, participants: [lead] };
  assert.ok(interventionDraftSchema.safeParse(next).success);
  assert.equal(
    interventionDraftSchema.safeParse({ ...draft, participants: [{ ...lead, external: true }] })
      .success,
    false,
  );
  assert.equal(
    interventionDraftSchema.safeParse({
      ...draft,
      participants: [lead, { ...lead, id: "other", email: "other@example.test" }],
    }).success,
    false,
  );
  assert.equal(
    "lead" in interventionInvitation({ ...next, id: "visit", revision: 1 }).recipients[0],
    false,
  );
});

await test("excluded contacts never enter email or calendar recipients and removal is reviewed", () => {
  const contact = {
    id: "desk",
    name: "Reception",
    phone: "+41 21 555 01 02",
    email: "",
    external: true,
    contact: true,
    invitation: "none",
  };
  const visit = { ...record, participants: [...draft.participants, contact] };
  assert.deepEqual(
    interventionInvitation(visit).recipients,
    interventionInvitation(record).recipients,
  );
  assert.equal(invitationChanges(visit, record).changed, false);
  const excluded = { ...record, participants: [{ ...draft.participants[0], invitation: "none" }] };
  assert.throws(() => interventionInvitation(excluded), /missing/);
  assert.deepEqual(invitationChanges(excluded, record).removed, record.participants);
  assert.deepEqual(interventionInvitation(excluded, undefined, true).recipients, []);
});

await test("copy choices persist but are absent from shared recipients and calendar comparisons", () => {
  const copies = ["cc", "bcc"].map((invitation) => ({
    id: invitation,
    name: invitation,
    email: invitation + "@example.test",
    invitation,
  }));
  const visit = { ...record, participants: [...record.participants, ...copies] };
  assert.deepEqual(interventionInvitation(visit), interventionInvitation(record));
  assert.equal(invitationChanges(visit, record).changed, false);
  assert.equal(invitationChanges(visit, record, true).changed, true);
  const org = { name: "Taylor", email: "org@example.test" };
  const batch = interventionMailing(visit, org, "https://example.test/visit");
  assert.equal(batch.event.url, undefined);
  assert.deepEqual(batch.event.participants, interventionInvitation(record).recipients);
  assert.deepEqual(
    batch.copies,
    copies.map(({ email, invitation }) => ({ email, invitation })),
  );
  assert.equal(
    interventionMailing({ ...visit, participants: copies }, org).event.participants.length,
    0,
  );
  assert.throws(() => interventionMailing(visit, copies[1]), /duplicate/);
  assert.throws(
    () =>
      interventionInvitation({
        ...visit,
        participants: [
          ...visit.participants,
          { id: "dup", name: "Duplicate", email: copies[1].email },
        ],
      }),
    /duplicate/,
  );
});
