/**
 * Headless live verification of the pipeline against REAL source APIs (no browser).
 * Run: npm run verify
 */
import { normalizeConfig } from "../src/lib/config.js";
import { runPipeline } from "../src/lib/pipeline.js";

const config = normalizeConfig({
  interests: [
    {
      name: "LLM reasoning",
      keywords: ["chain of thought", "reasoning", "large language model"],
      arxiv: { enabled: true, categories: ["cs.CL"] },
      hackerNews: { enabled: true },
      github: { enabled: true },
      reddit: { enabled: true, subreddits: ["MachineLearning"] },
      articleSources: ["openai", "google-deepmind", "huggingface"],
    },
    {
      name: "Robotics",
      keywords: ["robot learning", "manipulation"],
      arxiv: { enabled: true, categories: ["cs.RO"] },
      github: { enabled: true },
    },
  ],
  cadence: "weekly",
  hotAlerts: { enabled: true, sensitivity: 60 },
  ai: { provider: "off" }, // no key in CI; abstracts path
  perSourceLimit: 8,
  maxItemsPerRun: 40,
});

const seenStore = new Map();

console.log("Running pipeline (mode=manual) against live APIs…\n");
const t0 = Date.now();
const result = await runPipeline(config, {
  mode: "manual",
  getSeen: (id) => seenStore.get(id) || null,
});

console.log(`Provider: ${result.provider}  |  items: ${result.itemCount}  |  ${Date.now() - t0}ms\n`);
for (const g of result.groups) {
  console.log(`### ${g.interest} (${g.items.length})`);
  for (const it of g.items.slice(0, 6)) {
    const eng = JSON.stringify(it.engagement);
    console.log(`  [${String(it.score).padStart(3)}] ${it.source.padEnd(15)} ${it.title.slice(0, 70)}`);
    if (eng !== "{}") console.log(`        engagement=${eng}`);
  }
  console.log("");
}

console.log(`HOT (score >= ${config.hotAlerts.sensitivity}): ${result.hotItems.length}`);
for (const it of result.hotItems.slice(0, 8)) {
  console.log(`  [${it.score}] ${it.source}: ${it.title.slice(0, 70)}`);
}

if (result.errors.length) {
  console.log("\nSource errors (isolated, non-fatal):");
  for (const e of result.errors) console.log(`  - ${e.source}${e.interest ? `/${e.interest}` : ""}: ${e.detail}`);
}

// Persist seen, then prove dedupe: a second identical run should yield 0 new items.
for (const [id, upd] of Object.entries(result.seenUpdates)) seenStore.set(id, upd);
config.lastRollupISO = result.generatedISO;

console.log("\n--- Second run (dedupe check) ---");
const r2 = await runPipeline(config, { mode: "manual", getSeen: (id) => seenStore.get(id) || null });
console.log(`Second run new items: ${r2.itemCount} (expect 0 — everything already seen)`);
