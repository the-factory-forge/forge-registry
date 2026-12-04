import assert from "node:assert/strict";
import test from "node:test";

import { summarizeTeamTime } from "../registry/components/plugins/time-tracking/dashboard-model.ts";
import {
  vacationBalance,
  vacationInput,
} from "../registry/components/plugins/time-tracking/leave/model.ts";
import {
  planEntry,
  dailyEntries,
  weekBounds,
  workedHours,
  fromLocal,
} from "../registry/components/plugins/time-tracking/model.ts";
const minute = 60000;
const entry = {
  id: "a",
  taskName: "Workshop",
  billable: true,
  projectId: "client",
  start: 10 * minute,
  end: 50 * minute,
};
const input = {
  taskName: "Planning",
  billable: false,
  projectId: "internal",
  start: 20 * minute,
  end: 30 * minute,
};
await test("an overlap must be reviewed; a split retains both sides and a changed overlap needs review", () => {
  const review = planEntry([entry], input, 80 * minute);
  assert.equal(review.saved, false);
  assert.deepEqual(planEntry([entry], input, 80 * minute, review.token).replacements, [
    { ...entry, end: 20 * minute },
    { ...entry, id: undefined, start: 30 * minute },
    { ...input, id: undefined },
  ]);
  assert.equal(
    planEntry([{ ...entry, start: 11 * minute }], input, 80 * minute, review.token).saved,
    false,
  );
  assert.equal(planEntry([{ ...entry, end: 20 * minute }], input, 80 * minute).saved, true);
  assert.throws(() => planEntry([], { ...input, original: entry }, 80 * minute), /STALE_ENTRY/);
  assert.throws(() => planEntry([], input, 25 * minute), /INVALID_TIME/);
});
await test("a save can crop several entries, replace a covered one and preserve a running tail", () => {
  const rows = [
    { ...entry, end: 21 * minute },
    { ...entry, id: "b", start: 21 * minute, end: 25 * minute },
    { ...entry, id: "c", start: 28 * minute, end: null },
  ];
  const review = planEntry(rows, input, 80 * minute);
  const saved = planEntry(rows, input, 80 * minute, review.token);
  assert.deepEqual(saved.remove, ["a", "b", "c"]);
  assert.deepEqual(
    saved.replacements.map((r) => [r.start, r.end]),
    [
      [10 * minute, 20 * minute],
      [30 * minute, null],
      [20 * minute, 30 * minute],
    ],
  );
});
await test("business-week boundaries and elapsed hours account for DST and cross-week entries", () => {
  const [from, until] = weekBounds("2026-03-29", "Europe/Zurich");
  assert.equal((until - from) / 3600000, 167);
  assert.equal(
    workedHours(
      [
        { ...entry, start: from - 1e7, end: from + 3600000 },
        { ...entry, start: until - 3600000, end: null },
      ],
      from,
      until,
      until + 4e6,
    ),
    2,
  );
  assert.throws(() => fromLocal("2026-03-29T02:30", "Europe/Zurich"));
});
await test("approved future vacation is reserved, taken days use completed requests, and years are allocated explicitly", () => {
  const request = {
    id: "a",
    employeeId: "staff",
    days: 1.5,
    from: "2026-11-01",
    through: "2026-11-03",
    status: "approved",
  };
  const result = vacationBalance(
    {
      allowance: 10,
      holidays: [],
      requests: [
        request,
        { ...request, from: "2026-12-15", through: "2026-12-19", days: 2 },
        { ...request, status: "pending", days: 3 },
      ],
    },
    "2026-12-01",
  );
  assert.deepEqual(result, { taken: 1.5, remaining: 6.5 });
  assert.equal(
    vacationInput.safeParse({ ...request, from: "2026-12-31", through: "2027-01-02" }).success,
    false,
  );
});

await test("metadata edits invalidate stale versions and historical entries keep their original details", () => {
  const fresh = { projectId: entry.projectId, start: entry.start, end: entry.end };
  assert.equal(planEntry([], fresh, 80 * minute).replacements[0].billable, true);
  const edit = { ...fresh, original: entry };
  assert.equal(planEntry([entry], edit, 80 * minute).replacements[0].taskName, "Workshop");
  assert.equal(planEntry([entry], edit, 80 * minute).replacements[0].billable, true);
  assert.throws(() => planEntry([{ ...entry, billable: false }], edit, 80 * minute), /STALE_ENTRY/);
  const review = planEntry([entry], input, 80 * minute);
  assert.equal(
    planEntry([{ ...entry, taskName: "Revised" }], input, 80 * minute, review.token).saved,
    false,
  );
  const legacy = { id: "legacy", projectId: "client", start: 4 * minute, end: 8 * minute };
  assert.deepEqual(
    planEntry([legacy], { ...legacy, original: legacy }, 80 * minute).replacements[0],
    {
      ...legacy,
      taskName: "",
      billable: false,
    },
  );
});
await test("daily totals split overnight work at local midnight including the DST day", () => {
  const start = Date.parse("2026-03-28T22:00:00Z"),
    end = Date.parse("2026-03-29T02:00:00Z");
  const days = dailyEntries([{ ...entry, start, end: null }], "2026-03-28", "Europe/Zurich", end);
  assert.deepEqual(
    days.map((d) => [d.date, d.duration / 3600000, d.rows[0].running]),
    [
      ["2026-03-29", 3, true],
      ["2026-03-28", 1, false],
    ],
  );
});

await test("team days, week and project/task totals agree across a week boundary and a DST change", () => {
  const zone = "Europe/Zurich";
  const now = fromLocal("2026-10-26T00:30", zone);
  const minute = 60000;
  const scope = {
    employees: [
      { id: "a", name: "Alex" },
      { id: "b", name: "Sam" },
    ],
    projects: [{ id: "p", name: "Website" }],
  };
  const overnight = {
    id: "a1",
    employeeId: "a",
    projectId: "p",
    taskName: "Review",
    billable: true,
    start: now - 60 * minute,
    end: null,
  };
  const rows = [
    overnight,
    { ...overnight, id: "b1", employeeId: "b", billable: false, end: now },
    {
      ...overnight,
      id: "dst",
      start: fromLocal("2026-10-25T01:00", zone),
      end: fromLocal("2026-10-25T04:00", zone),
    },
    { ...overnight, id: "private", projectId: "other" },
    { ...overnight, id: "outsider", employeeId: "other" },
  ];
  const report = summarizeTeamTime(rows, rows, scope, zone, now);
  assert.equal(report.days.length, 84);
  assert.equal(report.days.at(-7).duration, 60 * minute);
  assert.equal(report.days.at(-8).duration, 5 * 60 * minute);
  assert.ok(report.days.slice(-6).every((day) => day.duration === 0));
  assert.deepEqual(report.projects, [
    {
      id: "p",
      name: "Website",
      duration: 60 * minute,
      billable: 30 * minute,
      tasks: [{ name: "Review", duration: 60 * minute, billable: 30 * minute }],
    },
  ]);
  assert.deepEqual(
    report.recent.map((row) => row.id),
    ["b1", "a1", "dst"],
  );
  assert.equal(report.recent[0].employee, "Sam");
});

await test("manual entries under one minute are ignored without changing existing time", () => {
  for (const duration of [1, 59999]) {
    const short = { ...input, end: input.start + duration };
    assert.deepEqual(planEntry([entry], short, entry.end), {
      saved: true,
      remove: [],
      replacements: [],
    });
    assert.deepEqual(planEntry([entry], { ...short, original: entry }, entry.end), {
      saved: true,
      remove: [],
      replacements: [],
    });
  }
  for (const duration of [60000, 60001]) {
    const valid = { ...input, end: input.start + duration };
    assert.equal(planEntry([], valid, entry.end).replacements[0].end, valid.end);
  }
  const short = { ...input, end: input.start + 1 };
  assert.throws(() => planEntry([], { ...short, original: entry }, entry.end), /STALE_ENTRY/);
  assert.throws(() => planEntry([], short, input.start), /INVALID_TIME/);
});

await test("overlap trimming drops sub-minute fragments but keeps full minutes and running tails", () => {
  for (const duration of [59999, 60000]) {
    const row = { ...entry, start: input.start - duration, end: input.end + duration };
    const review = planEntry([row], input, row.end);
    assert.equal(review.saved, false);
    const result = planEntry([row], input, row.end, review.token);
    assert.deepEqual(result.remove, [row.id]);
    assert.deepEqual(
      result.replacements.map((r) => [r.start, r.end]),
      duration < minute
        ? [[input.start, input.end]]
        : [
            [row.start, input.start],
            [input.end, row.end],
            [input.start, input.end],
          ],
    );
  }
  const running = { ...entry, start: input.start - 1, end: null };
  const review = planEntry([running], input, input.end);
  assert.deepEqual(
    planEntry([running], input, input.end, review.token).replacements.map((r) => [r.start, r.end]),
    [
      [input.end, null],
      [input.start, input.end],
    ],
  );
});
