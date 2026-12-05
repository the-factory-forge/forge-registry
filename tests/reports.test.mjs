import assert from "node:assert/strict";
import test from "node:test";

import {
  applyReportChange,
  currentReportVersion,
  emptyReport,
} from "../registry/components/plugins/reports/model.ts";

await test("versions preserve the exact reviewed draft and keep superseded approvals historical", () => {
  const apply = (report, change) => applyReportChange(report, change, report.revision);
  const firstDraft = apply(emptyReport(), { type: "saveDraft", text: " First line\nSecond line" });
  const first = apply(firstDraft, { type: "createVersion" });
  const approved = apply(first, { type: "approveVersion", version: 1 });
  assert.equal(currentReportVersion(first).approved, false);
  assert.equal(currentReportVersion(approved).approved, true);
  assert.equal(apply(approved, { type: "approveVersion", version: 1 }), approved);

  const secondDraft = apply(approved, { type: "saveDraft", text: "Updated findings" });
  const restoredText = apply(secondDraft, { type: "saveDraft", text: firstDraft.draft });
  assert.equal(currentReportVersion(restoredText), undefined);
  assert.throws(
    () => apply(restoredText, { type: "approveVersion", version: 1 }),
    /VERSION_CHANGED/,
  );
  const second = apply(restoredText, { type: "createVersion" });
  assert.deepEqual(
    second.versions.map(({ number, text, approved }) => ({ number, text, approved })),
    [
      { number: 1, text: firstDraft.draft, approved: true },
      { number: 2, text: firstDraft.draft, approved: false },
    ],
  );
  assert.throws(() => apply(second, { type: "approveVersion", version: 1 }), /VERSION_CHANGED/);
  assert.throws(() => apply(second, { type: "createVersion" }), /VERSION_EXISTS/);
});

await test("changes reject stale revisions and version creation requires saved nonblank content", () => {
  const initial = emptyReport();
  const blank = applyReportChange(initial, { type: "saveDraft", text: " \n" }, 0);
  assert.throws(
    () => applyReportChange(blank, { type: "createVersion" }, blank.revision),
    /EMPTY_DRAFT/,
  );
  assert.throws(
    () => applyReportChange(blank, { type: "saveDraft", text: "Late save" }, 0),
    /REPORT_CONFLICT/,
  );
  assert.equal(
    applyReportChange(blank, { type: "saveDraft", text: blank.draft }, blank.revision),
    blank,
  );
});

await test("write boundaries reject malformed commands and revisions", () => {
  const record = emptyReport();
  for (const change of [
    { type: "delete" },
    { type: "saveDraft", text: 32 },
    { type: "approveVersion", version: 0.5 },
    { type: "approveVersion", version: -1 },
  ]) {
    assert.throws(() => applyReportChange(record, change, 0), { name: "ZodError" });
  }
  for (const revision of [-1, 0.5, "0"]) {
    assert.throws(() => applyReportChange(record, { type: "createVersion" }, revision), {
      name: "ZodError",
    });
  }
});
