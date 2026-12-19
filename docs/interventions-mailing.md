# Interventions–Mailing

`@forge/interventions-mailing` connects scheduled visits to Mailing. It builds a
standard calendar request or cancellation and renders its transactional email.
It adds no calendar account, worker, webhook or database. Install it separately
from `@forge/interventions`; host callbacks keep the planning UI independent.

## Host integration

1. Authorize the current user and reread the saved intervention/revision. Resolve
   permitted participants and the organizer on the server, never from browser emails.
2. Map the saved visit to `interventionCalendarSchema`: stable `uid`, title,
   location, UTC start/end, organizer, participants and an optional trusted HTTP(S)
   intervention URL. For this plugin, `interventionInvitation(saved, trustedUrl)`
   returns the reviewed saved Notes as `description`, the validated `url` and
   `recipients`; map `recipients` to `participants` and supply the host organizer.
   Pass its `sequence` separately to `interventionCalendar`, outside the event schema.
   Notes support the same 20,000-character limit as the editor. Do not map unrelated
   confidential host instructions, report notes or other private fields into the email.
3. In the host's transaction, store `interventionCalendar(event, sequence, method,
   stamp)` and the event snapshot in its outbox. Use `REQUEST` for creation/update
   and `CANCEL` for cancellation. Keep the same UID and organizer on updates and
   increase the sequence. Changing organizer requires cancellation of the old event
   before creating a new identity. For participant removal, call
   `interventionCalendar(previousWithRemovedRecipients, sequence, "CANCEL", stamp, "attendees")`
   with only removed recipients. This omits `STATUS` under [RFC 5546](https://www.rfc-editor.org/rfc/rfc5546.html#section-3.2.5).
   The default cancellation marks the whole event cancelled.
4. Render each saved delivery with `renderInterventionEmail` from `server.ts`.
   Supply its unchanged `calendarContent`, stable `notificationId`, one authorized
   `recipient`, brand, locale/time zone and optional translated `copy`.
5. Pass the result to `sendResendEmail` or the host's transport. Preserve per-recipient
   delivery state, concurrency control, retries and cancellation ordering. Do not
   retry a confirmed success or assume a timeout proves the provider rejected it.

Mailing forwards `replyTo` and attachment `contentType`; the MIME calendar method
matches the ICS method. The renderer never sends mail itself. The transport's
success means accepted by the provider, not delivered or accepted by the attendee.
An organizer receives calendar replies at `ORGANIZER`; `Reply-To` alone does not
route all calendar responses. Sending invitations also does not automatically
populate the organizer's external calendar.

The core plugin's Save action persists the visit without sending. Invitation review
and its explicit send action are separate. Scheduling never creates actual worked
time, Accounting lines or TimeTracker intervals.

## CC and BCC

Use `renderInterventionDeliveries` instead of looping over `renderInterventionEmail`
when the host supports informational copies. Pass the authorized To-only event,
`copies` as a separate list of `{email, invitation: "cc" | "bcc"}`, a unique opaque
`batchId`, method, sequence, stamp, brand and a `saveCalendar` callback. See the
[delivery test](../tests/interventions-mailing.test.mjs) for a complete example.

```ts
// On the server, after checking permissions and the reviewed revision.
const snapshot = interventionMailing(saved, organizer, trustedUrl);
const messages = await renderInterventionDeliveries({
  ...snapshot,
  method: "REQUEST",
  stamp,
  batchId,
  brand,
  saveCalendar,
});
```

Pass the reviewed snapshot for updates and the last delivered snapshot with a
higher sequence for a full cancellation. In the host preview, use
`personalInterventionCalendar(snapshot.event, snapshot.sequence, new Date())`
for the download. Never give the client the server's capability store.

- Send each returned message individually. CC addresses appear in the body of
  every message. Using the transport CC header on each invitation would send
  duplicates and give CC recipients somebody else's RSVP attachment.
- Each BCC receives a separate message with only their own destination and
  organizer Reply-To. No BCC list is rendered. With BCC the connector also
  drops the intervention URL. Keep recipient data out of free text, logs,
  tracking and public pages. Restrict the full roster to authorized managers.
- REQUEST covers initial sends and updates. Each copy gets an import button
  and a plain-text link. The personal file has its own stable UID, no RSVP,
  addresses, attendee list or visit URL. Import is manual. CANCEL sends copies
  a notice without a download. Removing an address from To still requires an
  individual attendee cancellation before changing its role. Historical messages
  cannot be recalled. Never combine removed recipients into a new shared list.
- Store `saveCalendar({id, content})` under a unique, random, expiring capability
  per delivery. Return an absolute HTTPS URL without recipient data. The ID is
  for idempotency only, never an access token. Resolve and check the capability
  on each download, then return `interventionCalendarDownload(content)`. Revoke
  old links on changes, removal and cancellation. Disable click tracking.
  A forwarded URL grants access until revoked or expired.
- Freeze the messages, links and delivery IDs together in the host outbox.
  Retry saved messages individually. Use a new batch ID for a new action.
  Translate copy mail using `copyLabels`, including the import action.

## Compatibility and real-client acceptance

Verify real clients separately from the source checks. Use
controlled recipient accounts and an accessible organizer mailbox. Record exact
client versions, screenshots and original `.eml` files; use no customer recipients.
Test Outlook web/new desktop/classic where used, Gmail + Google Calendar, and
Apple Mail/Calendar plus iCloud web independently. On a Galaxy, record the
calendar account and verify Samsung Calendar after sync as well as the mail app.
For [Outlook](https://learn.microsoft.com/en-us/openspecs/exchange_standards/ms-stanxical/244e02e6-c280-4b45-95bf-a17dfed2b7db),
check where the provider placed `text/calendar` in the received MIME message.
An attachment alone may offer import without response buttons.

- Save without sending: no message and no external calendar event.
- Send and accept/refuse/tentatively accept separate invitations; verify time,
  location, intervention link, organizer reply and one event only.
- Reschedule with the same UID and a newer sequence; verify no duplicate.
- Remove one participant, then cancel: only intended attendees receive each change.
- Replay a technical retry, accents/long names and a DST transition; verify the
  original message's MIME method and the event's UTC duration.

An unknown sender may require a Google user to accept/add an event before it
appears. iCloud users can choose email or in-app invitation notifications. An ICS
attachment inside `multipart/mixed` is valid; first inspect a failing received MIME
message before adding another mail transport.

### Delivery and responses

`email.sent` is provider acceptance. `email.delivered` is acceptance by the
recipient's mail server. `email.received` is an incoming email at Resend, not an
acknowledgment from the attendee. Delivered/bounced tracking needs a stored provider
ID and signed webhook. Accepted/declined/tentative needs an organizer mailbox or
forwarding plus a validated `METHOD:REPLY` parser, UID/attendee/sequence matching,
deduplication and stale-reply handling. Neither is implemented by this connector.
Open tracking is not proof of reading. Resend idempotency lasts 24 hours; the host
must keep its durable delivery history beyond that period.

Sources checked 11 December 2026:

- [RFC 6047 — MIME and calendar addresses](https://www.rfc-editor.org/rfc/rfc6047.html)
- [RFC 5546 — scheduling replies](https://www.rfc-editor.org/rfc/rfc5546.html#section-3.2.3)
- [Microsoft METHOD handling](https://learn.microsoft.com/en-us/openspecs/exchange_server_protocols/ms-oxcical/7befe35d-0652-447f-a780-d5fd5b879d38)
- [Google invitations via email](https://developers.google.com/workspace/calendar/api/concepts/inviting-attendees-to-events)
- [Apple invitation reception](https://support.apple.com/en-euro/guide/icloud/mm6b1a8534/icloud)
- [Resend webhook events](https://resend.com/docs/webhooks/event-types) and [idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys)
- [Apple Mail Privacy Protection](https://www.apple.com/legal/privacy/data/en/mail-privacy-protection/)

`tests/interventions-mailing.test.mjs` exercises encoding, input rejection,
confidentiality, frozen attachment bytes and the transport boundary with a fake
provider. No real mail is sent by the tests or showroom.

## Manual calendar updates

Inline saves never send email. Pass the last sent public fields in `lastInvitation` for change detection and removed-recipient review. Use `onInvite` for confirmed changes and `onResend` only for explicit repeats. Private fields stay out of the comparison.

For new UIDs use the human organizer and exclude that address from guest deliveries. Preserve any existing calendarOrganizerEmail for the lifetime of its UID. Send the organizer one personal file with interventionCalendar(event, sequence, "REQUEST", stamp, "copy") and MIME text/calendar without a method. Later updates and removal notices for that organizer are plain text. Guest updates keep the UID and increment the sequence. Cancel the old event before changing organizer. Copy imports are manual and RSVP notifications depend on the calendar provider.

### Gmail RSVP limitation

In a two-account Gmail test on 2026-12-18, the guest selected Yes after an
organizer change. The new organizer received the personal copy but saw no
response notification. The invitation named the new organizer and requested
an RSVP. The personal copy contained no attendees. The test did not establish
whether Google sent or filtered a reply.

Treat participation as unknown until confirmed separately. For attendance
that matters, ask the guest to confirm directly with the organizer. To retest,
check the organizer's response notification settings and all mail including
spam, then compare with an invitation created in Google Calendar itself.
