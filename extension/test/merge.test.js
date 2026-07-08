import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeDigests } from "../src/lib/merge.js";

const item = (id, interest, pub) => ({ id, interest, publishedISO: pub, score: 50, title: id });

test("mergeDigests accumulates + dedupes across runs", () => {
  const existing = { groups: [{ interest: "A", items: [item("1", "A", "2026-07-01"), item("2", "A", "2026-07-02")] }], generatedISO: "2026-07-02T00:00:00Z" };
  const incoming = { groups: [{ interest: "A", items: [item("2", "A", "2026-07-02"), item("3", "A", "2026-07-03")] }], generatedISO: "2026-07-03T00:00:00Z", itemCount: 2 };
  const merged = mergeDigests(existing, incoming);
  const ids = merged.groups[0].items.map((i) => i.id).sort();
  assert.deepEqual(ids, ["1", "2", "3"]); // 2 deduped
  assert.equal(merged.itemCount, 3);
  assert.equal(merged.generatedISO, "2026-07-03T00:00:00Z");
  assert.equal(merged.newCount, 2);
});

test("mergeDigests: a 0-new incoming run keeps the existing digest (doesn't blank it)", () => {
  const existing = { groups: [{ interest: "A", items: [item("1", "A", "2026-07-01")] }] };
  const incoming = { groups: [], itemCount: 0, generatedISO: "2026-07-05T00:00:00Z" };
  const merged = mergeDigests(existing, incoming);
  assert.equal(merged.itemCount, 1);
  assert.equal(merged.groups[0].items[0].id, "1");
});

test("mergeDigests caps per interest, keeping most recent", () => {
  const many = Array.from({ length: 10 }, (_, i) => item(`i${i}`, "A", `2026-07-${String(i + 1).padStart(2, "0")}`));
  const merged = mergeDigests({ groups: [{ interest: "A", items: many }] }, { groups: [] }, 3);
  assert.equal(merged.groups[0].items.length, 3);
  assert.equal(merged.groups[0].items[0].id, "i9"); // newest first
});
