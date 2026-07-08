/**
 * Pipeline orchestrator (pure, storage-agnostic so it runs in Node for verification/tests).
 *
 * fetch (per interest, isolated) -> dedupe against seen -> cap -> summarize (free AI ladder) ->
 * score -> group by interest. Returns the digest plus the seen-set updates the caller must persist.
 * Quiet by default: no new items -> empty digest -> caller fires no notification.
 */
import { CADENCE_HOURS } from "./config.js";
import { fetchInterest } from "./sources/index.js";
import { toSeenSet, filterNew, pruneSeen } from "./dedupe.js";
import { summarizeItems, resolveProvider } from "./summarize.js";
import { rankItems, interestProfileTerms } from "./ranking.js";

const HOUR_MS = 36e5;

/** Compute the recency window start (ms) for this run. */
function sinceForMode(config, mode, nowMs) {
  if (mode === "hot") {
    const last = config.lastHotCheckISO ? Date.parse(config.lastHotCheckISO) : NaN;
    if (!Number.isNaN(last)) return last;
    return nowMs - config.hotAlerts.checkEveryHours * HOUR_MS;
  }
  if (mode === "rolling") {
    const last = config.lastRollingISO ? Date.parse(config.lastRollingISO) : NaN;
    if (!Number.isNaN(last)) return last;
    return nowMs - config.rolling.everyMinutes * 60 * 1000;
  }
  // rollup / manual
  const last = config.lastRollupISO ? Date.parse(config.lastRollupISO) : NaN;
  if (!Number.isNaN(last)) return last;
  return nowMs - CADENCE_HOURS[config.cadence] * HOUR_MS;
}

/** Interleave arrays round-robin so one noisy interest can't starve the cap. */
function roundRobin(groups, cap) {
  const out = [];
  let added = true;
  for (let i = 0; added && out.length < cap; i++) {
    added = false;
    for (const g of groups) {
      if (g[i] !== undefined) {
        out.push(g[i]);
        added = true;
        if (out.length >= cap) break;
      }
    }
  }
  return out;
}

function publicItem(it) {
  return {
    id: it.id,
    title: it.title,
    summary: it.summary,
    url: it.url,
    source: it.source,
    feedName: it.feedName || null,
    interest: it.interest,
    score: it.score ?? 0,
    rankParts: it.rankParts || null,
    authors: it.authors || [],
    publishedISO: it.publishedISO || null,
    engagement: it.engagement || {},
    links: it.links || [],
  };
}

/**
 * @param {object} config normalized config
 * @param {object} deps { mode:"rollup"|"hot"|"manual", nowMs, scope, fetchImpl,
 *                         getSeen(interestId)->stored, }
 * @returns {Promise<object>} digest result (see fields below)
 */
export async function runPipeline(config, deps = {}) {
  const mode = deps.mode || "manual";
  const snapshot = Boolean(deps.snapshot); // full current view: no dedupe, no seen writes
  const nowMs = deps.nowMs || Date.now();
  const nowISO = new Date(nowMs).toISOString();
  const getSeen = deps.getSeen || (() => null);
  const sinceMs = snapshot
    ? nowMs - CADENCE_HOURS[config.cadence] * HOUR_MS
    : sinceForMode(config, mode, nowMs);
  const firstRun = !config.lastRollupISO;
  const seed = !snapshot && firstRun && mode !== "manual" && mode !== "rolling";

  const errors = [];
  const perInterestNew = [];
  const seenUpdates = {};

  for (const interest of config.interests) {
    if (!interest.name.trim()) continue;
    const { items, errors: fErrors } = await fetchInterest(
      interest,
      sinceMs,
      config.perSourceLimit,
      { s2ApiKey: deps.s2ApiKey, sourceFilter: deps.sourceFilter },
    );
    for (const e of fErrors) errors.push({ ...e, interest: interest.name });

    if (snapshot) {
      // Show everything recent (dedup only within the batch); don't touch the seen-set.
      perInterestNew.push({ interest, items: filterNew(items, { ids: new Set(), firstSeen: new Map() }) });
      continue;
    }

    const seen = toSeenSet(getSeen(interest.id));
    const fresh = filterNew(items, seen);

    // Persist the pruned seen-set = previously-seen ids that are still in-window + all fetched ids.
    const allIds = new Set([...seen.ids, ...items.map((i) => i.id)]);
    for (const id of items) if (!seen.firstSeen.has(id.id)) seen.firstSeen.set(id.id, nowMs);
    seenUpdates[interest.id] = pruneSeen(seen, allIds, config.seenWindowDays, nowMs);

    perInterestNew.push({ interest, items: fresh });
  }

  if (seed) {
    return {
      mode,
      seeded: true,
      generatedISO: nowISO,
      groups: [],
      itemCount: 0,
      hotItems: [],
      provider: "off",
      errors,
      seenUpdates,
      note: "Baseline recorded. You'll get genuinely-new items from here on.",
    };
  }

  // Cap the total number of new items we summarize/score (round-robin across interests).
  const capped = roundRobin(perInterestNew.map((p) => p.items), config.maxItemsPerRun);
  const cappedIds = new Set(capped.map((i) => i.id));

  const { summaries, provider, errors: sErrors } = await summarizeItems(capped, config, {
    scope: deps.scope,
    fetchImpl: deps.fetchImpl,
  });
  for (const e of sErrors) errors.push({ source: "ai", detail: e });

  // Attach summaries + optional LLM relevance.
  for (const it of capped) {
    const s = summaries.get(it.id);
    it.summary = s?.summary || (it.abstract ? it.abstract.slice(0, 400) : "(no summary)");
    if (typeof s?.relevance === "number") it._llmRelevance = s.relevance;
  }

  // Optional semantic similarity (embeddings) — injected by the caller when a key is available.
  if (deps.computeSemantic) {
    try {
      for (const { interest, items } of perInterestNew) {
        const cappedForInterest = items.filter((i) => cappedIds.has(i.id));
        if (!cappedForInterest.length) continue;
        const sims = await deps.computeSemantic(cappedForInterest, interest);
        if (sims) for (const it of cappedForInterest) it._semantic = sims.get(it.id);
      }
    } catch (e) {
      errors.push({ source: "embeddings", detail: e.message });
    }
  }

  // Rank each interest's items with BM25 + time-decay + engagement (+ semantic/personal signals).
  const halfLifeHours = mode === "hot" ? 24 : CADENCE_HOURS[config.cadence];
  for (const { interest, items } of perInterestNew) {
    const cappedForInterest = items.filter((i) => cappedIds.has(i.id));
    rankItems(cappedForInterest, interest, {
      nowMs,
      halfLifeHours,
      queryTerms: interestProfileTerms(interest),
      personalFn: deps.personalFn || null,
    });
    for (const it of items) {
      if (!cappedIds.has(it.id)) {
        it.summary = "(not summarized — over the per-run cap)";
        it.score = 0;
      }
    }
  }

  const groups = perInterestNew
    .map(({ interest, items }) => ({
      interest: interest.name,
      items: items
        .filter((i) => cappedIds.has(i.id))
        .sort((a, b) => b.score - a.score)
        .map(publicItem),
    }))
    .filter((g) => g.items.length);

  const itemCount = groups.reduce((n, g) => n + g.items.length, 0);
  const threshold = config.hotAlerts.sensitivity;
  const hotItems = groups
    .flatMap((g) => g.items)
    .filter((i) => i.score >= threshold)
    .sort((a, b) => b.score - a.score);

  return {
    mode,
    seeded: false,
    generatedISO: nowISO,
    groups,
    itemCount,
    hotItems,
    provider: provider || resolveProvider(config, deps.scope),
    errors,
    seenUpdates,
    note: itemCount ? "" : "No new items since the last run.",
  };
}
