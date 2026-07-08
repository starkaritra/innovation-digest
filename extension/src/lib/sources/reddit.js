/**
 * Reddit via the public .json endpoints (no key). Searches specific subreddits if the interest
 * lists them, else a site-wide search. Engagement signal: score (upvotes) + num_comments.
 * Reddit rate-limits aggressively without a proper User-Agent (set in util.fetchWithTimeout).
 */
import { fetchWithTimeout, makeItem, stripHtml } from "../util.js";

export function buildSearchUrl(interest, sinceMs) {
  const kw = (interest.keywords || []).filter((k) => k.trim());
  const q = kw.length ? kw.join(" ") : interest.name.trim();
  const subs = (interest.reddit?.subreddits || []).filter(Boolean);
  const params = new URLSearchParams({ sort: "new", limit: "50", raw_json: "1" });
  if (subs.length) {
    // Search within the listed subreddits.
    params.set("q", q || "");
    params.set("restrict_sr", "1");
    return `https://www.reddit.com/r/${subs.join("+")}/search.json?${params}`;
  }
  if (!q) return null;
  params.set("q", q);
  return `https://www.reddit.com/search.json?${params}`;
}

export function mapListing(data, interest, sinceMs) {
  const children = data?.data?.children;
  if (!Array.isArray(children)) return [];
  const items = [];
  for (const c of children) {
    const d = c?.data;
    if (!d?.id) continue;
    const createdMs = (d.created_utc || 0) * 1000;
    if (createdMs && createdMs < sinceMs) continue;
    const permalink = `https://www.reddit.com${d.permalink}`;
    const external = d.url && !d.url.includes("reddit.com") ? d.url : null;
    const links = [{ label: "Discussion", url: permalink }];
    if (external) links.unshift({ label: "Link", url: external });
    items.push(
      makeItem({
        id: `reddit:${d.name || d.id}`,
        title: d.title || "",
        abstract: stripHtml(d.selftext || ""),
        url: external || permalink,
        source: "reddit",
        interest: interest.name,
        authors: d.author ? [d.author] : [],
        publishedISO: createdMs ? new Date(createdMs).toISOString() : null,
        links,
        engagement: { score: d.score || 0, comments: d.num_comments || 0, subreddit: d.subreddit || "" },
      }),
    );
  }
  return items;
}

export async function fetchReddit(interest, sinceMs) {
  const url = buildSearchUrl(interest, sinceMs);
  if (!url) return { items: [], error: null };
  const res = await fetchWithTimeout(url, { headers: { Accept: "application/json" }, timeoutMs: 8000 });
  if (res.status === 429) return { items: [], error: "Reddit rate-limited (429)" };
  if (!res.ok) return { items: [], error: `Reddit HTTP ${res.status}` };
  return { items: mapListing(await res.json(), interest, sinceMs), error: null };
}
