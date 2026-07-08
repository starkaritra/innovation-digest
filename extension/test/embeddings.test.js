import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSemanticSimilarities } from "../src/lib/embeddings.js";

test("returns null without a key (signal skipped)", async () => {
  const sims = await computeSemanticSimilarities(
    [{ id: "a", title: "x", abstract: "y" }],
    { name: "T", keywords: ["x"] },
    { ai: { geminiApiKey: "" } },
  );
  assert.equal(sims, null);
});

test("computes cosine similarities from injected embeddings", async () => {
  // profile aligned with item 'a' (same vector), orthogonal to 'b'
  const vectors = [
    [1, 0], // profile
    [1, 0], // a
    [0, 1], // b
  ];
  let i = 0;
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ embeddings: vectors.map((values) => ({ values })) }),
  });
  const sims = await computeSemanticSimilarities(
    [
      { id: "a", title: "match", abstract: "" },
      { id: "b", title: "other", abstract: "" },
    ],
    { name: "T", keywords: ["match"] },
    { ai: { geminiApiKey: "k" } },
    { fetchImpl },
  );
  assert.ok(sims.get("a") > sims.get("b"));
  assert.ok(Math.abs(sims.get("a") - 1) < 1e-6);
  assert.ok(Math.abs(sims.get("b")) < 1e-6);
});

test("throws (caught upstream) on HTTP error so ranking falls back", async () => {
  const fetchImpl = async () => ({ ok: false, status: 429, json: async () => ({}) });
  await assert.rejects(() =>
    computeSemanticSimilarities(
      [{ id: "a", title: "x", abstract: "" }],
      { name: "T", keywords: ["x"] },
      { ai: { geminiApiKey: "k" } },
      { fetchImpl },
    ),
  );
});
