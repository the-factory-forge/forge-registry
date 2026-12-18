# Interventions

`@forge/interventions` supplies a directory and editor for scheduled field visits:
location, optional on-site contact, dates, participants, notes and invitation review.
Use it for a technician visit, inspection or on-site appointment. Reservations remains
the choice for bookable resources, availability and approval policies.

The directory and the inline form share one panel width. The return link, page title and actions sit above the form panel in both create and edit views. Set any narrower
layout on the host wrapper around both views. The title and right-hand
chevron open the same visit.

## Install and integrate

Install `@forge/interventions` through the configured namespace. Its entrypoint exports
`InterventionsList`, `InterventionDetail`, `InterventionEditor`, schemas and revision helpers.

- Supply authorized records and `people` from your host. Names and emails are display
  snapshots; the server must resolve permitted people again. Do not trust browser IDs.
- Persist `InterventionDraft` with a host-generated UUID and revision 1. Updates call
  `reviseIntervention(current, input, expectedRevision)` inside the same authorized,
  locked transaction as the write. The helper validates content and rejects stale edits;
  it does not authorize access or provide persistence.
- `startsAt` and `endsAt` are UTC ISO strings; the editor displays the browser's local
  timezone. Start and End use vertically aligned date/time rows and 24-hour times.
  During creation, changing Start proposes End one hour later until staff change
  End themselves. Existing interventions retain their saved End. No performed minutes are recorded here. Changing the scheduled duration never rewrites work history.
- Await successful persistence and host-cache updates before resolving `onSave`.
  Rejections preserve the draft. Remount the editor when its record, tenant or permission
  context changes. Do not remount on a mere revision refresh and erase unsaved work.
- Hosts own routing, access checks, bounded loading, URL state and migrations.
  Supply `onCreatedForReview` only when invitations are installed. **Create** and
  Enter always save without sending. The adjacent menu offers **Create & preview
  invitation** once participants have email addresses. This callback receives the
  saved record instead of `onSaved`. Open its detail with `initialInvitationReview`
  once. Only the review's send action calls `onInvite`. Cancelling the preview
  leaves the intervention saved.

  `InterventionsList` uses the shared DataTable and renders the supplied page; it does not fetch all records. Search, sorting and pagination are controlled by the host and bound to URL state. Opening a row shows the detail. Supply `onSave` and `people` for inline editing. **Edit** reveals all fields. Selecting a value opens the same form and focuses that field. Creation uses the same structure. Title, dates, location, participants and notes retain the same order. Save and Cancel return to the same detail without route changes. Save does not invite participants. `onEdit` remains available for hosts with a separate editor.

## Starting a visit from a project

Pass the authorized site address to `InterventionEditor` as `initialLocation`.
The form reads it once for a new visit. Staff can change or clear it. Editing
an existing record always uses that visit's saved location, even when empty.
The host chooses whether a customer's address is a suitable fallback. Keep
billing addresses and internal instructions out of participant-facing fields.

```tsx
<InterventionEditor
  key={project.id}
  initialLocation={project.siteAddress ?? customerAddress}
  people={employees}
  createGuestId={() => crypto.randomUUID()}
  onSave={saveVisit}
  onBack={backToProject}
/>
```

Here `project.siteAddress` is a host field. The standalone Projects record has
an owner ID and no site-address field. A formatted string is enough for this
prefill. There is no background sync or Projects dependency.

## Participant roles

Choose Lead or Employee from an employee badge, then save. A new lead
replaces the previous one. Guests and read-only views have static badges.
The optional `lead: true` flag lives in the existing participants JSON. The
storage companion applies it after directory resolution. It grants no permissions
and is omitted from invitations. Hosts own any further assignment rules.

## On-site contact

Use **Add on-site contact** under **Location** for the person meeting the team at
the address. Enter a name. Phone and email are optional. Select the name
to edit the contact or the number to call. Removing a contact only changes the
visit after saving.

The host can pass `initialSiteContact={{ name, phone, email }}` on creation.
Like `initialLocation`, this is a snapshot. Changes never update the project.
Only supply details the current viewer may read. The contact creates no account
or participant, does not enable sending, and is omitted from invitation emails
and calendar files. To invite that person, add them separately to Participants.

When adopting the storage companion, include the nullable `site_contact` SQLite text (JSON)
column in the host migration. Existing visits need no backfill. Send `null` to
clear a contact. Omitting the field on update preserves the saved value.

## Employees and guests

Open **Add participant** beside **Participants** to search available employees by
name or email. The [employee picker](./employees.md#selecting-an-employee) shows avatars and the number of matching employees. It excludes employees already on the visit. Select an employee to add them to the draft. When the host accepts
guests, choose **External guest**, enter their name and email and select **Add participant**.
Closing the dialog without adding anyone leaves the draft unchanged. Employees
appear before guests in the directory, the form and the preview.

- Pass permitted employees through `people`. Supply `createGuestId` to both the editor
  and the detail when the host accepts guests. Return a stable unique ID for each new row.
  Guest details stay editable inline on this visit. Adding a guest creates no account.
- To enable **Select customer**, pass `customers` and `createGuestId` to both views.
  Supply authorized contacts with `id`, display `name` and `email`. Search covers only
  the supplied contacts. The picker excludes addresses already on the visit.
  Selection copies the name and email into an editable guest with a new guest ID.
  It retains no customer ID and never updates the customer record.
- Guest rows include `external: true`. A guest must have a name and a valid email
  distinct from every other invitee's email, ignoring case. Employee records with
  no email can be saved for planning but block invitations.
- The host must authorize guests again before saving and sending. The shared
  calendar attachment includes all attendee addresses and the saved notes.
  Show the trusted intervention link only when appropriate for the recipients.
  Opening the link must still require authorized access.

## Storage and navigation

Install `@forge/interventions-storage` for the optional Drizzle schema and
`createInterventionsService`. Export `interventions` from the host schema and generate
a reviewed migration. Supply the host database, a fresh authorization check and a
`people` resolver inside the transaction. The service supplies bounded directory
reads and revision-checked writes. Saving never sends invitations.

`people(actor, tx, employeeIds, guests)` must resolve authorized employee records
from the directory and return them together with the approved guest rows.
Treat incoming guest IDs and details as untrusted. Check guest permissions and IDs
in the host scope. The service rejects missing or substituted identities, changed
participant kinds and duplicate addresses after resolution. An employee-only resolver
that ignores the fourth argument continues to reject guests. Both kinds use the
existing participants JSON column.

Wire `onNavigationStateChange` and `blockedNavigation` to the host router, as in
other Registry editors. The shared leave dialog protects history navigation; native
unload is guarded too. Resolve `onSave` after persistence/cache updates and navigate
from `onSaved`, after the editor clears its navigation guard.

## Invitations

Pass an optional `organizer` with name and email to display the organizer beside the invitation heading. Delivery status belongs to each participant.

Providing `onInvite(id, expectedRevision)` installs invitation review. **Preview email**
lists recipients first, followed by the saved visit, notes, optional link and calendar
attachment. The preview sends nothing. Save or cancel edits before opening it.
When delivery is unavailable, pass a localized `sendDisabledReason` without `onInvite` to keep review available and explain the disabled send button. Omitting both hides invitation controls. Review uses saved data and requires a
unique email for every participant. The saved Notes are shown in the review and shared
in the email and calendar description; use them for information participants should receive.
Unrelated confidential host fields and recorded minutes are excluded.

Supply `getInterventionUrl(saved)` to show an optional host-owned detail link in the
review. It must return a trusted absolute HTTP(S) URL of at most 2048 characters,
without embedded credentials or control characters. The core does not infer a host
route, and the link does not grant access to the record.

The server must reread and authorize the intervention, check the expected revision,
resolve allowed recipients and its organizer, then use
`interventionInvitation(saved, trustedInterventionUrl)` to build the reviewed calendar
content. It returns the exact saved notes as `description` and the validated link as
`url`; derive the same link on the server rather than trusting a browser value. Preserve
the saved revision so an intervening edit requires a new review. Keep a stable calendar UID, monotonic sequence
and delivery receipts. A retry must not blindly duplicate a successful delivery.
Use the host's outbox/provider idempotency and recover partial deliveries before
resending. Date changes must update the same calendar event. Host cancellation must
notify previously invited recipients before removing the event.

The separately installable [Interventions–Mailing connector](interventions-mailing.md)
encodes ICS requests/cancellations and renders email with Mailing. The host retains
organizer selection, permission checks and its durable delivery queue. External
responses require a separate inbound channel; no RSVP tracking is claimed.
Supply `deliveries` from authorized, durable host records to display each participant's
email status. Each receipt includes the participant ID, email, intervention revision
and `not-sent`, `pending`, `sent`, `delivered` or `failed` status. Omitted receipts
mean tracking is unavailable, not that no email was sent. Receipts for another
revision are labelled **Previous version**; changing an address does not inherit
its old delivery status. `sent` means provider acceptance, `delivered` means the
recipient's mail server accepted the message; neither means the attendee accepted.
The UI adds no webhook or inbound calendar processing. Use an authoritative status
after an uncertain send; a timeout alone does not establish failure.

The showroom changes organizers per visit in memory and simulates cancellation and re-invitation after confirmation for sent visits. The showroom's email-status control and sending callback are simulations. No real
messages are sent, and simulated records reset on reload.

## Project, billing and documents

An intervention is installable without Projects, Accounting, Employees or Drive.
The host may attach it to an authorized project. Keep one canonical draft billing
line with an optional intervention reference; project and intervention views filter
the same lines. Do not copy or “sync up” lines between two stores.

Deleting a draft billing line should exclude that work from billing without deleting
worked minutes or issued invoice snapshots. Choosing the catalog service, billing
rules, customer assignment and report methodology remain host/Accounting work.
Media uses Drive scopes and optional host composition; this item adds no S3 storage.

## Verification

`tests/interventions.test.mjs` covers validation, revision conflicts and invitation
content and URL validation. `tests/interventions.browser.mjs` covers editing, failure recovery, invitation
review and narrow screens. `/interventions` is an in-memory example; it does not
establish persistence, authorization or delivery in a consuming site.

## Organizer controls

Supply `onRequestDelete(saved, trigger)` only when deletion is authorized. The detail menu passes the saved intervention and focus target to the host. Confirm before deleting, check the revision and permissions on the server, and handle any calendar cancellations. See `InterventionsPreview` for an in-memory example.

The invitation review shows the organizer separately from recipients and the employee lead. Hosts can render authorized calendar actions via `organizerActions`. Use `OrganizerMenu` with authorized people and a confirmation for sent invitations. Hosts must cancel the old event for all previous invitees before issuing a new UID and invitations. Retry incomplete deliveries without duplicating accepted ones.

## Manual calendar updates

Inline saves never send email. Pass the last sent public fields in `lastInvitation` for change detection and removed-recipient review. Use `onInvite` for confirmed changes and `onResend` only for explicit repeats. Private fields stay out of the comparison.

For new UIDs use the human organizer and exclude that address from guest deliveries. Preserve any existing calendarOrganizerEmail for the lifetime of its UID. Send the organizer one personal file with interventionCalendar(event, sequence, "REQUEST", stamp, "copy") and MIME text/calendar without a method. Later updates and removal notices for that organizer are plain text. Guest updates keep the UID and increment the sequence. Cancel the old event before changing organizer. Copy imports are manual and RSVP notifications depend on the calendar provider.
