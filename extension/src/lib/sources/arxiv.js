/** arXiv Atom API source. No key. Recency via submittedDate range + client-side window filter. */
import { fetchWithTimeout, makeItem, tidy, toISO } from "../util.js";
import { asArray, nodeText, parseXml } from "./xml.js";

const ENDPOINT = "https://export.arxiv.org/api/query";

function stamp(d) {
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return (
    `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
    `${p(d.getUTCHours())}${p(d.getUTCMinutes())}`
  );
}

/** Strip version + URL prefix so v2 of a seen paper doesn't re-alert. */
export function bareId(idUrl) {
  const m = /arxiv\.org\/abs\/(.+)$/i.exec(String(idUrl).trim());
  const raw = m ? m[1] : String(idUrl).trim();
  return raw.replace(/v\d+$/i, "");
}

export function buildQuery(interest) {
  if (interest.arxiv?.query?.trim()) return interest.arxiv.query.trim();
  const kw = (interest.keywords || []).filter((k) => k.trim());
  const cats = (interest.arxiv?.categories || []).filter((c) => c.trim());
  const parts = [];
  if (kw.length) {
    const expr = kw.map((k) => `all:"${k.trim()}"`).join(" OR ");
    parts.push(kw.length > 1 ? `(${expr})` : expr);
  }
  if (cats.length) {
    const expr = cats.map((c) => `cat:${c.trim()}`).join(" OR ");
    parts.push(cats.length > 1 ? `(${expr})` : expr);
  }
  return parts.length ? parts.join(" AND ") : null;
}

export function parseEntries(xml, interest) {
  const doc = parseXml(xml);
  const feed = doc.feed || {};
  const entries = asArray(feed.entry);
  const items = [];
  for (const e of entries) {
    const idUrl = nodeText(e.id);
    if (!idUrl) continue;
    let primaryUrl = idUrl;
    const links = [];
    for (const l of asArray(e.link)) {
      const href = typeof l["@_href"] === "string" ? l["@_href"] : "";
      if (!href) continue;
      if (l["@_title"] === "pdf") links.push({ label: "PDF", url: href });
      else if (l["@_rel"] === "alternate") primaryUrl = href;
    }
    links.unshift({ label: "Abstract", url: primaryUrl });
    items.push(
      makeItem({
        id: `arxiv:${bareId(idUrl)}`,
        title: nodeText(e.title),
        abstract: nodeText(e.summary),
        url: primaryUrl,
        source: "arxiv",
        interest: interest.name,
        authors: asArray(e.author).map((a) => nodeText(a.name)).filter(Boolean),
        publishedISO: toISO(nodeText(e.published) || nodeText(e.updated)),
        links,
      }),
    );
  }
  return items;
}

export async function fetchArxiv(interest, sinceMs, limit) {
  const q = buildQuery(interest);
  if (!q) return { items: [], error: null };
  const since = new Date(sinceMs);
  const dateFilter = `submittedDate:[${stamp(since)} TO ${stamp(new Date())}]`;
  const params = new URLSearchParams({
    search_query: `(${q}) AND ${dateFilter}`,
    sortBy: "submittedDate",
    sortOrder: "descending",
    start: "0",
    max_results: String(Math.min(Math.max(limit, 1), 100)),
  });
  const res = await fetchWithTimeout(`${ENDPOINT}?${params}`, { timeoutMs: 9000 });
  if (!res.ok) return { items: [], error: `arXiv HTTP ${res.status}` };
  const items = parseEntries(await res.text(), interest).filter(
    (it) => !it.publishedISO || new Date(it.publishedISO).getTime() >= sinceMs - 36e5,
  );
  return { items, error: null };
}
