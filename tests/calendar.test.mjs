import assert from "node:assert/strict";
import test from "node:test";

import { getCalendarRange } from "../registry/components/plugins/calendar/model.ts";

await test("calendar reads cover exactly the local dates shown, including clock changes", () => {
  const range = (view, date) => getCalendarRange({ view, date }, "Europe/Zurich");
  assert.equal(range("list", "2028-02-29"), undefined);
  assert.deepEqual(range("year", "2028-02-29"), {
    from: "2028-01-31T23:00:00.000Z",
    to: "2029-01-31T23:00:00.000Z",
  });
  assert.deepEqual(range("month", "2026-03-15"), {
    from: "2026-02-22T23:00:00.000Z",
    to: "2026-04-05T22:00:00.000Z",
  });
  assert.deepEqual(range("week", "2026-03-29"), {
    from: "2026-03-22T23:00:00.000Z",
    to: "2026-03-29T22:00:00.000Z",
  });
  assert.deepEqual(range("day", "2026-10-25"), {
    from: "2026-10-24T22:00:00.000Z",
    to: "2026-10-25T23:00:00.000Z",
  });
});
