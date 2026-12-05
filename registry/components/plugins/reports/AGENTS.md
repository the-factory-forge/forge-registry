# Reports

Read the [integration guide](../../../../docs/reports.md) and the
[plugin requirements](../../../../openspec/specs/plugins/spec.md).

- `model.ts` owns draft revisions, immutable version text and approval of the current version. Keep an older version's approval in its history after any new draft revision, even if the draft text later matches again.
- `report-stages.tsx` composes the writing, version and approval panels in Workflow Steps. Document-based hosts supply their editor, version history and approval controls here.
- `report-workflow.tsx` renders the saved record through Report Stages. It keeps unsaved text with its starting draft revision and displays the latest saved text before replacing a conflicting draft. Key each session and report independently.
- The optional `renderDraftEditor` slot replaces only the draft input. Keep the complete text, save, version and approval transitions in Reports. The section navigator and audio notes are showroom examples of host composition.
- The host authorizes reads and each command, validates incoming data and atomically compares the expected revision before committing. It supplies only authorized data, keeps it mounted during refresh and refreshes its record after accepted writes.
- Run `node --test tests/reports.test.mjs` for revision, snapshot and approval transitions. Exercise permission changes, failed saves and switching records with a pending action in the browser.
