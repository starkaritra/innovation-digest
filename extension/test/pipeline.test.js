import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { normalizeConfig } from "../src/lib/config.js";
import { runPipeline } from "../src/lib/pipeline.js";

function arxivXml(n) {
  const entries = Array.from({ length: n }, (_, i) => `
    <entry><id>http://arxiv.org/abs/2607.${1000 + i}v1</id><title>Paper ${i}</title>
    <summary>robot learning abstract ${i}</summary><published>2026-07-06T00:00:00Z</published>
    <link rel="alternate" href="http://arxiv.org/abs/2607.${1000 + i}v1"/></entry>`).join("");
  return `<feed xmlns="http://www.w3.org/2005/Atom">${entries}</feed>`;
}

let realFetch;
beforeEach(() => {
  realFetch = globalThis.fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

function stubFetch(n) {
  globalThis.fetch = async (url) => {
    if (String(url).includes("export.arxiv.org")) {
      return { ok: true, status: 200, headers: new Map(), text: async () => arxivXml(n) };
    }
    return { ok: true, status: 200, headers: new Map(), json: async () => ({}), text: async () => "" };
  };
}

const baseConfig = () =>
  normalizeConfig({
    interests: [
      { id: "i1", name: "Robotics", keywords: ["robot"], arxiv: { enabled: true, categories: ["cs.RO"] } },
    ],
    cadence: "weekly",
    ai: { provider: "off" },
    maxItemsPerRun: 60,
    perSourceLimit: 50,
  });

test("automated first run seeds without flooding", async () => {
  stubFetch(5);
  const cfg = baseConfig(); // lastRollupISO null
  const r = await runPipeline(cfg, { mode: "rollup", getSeen: () => null });
  assert.equal(r.seeded, true);
  assert.equal(r.itemCount, 0);
  assert.ok(r.seenUpdates.i1.ids.length === 5);
});

test("manual run produces a digest even on a cold start", async () => {
  stubFetch(5);
  const cfg = baseConfig();
  const r = await runPipeline(cfg, { mode: "manual", getSeen: () => null });
  assert.equal(r.seeded, false);
  assert.equal(r.itemCount, 5);
  assert.equal(r.groups[0].interest, "Robotics");
});

test("dedupe: a second run with persisted seen yields no new items", async () => {
  stubFetch(5);
  const seen = new Map();
  const cfg = baseConfig();
  const r1 = await runPipeline(cfg, { mode: "manual", getSeen: (id) => seen.get(id) || null });
  seen.set("i1", r1.seenUpdates.i1);
  cfg.lastRollupISO = r1.generatedISO;
  const r2 = await runPipeline(cfg, { mode: "manual", getSeen: (id) => seen.get(id) || null });
  assert.equal(r2.itemCount, 0);
});

test("snapshot mode ignores the seen-set (Fetch now always shows a full current view)", async () => {
  stubFetch(5);
  const seen = new Map();
  const cfg = baseConfig();
  // First a delta run to populate the seen-set + a recent lastRollupISO.
  const r1 = await runPipeline(cfg, { mode: "manual", getSeen: (id) => seen.get(id) || null });
  seen.set("i1", r1.seenUpdates.i1);
  cfg.lastRollupISO = r1.generatedISO;
  // A delta run now returns 0 (all seen); a SNAPSHOT still returns everything recent.
  const delta = await runPipeline(cfg, { mode: "manual", getSeen: (id) => seen.get(id) || null });
  assert.equal(delta.itemCount, 0);
  const snap = await runPipeline(cfg, { mode: "manual", snapshot: true, getSeen: (id) => seen.get(id) || null });
  assert.equal(snap.itemCount, 5);
  assert.deepEqual(snap.seenUpdates, {}); // snapshot writes no seen state
});

test("maxItemsPerRun caps how many items are summarized/scored", async () => {
  stubFetch(20);
  const cfg = baseConfig();
  cfg.maxItemsPerRun = 8;
  const r = await runPipeline(cfg, { mode: "manual", getSeen: () => null });
  assert.equal(r.itemCount, 8);
});

test("hot mode surfaces only items clearing the sensitivity threshold", async () => {
  stubFetch(5);
  const cfg = baseConfig();
  cfg.lastRollupISO = new Date().toISOString(); // not first run
  cfg.hotAlerts.sensitivity = 100; // impossible bar -> nothing hot
  const r = await runPipeline(cfg, { mode: "hot", getSeen: () => null });
  assert.equal(r.hotItems.length, 0);
});
