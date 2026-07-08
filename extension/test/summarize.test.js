import { test } from "node:test";
import assert from "node:assert/strict";
import {
  resolveProvider,
  detectChromeAI,
  parseBatchResponse,
  summarizeItems,
  abstractFallback,
} from "../src/lib/summarize.js";

test("detectChromeAI reflects the runtime scope", () => {
  assert.equal(detectChromeAI({}), false);
  assert.equal(detectChromeAI({ LanguageModel: {} }), true);
  assert.equal(detectChromeAI({ ai: { languageModel: {} } }), true);
});

test("resolveProvider follows the free fallback ladder", () => {
  const chromeScope = { LanguageModel: {} };
  const bare = {};
  assert.equal(resolveProvider({ ai: { provider: "auto" } }, chromeScope), "chrome");
  assert.equal(resolveProvider({ ai: { provider: "auto", geminiApiKey: "k" } }, bare), "gemini");
  assert.equal(resolveProvider({ ai: { provider: "auto" } }, bare), "off");
  assert.equal(resolveProvider({ ai: { provider: "chrome" } }, bare), "off");
  assert.equal(resolveProvider({ ai: { provider: "gemini" } }, bare), "off");
  assert.equal(resolveProvider({ ai: { provider: "gemini", geminiApiKey: "k" } }, bare), "gemini");
  assert.equal(resolveProvider({ ai: { provider: "off" } }, chromeScope), "off");
});

test("parseBatchResponse tolerates code fences and surrounding prose", () => {
  const text = 'noise ```json\n[{"id":"a","summary":"hi","relevance":0.9}]\n``` trailing';
  const m = parseBatchResponse(text);
  assert.equal(m.get("a").summary, "hi");
  assert.equal(m.get("a").relevance, 0.9);
});

test("abstractFallback trims long abstracts and handles empties", () => {
  assert.equal(abstractFallback({ abstract: "" }), "(no summary available)");
  const long = "x".repeat(700);
  assert.ok(abstractFallback({ abstract: long }).endsWith("…"));
});

test("summarizeItems (off) returns no summaries so the pipeline falls back", async () => {
  const { summaries, provider } = await summarizeItems([{ id: "a", abstract: "z" }], { ai: { provider: "off" } });
  assert.equal(provider, "off");
  assert.equal(summaries.size, 0);
});

test("summarizeItems (gemini) uses injected fetch and parses the batch", async () => {
  const config = { ai: { provider: "gemini", geminiApiKey: "k", geminiModel: "gemini-2.5-flash" } };
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [{ content: { parts: [{ text: '[{"id":"i1","summary":"S","relevance":0.5}]' }] } }],
    }),
  });
  const { summaries, provider, errors } = await summarizeItems(
    [{ id: "i1", interest: "T", title: "t", abstract: "a" }],
    config,
    { fetchImpl, scope: {} },
  );
  assert.equal(provider, "gemini");
  assert.equal(errors.length, 0);
  assert.equal(summaries.get("i1").summary, "S");
});

test("summarizeItems (gemini) records an error on HTTP failure, still resolves", async () => {
  const config = { ai: { provider: "gemini", geminiApiKey: "k", geminiModel: "m" } };
  const fetchImpl = async () => ({ ok: false, status: 400, json: async () => ({}) });
  const { summaries, errors } = await summarizeItems(
    [{ id: "i1", interest: "T", title: "t", abstract: "a" }],
    config,
    { fetchImpl, scope: {} },
  );
  assert.equal(summaries.size, 0);
  assert.ok(errors.length >= 1);
});

test("summarizeItems (chrome) uses an injected on-device session", async () => {
  const scope = {
    LanguageModel: {
      create: async () => ({
        prompt: async () => "on-device summary",
        destroy() {},
      }),
    },
  };
  const { summaries, provider } = await summarizeItems(
    [{ id: "i1", interest: "T", title: "t", abstract: "a" }],
    { ai: { provider: "chrome" } },
    { scope },
  );
  assert.equal(provider, "chrome");
  assert.equal(summaries.get("i1").summary, "on-device summary");
});
