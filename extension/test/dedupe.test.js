import { test } from "node:test";
import assert from "node:assert/strict";
import { toSeenSet, filterNew, pruneSeen } from "../src/lib/dedupe.js";

test("filterNew keeps unseen and collapses in-batch duplicates", () => {
  const seen = toSeenSet({ ids: [{ id: "a", ts: Date.now() }] });
  const items = [{ id: "a" }, { id: "b" }, { id: "b" }, { id: "c" }];
  const fresh = filterNew(items, seen);
  assert.deepEqual(fresh.map((i) => i.id), ["b", "c"]);
});

test("toSeenSet parses both numeric and ISO timestamps", () => {
  const now = Date.now();
  const s = toSeenSet({ ids: [{ id: "x", ts: now }, { id: "y", ts: new Date(now).toISOString() }] });
  assert.ok(s.ids.has("x") && s.ids.has("y"));
  assert.equal(typeof s.firstSeen.get("y"), "number");
});

test("pruneSeen drops entries older than the window, keeps recent", () => {
  const now = Date.now();
  const old = now - 100 * 864e5;
  const seen = toSeenSet({ ids: [{ id: "old", ts: old }, { id: "new", ts: now }] });
  const pruned = pruneSeen(seen, ["old", "new"], 90, now);
  const ids = pruned.ids.map((e) => e.id);
  assert.ok(ids.includes("new"));
  assert.ok(!ids.includes("old"));
});

test("pruneSeen stamps unknown ids with now (kept in-window)", () => {
  const now = Date.now();
  const seen = toSeenSet({ ids: [] });
  seen.firstSeen.set("z", now);
  const pruned = pruneSeen(seen, ["z"], 90, now);
  assert.equal(pruned.ids.length, 1);
});
