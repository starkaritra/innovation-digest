/**
 * GitHub via the public Search API (no key needed; unauthenticated ~10 req/min is plenty for a
 * periodic digest). We approximate "trending relevant to your interest" as recently-created repos
 * matching the keywords, sorted by stars. Engagement signal: stargazers_count.
 * https://docs.github.com/en/rest/search/search#search-repositories
 */
import { fetchWithTimeout, makeItem, toISO } from "../util.js";

const ENDPOINT = "https://api.github.com/search/repositories";

function ymd(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function buildQuery(interest, sinceMs) {
  const kw = (interest.keywords || []).filter((k) => k.trim());
  // OR the keywords (GitHub search ANDs bare terms, which is too strict for multi-keyword interests).
  const terms = kw.length
    ? kw.length > 1
      ? `(${kw.map((k) => (k.includes(" ") ? `"${k}"` : k)).join(" OR ")})`
      : kw[0]
    : interest.name.trim();
  if (!terms) return null;
  let q = `${terms} created:>${ymd(sinceMs)}`;
  if (interest.github?.language?.trim()) q += ` language:${interest.github.language.trim()}`;
  return q;
}

export function mapRepos(data, interest) {
  const repos = Array.isArray(data?.items) ? data.items : [];
  const items = [];
  for (const r of repos) {
    if (!r.id || !r.full_name) continue;
    items.push(
      makeItem({
        id: `gh:${r.id}`,
        title: r.full_name,
        abstract: r.description || "",
        url: r.html_url,
        source: "github",
        interest: interest.name,
        authors: r.owner?.login ? [r.owner.login] : [],
        publishedISO: toISO(r.created_at),
        links: [{ label: "Repo", url: r.html_url }],
        engagement: {
          stars: r.stargazers_count || 0,
          forks: r.forks_count || 0,
          language: r.language || "",
        },
      }),
    );
  }
  return items;
}

export async function fetchGitHub(interest, sinceMs, limit) {
  const q = buildQuery(interest, sinceMs);
  if (!q) return { items: [], error: null };
  const params = new URLSearchParams({
    q,
    sort: "stars",
    order: "desc",
    per_page: String(Math.min(Math.max(limit, 1), 100)),
  });
  const res = await fetchWithTimeout(`${ENDPOINT}?${params}`, {
    headers: { Accept: "application/vnd.github+json" },
    timeoutMs: 8000,
  });
  if (res.status === 403) return { items: [], error: "GitHub rate-limited (403)" };
  if (!res.ok) return { items: [], error: `GitHub HTTP ${res.status}` };
  return { items: mapRepos(await res.json(), interest), error: null };
}
