/**
 * Hacker News via the Algolia HN Search API (no key, JSON, CORS-friendly).
 * Engagement signal: points + num_comments. https://hn.algolia.com/api
 */
import { fetchWithTimeout, makeItem, toISO } from "../util.js";

const ENDPOINT = "https://hn.algolia.com/api/v1/search_by_date";

export function buildQuery(interest) {
  const kw = (interest.keywords || []).filter((k) => k.trim());
  return kw.length ? kw.join(" ") : interest.name.trim() || null;
}

export function mapHits(data, interest) {
  const hits = Array.isArray(data?.hits) ? data.hits : [];
  const items = [];
  for (const h of hits) {
    const id = h.objectID;
    if (!id) continue;
    const title = h.title || h.story_title || "";
    if (!title) continue;
    const hnUrl = `https://news.ycombinator.com/item?id=${id}`;
    const target = h.url || hnUrl;
    const links = [{ label: "Discussion", url: hnUrl }];
    if (h.url) links.unshift({ label: "Link", url: h.url });
    items.push(
      makeItem({
        id: `hn:${id}`,
        title,
        abstract: h.story_text || h._highlightResult?.title?.value || "",
        url: target,
        source: "hackernews",
        interest: interest.name,
        authors: h.author ? [h.author] : [],
        publishedISO: h.created_at || toISO(h.created_at_i ? h.created_at_i * 1000 : null),
        links,
        engagement: { points: h.points || 0, comments: h.num_comments || 0 },
      }),
    );
  }
  return items;
}

export async function fetchHackerNews(interest, sinceMs, limit) {
  const q = buildQuery(interest);
  if (!q) return { items: [], error: null };
  const params = new URLSearchParams({
    query: q,
    tags: "story",
    // Make every query word OPTIONAL so multiple keywords behave as OR (broad recall); the
    // hotness score + include/exclude filters handle precision afterwards.
    optionalWords: q,
    hitsPerPage: String(Math.min(Math.max(limit, 1), 100)),
    numericFilters: `created_at_i>${Math.floor(sinceMs / 1000)}`,
  });
  const res = await fetchWithTimeout(`${ENDPOINT}?${params}`, { timeoutMs: 8000 });
  if (!res.ok) return { items: [], error: `Hacker News HTTP ${res.status}` };
  return { items: mapHits(await res.json(), interest), error: null };
}
