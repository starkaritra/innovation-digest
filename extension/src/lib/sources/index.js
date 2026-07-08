/**
 * Source aggregator: given one interest, fetch every enabled source concurrently with per-source
 * isolation (one failure never aborts the run — it becomes a reported error). Applies the
 * interest's include/exclude keyword filters to the combined result.
 */
import { passesFilters } from "../util.js";
import { SOURCE_LABELS } from "../constants.js";
import { resolveFeeds } from "../catalog.js";
import { fetchArxiv } from "./arxiv.js";
import { fetchSemanticScholar } from "./semanticscholar.js";
import { fetchFeeds } from "./rss.js";
import { fetchHackerNews } from "./hackernews.js";
import { fetchGitHub } from "./github.js";
import { fetchReddit } from "./reddit.js";

export { SOURCE_LABELS };

/**
 * Fetch every enabled source for one interest, isolated. `opts.sourceFilter` (a Set of source keys,
 * e.g. new Set(["rss"])) narrows to specific sources — used by the live rolling feed (RSS only).
 * @returns {{items, errors:[{source,detail}]}}
 */
export async function fetchInterest(interest, sinceMs, limit, opts = {}) {
  const allow = opts.sourceFilter || null;
  const on = (key) => !allow || allow.has(key);
  const jobs = [];
  const add = (source, promise) => jobs.push({ source, promise });

  if (on("arxiv") && interest.arxiv?.enabled) add("arxiv", fetchArxiv(interest, sinceMs, limit));
  if (on("semanticscholar") && interest.semanticScholar?.enabled)
    add("semanticscholar", fetchSemanticScholar(interest, sinceMs, limit, opts));
  if (on("rss")) {
    const feeds = resolveFeeds(interest);
    if (feeds.length) add("rss", fetchFeeds(interest, sinceMs, feeds));
  }
  if (on("hackernews") && interest.hackerNews?.enabled)
    add("hackernews", fetchHackerNews(interest, sinceMs, limit));
  if (on("github") && interest.github?.enabled) add("github", fetchGitHub(interest, sinceMs, limit));
  if (on("reddit") && interest.reddit?.enabled) add("reddit", fetchReddit(interest, sinceMs));

  const settled = await Promise.allSettled(jobs.map((j) => j.promise));
  const items = [];
  const errors = [];
  settled.forEach((res, i) => {
    const source = jobs[i].source;
    if (res.status === "fulfilled") {
      for (const it of res.value.items) items.push(it);
      if (res.value.error) errors.push({ source, detail: res.value.error });
    } else {
      errors.push({ source, detail: res.reason?.message || String(res.reason) });
    }
  });
  return { items: items.filter((it) => passesFilters(it, interest)), errors };
}
