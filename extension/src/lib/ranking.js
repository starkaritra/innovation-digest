/**
 * Ranking & matching engine.
 *
 * Replaces the old hand-weighted score with a principled, explainable model:
 *   - lexical relevance via BM25 (interest profile ↔ item text, title field-boosted, IDF over the batch)
 *   - freshness via exponential time-decay (half-life tied to the run's cadence)
 *   - quality prior via log-scaled, source-normalized engagement
 *   - optional semantic similarity (item._semantic, 0..1) when embeddings are available
 *   - optional personalization (from a click-affinity model) — the "recommendation" layer
 *
 * Signals are combined as a weighted average over ONLY the signals present for each item, so papers
 * (no engagement) aren't penalized for a signal they can't have — they're judged on relevance +
 * freshness (+ semantic/personal). Every item gets a `.rankParts` breakdown for explainability.
 */

const STOP = new Set(
  ("a an the of for and or to in on at by with from as is are was were be been being this that these " +
    "those it its into via using use used we our you your they their he she his her but not no using " +
    "can could should would may might will shall do does did done how what why when where which who whom " +
    "than then them over under about above below new approach method results paper study toward towards")
    .split(" "),
);

export function tokenize(text) {
  const m = String(text || "").toLowerCase().match(/[a-z0-9][a-z0-9+#.-]*/g);
  if (!m) return [];
  return m.filter((t) => t.length > 2 && !STOP.has(t));
}

function termFreq(terms) {
  const m = new Map();
  for (const t of terms) m.set(t, (m.get(t) || 0) + 1);
  return m;
}

const TITLE_BOOST = 3;

/** Build a BM25 corpus (per-doc term-freqs, IDF, average length) over the current batch of items. */
export function buildCorpus(items) {
  const docs = new Map();
  const df = new Map();
  let totalLen = 0;
  for (const it of items) {
    const tt = tokenize(it.title);
    const at = tokenize(it.abstract);
    const terms = [];
    for (let i = 0; i < TITLE_BOOST; i++) terms.push(...tt);
    terms.push(...at);
    const tf = termFreq(terms);
    docs.set(it.id, { tf, len: terms.length });
    totalLen += terms.length;
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  }
  const N = docs.size || 1;
  const idf = new Map();
  for (const [t, f] of df) idf.set(t, Math.log(1 + (N - f + 0.5) / (f + 0.5)));
  return { docs, idf, avgdl: totalLen / N || 1, N };
}

export function bm25(queryTerms, doc, corpus, k1 = 1.5, b = 0.75) {
  if (!doc) return 0;
  let s = 0;
  for (const qt of queryTerms) {
    const f = doc.tf.get(qt);
    if (!f) continue;
    const idf = corpus.idf.get(qt) ?? 0;
    s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (doc.len / corpus.avgdl))));
  }
  return s;
}

/** Squash a raw BM25 score into [0,1]. */
function lexical01(raw) {
  return raw <= 0 ? 0 : raw / (raw + 4);
}

export function engagementRaw(item) {
  const e = item.engagement || {};
  switch (item.source) {
    case "hackernews":
      return (e.points || 0) + 2 * (e.comments || 0);
    case "reddit":
      return (e.score || 0) + 2 * (e.comments || 0);
    case "github":
      return e.stars || 0;
    case "semanticscholar":
      return e.citations || 0;
    default:
      return 0;
  }
}
const ENGAGEMENT_SOURCES = new Set(["hackernews", "reddit", "github", "semanticscholar"]);
function engagement01(item) {
  const raw = engagementRaw(item);
  return raw <= 0 ? 0 : Math.min(1, Math.log10(1 + raw) / 3);
}

function recency01(item, nowMs, halfLifeHours) {
  if (!item.publishedISO) return null; // absent -> excluded from the average
  const ageH = (nowMs - new Date(item.publishedISO).getTime()) / 36e5;
  if (ageH <= 0) return 1;
  return Math.pow(0.5, ageH / halfLifeHours);
}

const WEIGHTS = { lexical: 0.4, recency: 0.2, engagement: 0.2, semantic: 0.18, personal: 0.12 };

/** Weighted average over ONLY present (non-null) signals; returns 0..1. */
function combine(signals) {
  let num = 0;
  let den = 0;
  for (const [k, v] of Object.entries(signals)) {
    if (v == null) continue;
    const w = WEIGHTS[k];
    num += w * v;
    den += w;
  }
  return den === 0 ? 0 : num / den;
}

export function interestProfileTerms(interest) {
  return tokenize([...(interest.keywords || []), interest.name].join(" "));
}

/**
 * Score one item against an interest given a prebuilt corpus.
 * @param {object} opts { nowMs, halfLifeHours, personalFn?(item)->0..1|null }
 */
export function scoreOne(item, interest, corpus, queryTerms, opts = {}) {
  const nowMs = opts.nowMs ?? Date.now();
  const halfLifeHours = opts.halfLifeHours ?? 72;
  const lex = lexical01(bm25(queryTerms, corpus.docs.get(item.id), corpus));
  const rec = recency01(item, nowMs, halfLifeHours);
  const eng = ENGAGEMENT_SOURCES.has(item.source) ? engagement01(item) : null;
  const sem = typeof item._semantic === "number" ? Math.max(0, Math.min(1, item._semantic)) : null;
  const per = opts.personalFn ? opts.personalFn(item) : null;
  const parts = { lexical: lex, recency: rec, engagement: eng, semantic: sem, personal: per };
  const score = Math.round(100 * combine(parts));
  return { score, parts };
}

/**
 * Rank a batch of items belonging to one interest: builds the corpus, scores each, sorts desc.
 * Mutates items with `.score` and `.rankParts`.
 */
export function rankItems(items, interest, opts = {}) {
  const corpus = buildCorpus(items);
  const queryTerms = opts.queryTerms || interestProfileTerms(interest);
  for (const it of items) {
    const { score, parts } = scoreOne(it, interest, corpus, queryTerms, opts);
    it.score = score;
    it.rankParts = parts;
  }
  return items.sort((a, b) => b.score - a.score);
}
