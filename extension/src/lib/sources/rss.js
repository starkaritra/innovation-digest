/** RSS 2.0 / Atom 1.0 feed source. Each feed is isolated; one bad feed never aborts a run. */
import { fetchWithTimeout, makeItem, stripHtml, toISO } from "../util.js";
import { asArray, nodeText, parseXml } from "./xml.js";

function atomLink(entry) {
  let fallback = "";
  for (const l of asArray(entry.link)) {
    const href = typeof l["@_href"] === "string" ? l["@_href"] : "";
    if (!href) continue;
    if (!fallback) fallback = href;
    const rel = typeof l["@_rel"] === "string" ? l["@_rel"] : "";
    if (rel === "" || rel === "alternate") return href;
  }
  return fallback;
}

export function parseFeed(xml, interest, feed) {
  const feedUrl = typeof feed === "string" ? feed : feed.url;
  const feedName = typeof feed === "string" ? null : feed.name;
  const doc = parseXml(xml);
  const items = [];
  const channel = doc.rss?.channel || {};
  const channelName = feedName || nodeText(channel.title) || nodeText(doc.feed?.title) || null;
  const rssItems = asArray(channel.item);
  if (rssItems.length) {
    for (const it of rssItems) {
      const link = nodeText(it.link);
      const guid = nodeText(it.guid) || link;
      if (!guid) continue;
      const item = makeItem({
        id: `rss:${guid}`,
        title: nodeText(it.title),
        abstract: stripHtml(nodeText(it.description) || nodeText(it["content:encoded"])),
        url: link || feedUrl,
        source: "rss",
        interest: interest.name,
        authors: [nodeText(it.author) || nodeText(it["dc:creator"])].filter(Boolean),
        publishedISO: toISO(nodeText(it.pubDate) || nodeText(it["dc:date"])),
        links: link ? [{ label: "Link", url: link }] : [],
      });
      item.feedName = channelName;
      items.push(item);
    }
    return items;
  }
  const entries = asArray(doc.feed?.entry);
  for (const e of entries) {
    const link = atomLink(e);
    const id = nodeText(e.id) || link;
    if (!id) continue;
    const item = makeItem({
      id: `rss:${id}`,
      title: nodeText(e.title),
      abstract: stripHtml(nodeText(e.summary) || nodeText(e.content)),
      url: link || feedUrl,
      source: "rss",
      interest: interest.name,
      authors: asArray(e.author).map((a) => nodeText(a.name)).filter(Boolean),
      publishedISO: toISO(nodeText(e.updated) || nodeText(e.published)),
      links: link ? [{ label: "Link", url: link }] : [],
    });
    item.feedName = channelName;
    items.push(item);
  }
  return items;
}

async function fetchOneFeed(feed, interest, sinceMs) {
  const feedUrl = typeof feed === "string" ? feed : feed.url;
  if (!/^https?:\/\//i.test(feedUrl)) return { items: [], error: `invalid feed URL: ${feedUrl}` };
  let res;
  try {
    res = await fetchWithTimeout(feedUrl, {
      headers: {
        Accept:
          "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
      },
      timeoutMs: 8000,
    });
  } catch (e) {
    return { items: [], error: `${feedUrl}: ${e.name === "AbortError" ? "timeout" : e.message}` };
  }
  if (!res.ok) return { items: [], error: `${feedUrl}: HTTP ${res.status}` };
  const body = await res.text();
  const looksXml = /^\s*<\?xml|<rss|<feed/i.test(body);
  const ctype = (res.headers.get("content-type") || "").toLowerCase();
  if (!looksXml && !ctype.includes("xml")) {
    return { items: [], error: `${feedUrl}: not a feed (got ${ctype || "unknown"})` };
  }
  const items = parseFeed(body, interest, feed).filter(
    (it) => !it.publishedISO || new Date(it.publishedISO).getTime() >= sinceMs,
  );
  return { items, error: null };
}

/**
 * Fetch a list of feeds (strings or {url,name}), isolating errors per feed.
 */
export async function fetchFeeds(interest, sinceMs, feeds) {
  const list = feeds || interest.feeds || [];
  if (!list.length) return { items: [], error: null };
  const results = await Promise.all(list.map((f) => fetchOneFeed(f, interest, sinceMs)));
  const items = results.flatMap((r) => r.items);
  const errs = results.map((r) => r.error).filter(Boolean);
  return { items, error: errs.length ? errs.join("; ") : null };
}
