import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeConfig,
  normalizeInterest,
  isConfigReady,
  interestHasSource,
  DEFAULT_CONFIG,
  CONFIG_VERSION,
} from "../src/lib/config.js";

test("normalizeConfig fills defaults and stamps version", () => {
  const cfg = normalizeConfig({});
  assert.equal(cfg.version, CONFIG_VERSION);
  assert.equal(cfg.cadence, DEFAULT_CONFIG.cadence);
  assert.deepEqual(cfg.interests, []);
});

test("normalizeConfig clamps and validates fields", () => {
  const cfg = normalizeConfig({
    cadence: "yearly", // invalid -> default
    sendHourLocal: 99, // clamp -> 23
    hotAlerts: { enabled: 1, sensitivity: 250, checkEveryHours: 0 },
    ai: { provider: "bogus", geminiModel: "" },
    maxItemsPerRun: -5,
  });
  assert.equal(cfg.cadence, "daily");
  assert.equal(cfg.sendHourLocal, 23);
  assert.equal(cfg.hotAlerts.enabled, true);
  assert.equal(cfg.hotAlerts.sensitivity, 100);
  assert.equal(cfg.hotAlerts.checkEveryHours, 1);
  assert.equal(cfg.ai.provider, "auto");
  assert.equal(cfg.ai.geminiModel, DEFAULT_CONFIG.ai.geminiModel);
  assert.equal(cfg.maxItemsPerRun, 1);
});

test("normalizeInterest parses comma/newline lists and nested source options", () => {
  const it = normalizeInterest({
    name: "  LLMs ",
    keywords: "a, b,c",
    arxiv: { enabled: true, categories: "cs.CL, cs.LG" },
    reddit: { enabled: true, subreddits: "MachineLearning\nLocalLLaMA" },
    feeds: "https://x/feed\nhttps://y/rss",
  });
  assert.equal(it.name, "LLMs");
  assert.deepEqual(it.keywords, ["a", "b", "c"]);
  assert.deepEqual(it.arxiv.categories, ["cs.CL", "cs.LG"]);
  assert.deepEqual(it.reddit.subreddits, ["MachineLearning", "LocalLLaMA"]);
  assert.equal(it.feeds.length, 2);
});

test("isConfigReady requires a named interest with a source", () => {
  assert.equal(isConfigReady(normalizeConfig({ interests: [] })), false);
  assert.equal(
    isConfigReady(normalizeConfig({ interests: [{ name: "", arxiv: { enabled: true } }] })),
    false,
  );
  assert.equal(
    isConfigReady(normalizeConfig({ interests: [{ name: "X", arxiv: { enabled: true } }] })),
    true,
  );
});

test("interestHasSource detects feeds and toggles", () => {
  assert.equal(interestHasSource(normalizeInterest({ arxiv: { enabled: false } })), false);
  assert.equal(interestHasSource(normalizeInterest({ feeds: "https://x/feed" })), true);
  assert.equal(interestHasSource(normalizeInterest({ hackerNews: { enabled: true } })), true);
  assert.equal(interestHasSource(normalizeInterest({ articleSources: "openai" })), true);
});

test("normalizeConfig defaults + validates rolling settings", () => {
  const cfg = normalizeConfig({ rolling: { enabled: false, everyMinutes: 5 } });
  assert.equal(cfg.rolling.enabled, false);
  assert.equal(cfg.rolling.everyMinutes, 30); // clamped up to the minimum
  assert.equal(normalizeConfig({}).rolling.enabled, true);
});

test("normalizeInterest keeps articleSources", () => {
  const it = normalizeInterest({ name: "X", articleSources: ["openai", "nature"] });
  assert.deepEqual(it.articleSources, ["openai", "nature"]);
});
