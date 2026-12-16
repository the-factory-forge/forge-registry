## Decisions

Use `state` with `apiVersion: 2` for metadata/catalogue and capability discovery; unchanged legacy state retains its shape and bridge revisions. New extension falls back to legacy API after an unsupported v2 request. Reuse the timer service for starts/updates/stops with reviewed revisions and fresh employee sessions. API callbacks own category/project permissions and saved identities.

The popup has one editable timer form, optional fields, local per-endpoint/employee recovery, optimistic pending state and explicit error retry. Enter starts or saves; it does not stop. Pause closes work; resume starts another interval and excludes the break. Recovery never replays a timer command automatically. Newer keystrokes survive responses. Worker validates data and permits draft access only from trusted popup pages; GitHub cannot retrieve private recovery data.

Keep settings, pairing, browser host permissions, status badge, issue matching/creation, current origin policy and deletion confirmation. Details/reports open the existing authorized website route. Preserve official extension IDs and key. No Chrome Web Store publication or production writes.
