# Interventions

Read [the guide](../../../../docs/interventions.md) and the Interventions requirement
in [Plugins](../../../../openspec/specs/plugins/spec.md).

`model.ts` owns input validation, revision checks and the saved invitation snapshot.
`index.tsx` owns the directory/editor and preserves drafts after failures.
`labels.ts` owns portable English labels; hosts provide translations.
Keep `initialLocation` and `initialSiteContact` creation-only. On-site contact
details belong with Location and never populate attendees or invitations.
Hosts supply guest IDs and authorize external participants separately from directory employees. Guest rows create no accounts.
The showroom uses English, the shared DataTable and URL-owned list/detail state, with in-memory callbacks and clearly simulated invitations.

Keep this plugin limited to planning; do not collect actual worked minutes. Saved Notes
are participant-facing invitation content, shown in the explicit review before sending.
The host may supply a trusted absolute HTTP(S) intervention link; the core never builds host routes.
Do not copy unrelated confidential host fields into the invitation. The optional `server/` companion owns the portable schema and revision-checked writes;
the host supplies database, authorization and participant resolution. Organizer, transport,
delivery receipts and project relationships belong to the host. Do not import
Accounting, Projects or Drive into the core; optional composition belongs to a connector.

Run model/browser tests and the registry distribution checks after changes. Check
mobile forms and failure recovery, not just the showroom's initial rendering.
