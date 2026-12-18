import assert from "node:assert/strict";
import test from "node:test";

import { createServer } from "vite";

import {
  interventionCalendar,
  calendarSender,
} from "../registry/components/connectors/interventions-mailing/calendar.ts";
import {
  interventionInvitation,
  invitationChanges,
} from "../registry/components/plugins/interventions/model.ts";
const event = {
  uid: "visit-123@example.test",
  title: "Visit, café; inspection",
  location: "Riverside 12",
  startsAt: "2026-10-25T00:30:00Z",
  endsAt: "2026-10-25T02:30:00Z",
  organizer: { name: 'Alex "Example"', email: "organizer@example.test" },
  participants: [{ name: "Camille", email: "camille@example.test" }],
  url: "https://example.test/interventions/123",
  description: "Bring safety equipment.\nMeet at the workshop entrance.",
};
const stamp = new Date("2026-10-24T12:00:00Z");
await test("intervention invitations preserve scheduling identity, UTC time, UTF-8 folding and cancellations", () => {
  const first = interventionCalendar(event, 1, "REQUEST", stamp);
  assert.match(first, /METHOD:REQUEST\r\n/);
  assert.match(first, /DTSTART:20261025T003000Z/);
  assert.match(first, /DTEND:20261025T023000Z/);
  assert.match(first, /SUMMARY:Visit\\, café\\; inspection/);
  assert.match(
    first.replace(/\r\n /g, ""),
    /DESCRIPTION:Bring safety equipment\.\\nMeet at the workshop entrance\.\\nhttps:\/\/example\.test\/interventions\/123\r\n/,
  );
  assert.match(first, /URL:https:\/\/example\.test\/interventions\/123\r\n/);
  assert.match(first.replace(/\r\n /g, ""), /RSVP=TRUE:mailto:camille@example.test/);
  const cancel = interventionCalendar({ ...event, title: "É".repeat(195) }, 2, "CANCEL", stamp);
  assert.match(cancel, /UID:visit-123@example.test\r\nSEQUENCE:2/);
  assert.match(cancel, /STATUS:CANCELLED/);
  const removal = interventionCalendar(event, 2, "CANCEL", stamp, "attendees");
  assert.match(removal, /METHOD:CANCEL\r\n/);
  assert.match(removal, /UID:visit-123@example.test\r\nSEQUENCE:2/);
  assert.doesNotMatch(removal, /STATUS:|RSVP=TRUE/);
  assert.throws(
    () => interventionCalendar(event, 2, "REQUEST", stamp, "attendees"),
    /scope_invalid/,
  );
  const escaped = interventionCalendar(
    { ...event, uid: "a,b;c\\n@example.test" },
    1,
    "REQUEST",
    stamp,
  );
  assert.ok(escaped.includes("UID:a\\,b\\;c\\\\n@example.test\r\n"));
  assert.doesNotMatch(cancel, /RSVP=TRUE/);
  for (const line of cancel.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75);
  assert.match(cancel.replace(/\r\n /g, ""), new RegExp("SUMMARY:" + "É".repeat(195)));
  for (const invalid of [
    { ...event, uid: "x\r\nATTENDEE:mailto:injected@example.test" },
    { ...event, url: "https://example.test/\r\nBAD:value" },
    { ...event, url: "javascript:alert(1)" },
    { ...event, url: "https:example.test/interventions/123" },
    { ...event, url: "https://example.test/" + "a".repeat(2049) },
    { ...event, url: "https://secret:password@example.test/" },
    { ...event, notes: "Unprojected host notes" },
    { ...event, instructions: "Confidential instructions" },
    { ...event, reportNotes: "Confidential report" },
    { ...event, description: "a".repeat(20001) },
    { ...event, endsAt: event.startsAt },
    { ...event, participants: [...event.participants, ...event.participants] },
  ])
    assert.throws(() => interventionCalendar(invalid, 1, "REQUEST", stamp));
  assert.throws(() => interventionCalendar(event, -1, "REQUEST", stamp));
});
await test("the saved invitation projection maps to Mailing without truncating notes", () => {
  const notes = "Saved notes\n".padEnd(20000, "é");
  const { recipients, sequence, ...snapshot } = interventionInvitation(
    {
      id: "visit-123",
      revision: 4,
      title: event.title,
      location: event.location,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      participants: event.participants.map((person, index) => ({
        ...person,
        id: `person-${index}`,
        external: true,
      })),
      notes,
      instructions: "Unrelated confidential instructions",
      siteContact: { name: "Robin Lee", phone: "+41 21 555 01 02", email: "robin@example.test" },
    },
    event.url,
  );
  const calendar = interventionCalendar(
    { ...snapshot, organizer: event.organizer, participants: recipients },
    sequence,
    "REQUEST",
    stamp,
  ).replace(/\r\n /g, "");
  assert.ok(calendar.includes(`DESCRIPTION:${notes.replace(/\n/g, "\\n")}\\n${event.url}\r\n`));
  assert.doesNotMatch(calendar, /confidential instructions|Robin Lee|555 01 02|robin@example/);
  assert.match(calendar, /RSVP=TRUE:mailto:camille@example.test/);
});
await test("mailing uses the frozen calendar and organizer reply address without sending", async (t) => {
  const vite = await createServer({
    configFile: false,
    resolve: { tsconfigPaths: true },
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  t.after(() => vite.close());
  const { renderInterventionEmail } = await vite.ssrLoadModule(
    "/registry/components/connectors/interventions-mailing/server.ts",
  );
  const options = {
    event,
    method: "REQUEST",
    calendarContent: interventionCalendar(event, 1, "REQUEST", stamp),
    notificationId: "delivery-123",
    recipient: "camille@example.test",
    brand: { name: "Example" },
  };
  const mail = await renderInterventionEmail(options);
  assert.equal(mail.replyTo, event.organizer.email);
  const removal = await renderInterventionEmail({
    ...options,
    method: "CANCEL",
    calendarContent: interventionCalendar(event, 2, "CANCEL", stamp, "attendees"),
  });
  assert.match(removal.text, /Your invitation has been cancelled/);
  assert.equal(mail.id, "delivery-123");
  assert.match(mail.text, /Riverside 12/);
  assert.match(mail.text, /Bring safety equipment/);
  assert.ok(mail.text.includes(event.url));
  assert.equal(mail.html, undefined);
  assert.equal(mail.attachments[0].contentType, "text/calendar; charset=utf-8; method=REQUEST");
  assert.equal(new TextDecoder().decode(mail.attachments[0].content), options.calendarContent);
  await assert.rejects(
    () => renderInterventionEmail({ ...options, method: "CANCEL" }),
    /method_mismatch/,
  );
  await assert.rejects(
    () => renderInterventionEmail({ ...options, recipient: "stranger@example.test" }),
    /delivery_invalid/,
  );
  const { sendResendEmail } = await vite.ssrLoadModule(
    "/registry/components/plugins/mailing/resend.server.ts",
  );
  const calls = [];
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = async (_url, request) => {
    calls.push(JSON.parse(request.body));
    return new Response("{}", { status: 200 });
  };
  await sendResendEmail({ apiKey: "fixture", from: "Example <from@example.test>" }, mail);
  assert.equal(calls[0].reply_to, event.organizer.email);
  assert.equal(calls[0].attachments[0].content_type, mail.attachments[0].contentType);
});

await test("mail sender resolves a self-invite without changing UID on updates", () => {
  const organizer = event.participants[0];
  const calendarOrganizerEmail = calendarSender(
    organizer.email,
    event.participants,
    "Example <sender@example.test>",
  );
  assert.equal(calendarOrganizerEmail, "sender@example.test");
  assert.equal(
    calendarSender(event.organizer.email, event.participants, "sender@example.test"),
    undefined,
  );
  assert.throws(() => calendarSender(organizer.email, event.participants, organizer.email));
  for (const [i, method] of ["REQUEST", "REQUEST", "CANCEL"].entries()) {
    const ics = interventionCalendar(
      { ...event, organizer, calendarOrganizerEmail },
      i,
      method,
      stamp,
    );
    assert.match(ics, /ORGANIZER.*mailto:sender@example.test/);
    assert.ok(ics.includes("UID:" + event.uid));
    assert.ok(ics.includes("SEQUENCE:" + i));
  }
});
await test("public changes, including the last removal, require manual review", () => {
  assert.equal(
    invitationChanges({ ...event, instructions: "private", revision: 3 }, event).changed,
    false,
  );
  assert.equal(invitationChanges({ ...event, notes: "New" }, event).changed, true);
  assert.deepEqual(invitationChanges({ ...event, participants: [] }, event), {
    changed: true,
    removed: event.participants,
  });
});

await test("the organizer has a personal file and never receives a guest request from themselves", () => {
  const shared = {
    ...event,
    participants: [
      ...event.participants,
      { ...event.organizer, email: event.organizer.email.toUpperCase() },
    ],
  };
  const copy = interventionCalendar(shared, 3, "REQUEST", stamp, "copy");
  assert.doesNotMatch(copy, /\r\n(?:METHOD|ORGANIZER|ATTENDEE)[:;]/);
  assert.ok(copy.includes("UID:" + event.uid));
  assert.throws(() => interventionCalendar(shared, 4, "CANCEL", stamp, "copy"));
  const request = interventionCalendar(shared, 4, "REQUEST", stamp).replace(/\r\n /g, "");
  assert.match(request, /ORGANIZER.*mailto:organizer@example.test/);
  assert.match(request, /ATTENDEE.*mailto:camille@example.test/);
  assert.doesNotMatch(request, /ATTENDEE.*mailto:organizer@example.test/i);
});
