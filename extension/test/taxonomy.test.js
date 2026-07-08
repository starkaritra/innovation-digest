import { test } from "node:test";
import assert from "node:assert/strict";
import { domainOptions, topicOptions, getPreset, DOMAINS } from "../src/lib/taxonomy.js";
import { normalizeInterest } from "../src/lib/config.js";

test("domainOptions lists every domain with a label", () => {
  const opts = domainOptions();
  assert.ok(opts.length === Object.keys(DOMAINS).length);
  assert.ok(opts.every((o) => o.key && o.label));
});

test("topicOptions returns topics for a domain and [] for unknown", () => {
  assert.ok(topicOptions("cs").some((t) => t.key === "ml"));
  assert.deepEqual(topicOptions("nope"), []);
});

test("getPreset returns arXiv categories + subreddits + sources", () => {
  const p = getPreset("cs", "nlp");
  assert.ok(p.arxivCategories.includes("cs.CL"));
  assert.ok(p.subreddits.includes("LocalLLaMA"));
  assert.ok(p.sources.includes("arxiv"));
  assert.equal(getPreset("cs", "missing"), null);
});

test("normalizeInterest preserves domain/topic keys", () => {
  const it = normalizeInterest({ name: "X", domain: "cs", topic: "ml" });
  assert.equal(it.domain, "cs");
  assert.equal(it.topic, "ml");
});
