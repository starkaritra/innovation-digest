/**
 * Small shared helpers for the source fetchers and pipeline. Pure, dependency-free, and safe to run
 * in Node (tests / headless verification) or a service worker.
 */

const UA = "innovation-digest-extension/2.0 (+https://github.com; personal research digest)";

/** fetch() with an AbortController timeout so one slow host can never hang a run. */
export async function fetchWithTimeout(url, opts = {}) {
  const { timeoutMs = 8000, headers = {}, ...rest } = opts;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...rest,
      signal: ctrl.signal,
      headers: { "User-Agent": UA, ...headers },
    });
  } finally {
    clearTimeout(t);
  }
}

/** Collapse whitespace. */
export function tidy(s) {
  return String(s ?? "").replace(/\s+/g, " ").trim();
}

/** Strip HTML tags + decode a few common entities (for feed/reddit descriptions). */
export function stripHtml(s) {
  return String(s ?? "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

/** ISO string or null for a loose date input. */
export function toISO(v) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Case-insensitive: does `text` contain any of `needles`? Empty needles -> true. */
export function containsAny(text, needles) {
  if (!needles || !needles.length) return true;
  const hay = String(text ?? "").toLowerCase();
  return needles.some((n) => n && hay.includes(String(n).toLowerCase()));
}

/** Count how many distinct needles appear in text (used for keyword-match strength). */
export function countMatches(text, needles) {
  if (!needles || !needles.length) return 0;
  const hay = String(text ?? "").toLowerCase();
  let n = 0;
  for (const k of needles) {
    if (k && hay.includes(String(k).toLowerCase())) n++;
  }
  return n;
}

/**
 * Apply an interest's include/exclude keyword filters to an item's title+abstract.
 * include: item must contain at least one (AND-gate); exclude: item must contain none.
 */
export function passesFilters(item, interest) {
  const hay = `${item.title} ${item.abstract}`;
  if (interest.include?.length && !containsAny(hay, interest.include)) return false;
  if (interest.exclude?.length && containsAny(hay, interest.exclude)) return false;
  return true;
}

/** Canonical SourceItem factory so every source produces the same shape. */
export function makeItem(fields) {
  return {
    id: fields.id,
    title: tidy(fields.title) || "(untitled)",
    abstract: tidy(fields.abstract),
    url: fields.url || "",
    source: fields.source,
    interest: fields.interest,
    authors: fields.authors || [],
    publishedISO: fields.publishedISO || null,
    links: fields.links || [],
    // Raw engagement signals (undefined where a source has none, e.g. papers).
    engagement: fields.engagement || {},
  };
}
