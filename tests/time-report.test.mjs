import assert from "node:assert/strict";
import test from "node:test";

import "./drive-storage/register.mjs";
const { readTimeDraft, writeTimeDraft, timeDraftKey, storedTimeDraftSchema } =
  await import("../registry/components/plugins/time-tracking/draft-storage.ts");
const { filterTimeEntries, timeReportRows, timeReportCsv } =
  await import("../registry/components/plugins/time-tracking/report.ts");

await test("category filters intersect without duplicating multi-category entries and clip exports to the report", () => {
  const rows = [
    {
      id: "a",
      projectId: null,
      taskName: "No project",
      categoryIds: ["a", "b"],
      billable: false,
      start: 0,
      end: 90000,
    },
    { id: "b", projectId: "project", categoryIds: ["a"], billable: true, start: 60000, end: null },
  ];
  const filtered = filterTimeEntries(rows, {
    timeCategory: "a",
    timeProject: "__unassigned__",
    timeBillable: "no",
  });
  assert.deepEqual(
    filtered.map((r) => r.id),
    ["a"],
  );
  assert.deepEqual(timeReportRows(filtered, 30000, 60000, 50000), [
    { ...rows[0], start: 30000, end: 60000 },
  ]);
  assert.equal(timeReportRows(rows, 0, 120000, 95000)[1].end, 95000);
  assert.equal(timeReportRows(rows, 100000, 120000, 95000).length, 0);
});
await test("CSV quotes user text, neutralizes spreadsheet formulas and preserves sub-minute seconds", () => {
  const csv = timeReportCsv(
    [
      {
        id: "a",
        projectId: null,
        start: 0,
        end: 250,
        taskName: '  =HYPERLINK("x")\nnext',
        categoryIds: ["a"],
      },
    ],
    {
      headers: ["Start", "End", "Project", "Task", "Categories", "Billable", "Seconds"],
      projectName: () => "No project",
      categoryName: () => "+Danger, tag",
      billableName: () => "No",
    },
  );
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes('"\'  =HYPERLINK(""x"")\nnext"'));
  assert.ok(csv.includes('"\'+Danger, tag"'));
  assert.ok(csv.endsWith('"0.25"\r\n'));
});
await test("draft keys isolate employees and corrupt or denied storage cannot crash editing", () => {
  const map = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => map.set(key, value),
      removeItem: (key) => map.delete(key),
    },
  });
  try {
    const key = timeDraftKey("employee:a", "timer");
    assert.notEqual(key, timeDraftKey("employee:b", "timer"));
    const draft = { projectId: null, taskName: "  exact  ", categoryIds: [], billable: false };
    assert.equal(writeTimeDraft(key, { draft, paused: 250 }), true);
    assert.deepEqual(readTimeDraft(key, storedTimeDraftSchema), { draft, paused: 250 });
    map.set(key, "{broken");
    assert.equal(readTimeDraft(key, storedTimeDraftSchema), undefined);
    map.set(key, JSON.stringify({ draft: { ...draft, taskName: "x".repeat(251) } }));
    assert.equal(readTimeDraft(key, storedTimeDraftSchema), undefined);
    localStorage.setItem = () => {
      throw Error("Denied");
    };
    assert.equal(writeTimeDraft(key, { draft }), false);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
});
