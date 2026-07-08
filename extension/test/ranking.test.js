import { test } from "node:test";
import assert from "node:assert/strict";
import {
  tokenize,
  buildCorpus,
  bm25,
  engagementRaw,
  interestProfileTerms,
  rankItems,
  scoreOne,
} from "../src/lib/ranking.js";

test("tokenize lowercases, drops stopwords + short tokens, keeps tech tokens", () => {
  const t = tokenize("The GPT-4 model is a Large Language Model (LLM) for C++");
  assert.ok(t.includes("gpt-4"));
  assert.ok(t.includes("large"));
  assert.ok(t.includes("llm"));
  assert.ok(!t.includes("the"));
  assert.ok(!t.includes("is"));
});

test("BM25: a doc matching more query terms scores higher", () => {
  const items = [
    { id: "a", title: "robot learning manipulation", abstract: "dexterous robot learning" },
    { id: "b", title: "quantum chemistry", abstract: "molecular simulation" },
    { id: "c", title: "robot control", abstract: "classical control theory" },
  ];
  const corpus = buildCorpus(items);
  const q = tokenize("robot learning");
  const sa = bm25(q, corpus.docs.get("a"), corpus);
  const sb = bm25(q, corpus.docs.get("b"), corpus);
  assert.ok(sa > sb);
  assert.ok(sa > bm25(q, corpus.docs.get("c"), corpus));
});

test("engagementRaw is source-aware", () => {
  assert.equal(engagementRaw({ source: "github", engagement: { stars: 300 } }), 300);
  assert.equal(engagementRaw({ source: "hackernews", engagement: { points: 10, comments: 5 } }), 20);
  assert.equal(engagementRaw({ source: "arxiv", engagement: {} }), 0);
});

test("interestProfileTerms combines keywords + name", () => {
  const terms = interestProfileTerms({ name: "Robotics", keywords: ["robot learning"] });
  assert.ok(terms.includes("robotics"));
  assert.ok(terms.includes("robot"));
});

test("papers aren't penalized for missing engagement (signal excluded, not zeroed)", () => {
  const now = Date.parse("2026-07-07T00:00:00Z");
  const items = [{ id: "p", title: "robot learning", abstract: "robot learning", source: "arxiv", publishedISO: new Date(now).toISOString() }];
  const corpus = buildCorpus(items);
  const { parts, score } = scoreOne(items[0], { keywords: ["robot", "learning"] }, corpus, tokenize("robot learning"), { nowMs: now, halfLifeHours: 168 });
  assert.equal(parts.engagement, null); // excluded
  assert.ok(score > 40, `expected a strong keyword match to score well, got ${score}`);
});

test("semantic + personal signals raise the score when present", () => {
  const now = Date.now();
  const base = { id: "x", title: "robot learning", abstract: "robot learning", source: "arxiv", publishedISO: new Date(now).toISOString() };
  const corpus = buildCorpus([base]);
  const q = tokenize("robot learning");
  const plain = scoreOne(base, { keywords: ["robot"] }, corpus, q, { nowMs: now }).score;
  const withSem = scoreOne({ ...base, _semantic: 1 }, { keywords: ["robot"] }, corpus, q, { nowMs: now }).score;
  const withPer = scoreOne(base, { keywords: ["robot"] }, corpus, q, { nowMs: now, personalFn: () => 1 }).score;
  assert.ok(withSem >= plain);
  assert.ok(withPer >= plain);
});

test("rankItems assigns scores + rankParts and sorts descending", () => {
  const now = Date.now();
  const items = [
    { id: "1", title: "robot", abstract: "", source: "github", engagement: { stars: 5 }, publishedISO: new Date(now).toISOString() },
    { id: "2", title: "robot learning framework", abstract: "robot learning", source: "github", engagement: { stars: 900 }, publishedISO: new Date(now).toISOString() },
  ];
  rankItems(items, { keywords: ["robot", "learning"] }, { nowMs: now });
  assert.ok(items[0].score >= items[1].score);
  assert.ok(items[0].rankParts);
});
