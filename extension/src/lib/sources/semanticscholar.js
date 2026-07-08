/** Semantic Scholar paper search. Key optional (config.ai has no S2 key; keyless may 429). */
import { fetchWithTimeout, makeItem, toISO } from "../util.js";

const ENDPOINT = "https://api.semanticscholar.org/graph/v1/paper/search";
const FIELDS = "title,abstract,year,publicationDate,authors,url,externalIds,citationCount";

export function buildQuery(interest) {
  if (interest.semanticScholar?.query?.trim()) return interest.semanticScholar.query.trim();
  const kw = (interest.keywords || []).filter((k) => k.trim());
  return kw.length ? kw.join(" ") : null;
}

export function mapPapers(data, interest) {
  const papers = Array.isArray(data?.data) ? data.data : [];
  const items = [];
  for (const p of papers) {
    if (!p.paperId || !p.title) continue;
    const url = p.url || `https://www.semanticscholar.org/paper/${p.paperId}`;
    const links = [{ label: "Semantic Scholar", url }];
    if (p.externalIds?.DOI) links.push({ label: "DOI", url: `https://doi.org/${p.externalIds.DOI}` });
    if (p.externalIds?.ArXiv)
      links.push({ label: "arXiv", url: `https://arxiv.org/abs/${p.externalIds.ArXiv}` });
    let publishedISO = null;
    if (p.publicationDate) publishedISO = toISO(p.publicationDate);
    else if (p.year) publishedISO = toISO(`${p.year}-01-01`);
    items.push(
      makeItem({
        id: `s2:${p.paperId}`,
        title: p.title,
        abstract: p.abstract || "",
        url,
        source: "semanticscholar",
        interest: interest.name,
        authors: (p.authors || []).map((a) => a.name).filter(Boolean),
        publishedISO,
        links,
        engagement: { citations: p.citationCount || 0 },
      }),
    );
  }
  return items;
}

export async function fetchSemanticScholar(interest, sinceMs, limit, opts = {}) {
  const q = buildQuery(interest);
  if (!q) return { items: [], error: null };
  const params = new URLSearchParams({
    query: q,
    limit: String(Math.min(Math.max(limit, 1), 100)),
    fields: FIELDS,
  });
  const headers = {};
  if (opts.s2ApiKey) headers["x-api-key"] = opts.s2ApiKey;
  const res = await fetchWithTimeout(`${ENDPOINT}?${params}`, { headers, timeoutMs: 9000 });
  if (res.status === 429) return { items: [], error: "Semantic Scholar rate-limited (429)" };
  if (!res.ok) return { items: [], error: `Semantic Scholar HTTP ${res.status}` };
  const items = mapPapers(await res.json(), interest).filter(
    (it) => !it.publishedISO || new Date(it.publishedISO).getTime() >= sinceMs,
  );
  return { items, error: null };
}
