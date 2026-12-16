## Context

The registry requires project_id, uses null as stop, and holds running metadata only in local form state until stop. Category assignments are singular. TC additionally owns project visibility, creation permission and route/cache wiring.

## Decisions

- Keep the existing timer signature; add explicit start/update/stop modes. Existing null-without-mode calls still stop. Updates retain entry identity and start time, with reviewed revisions under the employee lock.
- Make project_id nullable. Unassigned entries are non-billable and included in authorized employee reports. Project access remains required for assigned entries and reassignment.
- Store categoryIds in a join table with category and time-entry foreign keys, using the existing shared category service and lock. Backfill existing category_id before removing that column in TC. Replacement deduplicates assignments and preserves hours.
- Use the existing optimistic action helper. Drafts remain visible on failure; server identities/revisions remain authoritative. Keep the tracker mounted across timer refreshes and scope it to the employee.
- Save text inline after a brief idle period or explicit Enter; changes to project/categories use the same short debounce. Capture current fields when starting/stopping. Keep completed interval editing in the existing dialog; expose metadata inline.
- Creation callbacks are host-owned and permission checked. A created category uses the shared tree; a TC internal project uses the existing managed-project factory and employee owner.

## Verification

Model, persistent service, transport, browser delayed/failing writes, host integration and migration tests; current toolchain checks and generated registry installation.

## Risks

Old writers must be stopped during the category migration. Rollback cannot restore a single-category writer after multiple categories are recorded. No production data is used for verification.

## Reliable tracking follow-up

The approved follow-up removes the minute threshold for all positive timer/manual intervals and surviving fragments; exact zero elapsed still has no entry because storage requires a positive interval. Existing schema constraints and authorization remain.

Employee-scoped local drafts preserve metadata and manual inputs before network writes. Recovery restores values for explicit review; it never queues or replays timer commands. Current revisions remain authoritative. Storage denial is visible. Pause saves the current work interval, remembers fields locally, and resume creates another work interval; the gap is excluded without a new session table.

Personal weekly report filters are controlled and bound to host URL state. Filtered totals and CSV share clipped authorized rows and one running cutoff; multiple categories never duplicate an entry. CSV uses exact seconds, quoted cells and formula neutralization. No new dependencies or report permissions are introduced.

Inline editing with optimistic UI is the documented default for new and changed editable interfaces in Registry DESIGN/AGENTS and the host AGENTS/GLOSSARY. Server-authoritative effects and explicit destructive review remain required. User delivery is one squash commit per repository on main, with no PR or push.
