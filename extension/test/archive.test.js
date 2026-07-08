import { test } from "node:test";
import assert from "node:assert/strict";
import { dayKey, upsertArchive, pruneArchive } from "../src/lib/archive.js";

const digest = (iso, n) => ({ generatedISO: iso, itemCount: n, groups: [{ interest: "A", items: [] }] });

test("dayKey returns YYYY-MM-DD", () => {
  assert.equal(dayKey("2026-07-07T18:00:00Z"), "2026-07-07");
});

test("upsertArchive adds today's entry and replaces same-day", () => {
  let a = [];
  a = upsertArchive(a, digest("2026-07-07T09:00:00Z", 5), 30, "2026-07-07", Date.parse("2026-07-07T09:00:00Z"));
  a = upsertArchive(a, digest("2026-07-07T18:00:00Z", 8), 30, "2026-07-07", Date.parse("2026-07-07T18:00:00Z"));
  assert.equal(a.length, 1);
  assert.equal(a[0].itemCount, 8); // replaced
});

test("upsertArchive keeps entries newest-first and prunes past the TTL", () => {
  const now = Date.parse("2026-07-10T00:00:00Z");
  let a = [
    { day: "2026-07-08", generatedISO: "2026-07-08", itemCount: 1, groups: [] },
    { day: "2026-06-01", generatedISO: "2026-06-01", itemCount: 1, groups: [] }, // >7 days old
  ];
  a = upsertArchive(a, digest("2026-07-10T00:00:00Z", 3), 7, "2026-07-10", now);
  const days = a.map((e) => e.day);
  assert.deepEqual(days, ["2026-07-10", "2026-07-08"]); // June 1 pruned, sorted desc
});

test("pruneArchive drops entries older than the TTL when it's lowered", () => {
  const now = Date.parse("2026-07-10T00:00:00Z");
  const a = [
    { day: "2026-07-09" },
    { day: "2026-07-01" },
    { day: "2026-06-01" },
  ];
  const pruned = pruneArchive(a, 3, now);
  assert.deepEqual(pruned.map((e) => e.day), ["2026-07-09"]);
});
