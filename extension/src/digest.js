/** Digest viewer — ranked, paginated, with Source + Interest filters and dated history browsing. */
import { getDigest, getHotLog, getRollingLog, getDigestArchive } from "./lib/storage.js";
import { SOURCE_LABELS } from "./lib/constants.js";

const $ = (s) => document.querySelector(s);
const SOURCE_ORDER = ["arxiv", "semanticscholar", "hackernews", "github", "reddit", "rss"];
const sourceLabel = (src) => (src === "rss" ? "Articles" : SOURCE_LABELS[src] || src);

const state = {
  view: "digest", // "digest" | "live" | "hot"
  source: "all",
  filter: "all", // interest
  pageSize: 10,
  page: 1,
  selectedDay: "latest",
  latest: null,
  archive: [],
  hotItems: [],
  liveItems: [],
  meta: "",
};

// ---------- helpers ----------
function tier(score) {
  if (score >= 80) return "t-hot";
  if (score >= 60) return "t-high";
  if (score >= 40) return "t-mid";
  return "t-low";
}
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function link(label, href, cls) {
  const a = el("a", cls, label);
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}
function sourceName(it) {
  if (it.source === "rss") return it.feedName || "Article";
  return SOURCE_LABELS[it.source] || it.source;
}
function relativeTime(iso) {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
}
function engagementText(it) {
  const e = it.engagement || {};
  const bits = [];
  if (e.points != null) bits.push(`${e.points} pts`);
  if (e.stars != null) bits.push(`★ ${e.stars}`);
  if (e.score != null && it.source === "reddit") bits.push(`▲ ${e.score}`);
  if (e.comments != null) bits.push(`${e.comments} comments`);
  if (e.citations) bits.push(`${e.citations} cited`);
  return bits.join(" · ");
}
function trackOpen(it) {
  chrome.runtime
    .sendMessage({
      type: "trackOpen",
      item: { id: it.id, source: it.source, title: it.title, abstract: it.summary || "", interest: it.interest },
    })
    .catch(() => {});
}

function rankTooltip(parts) {
  if (!parts) return "";
  const pct = (v) => (v == null ? "—" : `${Math.round(v * 100)}%`);
  return (
    `Why this score:\n` +
    `• relevance (BM25): ${pct(parts.lexical)}\n` +
    `• freshness: ${pct(parts.recency)}\n` +
    `• engagement: ${pct(parts.engagement)}\n` +
    `• semantic: ${pct(parts.semantic)}\n` +
    `• personalized: ${pct(parts.personal)}`
  );
}

function renderItem(it, showInterest, useRelative) {
  const row = el("article", "item");
  const top = el("div", "item-top");
  const chip = el("span", `chip ${tier(it.score)}`, String(it.score));
  if (it.rankParts) {
    chip.title = rankTooltip(it.rankParts);
    chip.classList.add("has-why");
  }
  top.appendChild(chip);
  const src = el("span", "src");
  src.appendChild(el("span", `src-dot src-${it.source}`));
  src.appendChild(el("span", null, sourceName(it)));
  top.appendChild(src);
  if (showInterest && it.interest) top.appendChild(el("span", "interest-tag", it.interest));
  row.appendChild(top);

  const title = link(it.title, it.url, "item-title");
  title.addEventListener("click", () => trackOpen(it));
  row.appendChild(title);
  if (it.summary) row.appendChild(el("p", "summary", it.summary));

  const meta = el("div", "item-meta");
  const eng = engagementText(it);
  if (eng) meta.appendChild(el("span", null, eng));
  const timeStr = useRelative ? relativeTime(it.publishedISO) : it.publishedISO ? new Date(it.publishedISO).toLocaleDateString() : "";
  if (timeStr) {
    if (eng) meta.appendChild(el("span", "sep", "·"));
    meta.appendChild(el("span", null, timeStr));
  }
  if (it.links?.length) {
    const links = el("span", "links");
    for (const l of it.links.slice(0, 3)) links.appendChild(link(l.label, l.url));
    if (eng || timeStr) meta.appendChild(el("span", "sep", "·"));
    meta.appendChild(links);
  }
  row.appendChild(meta);
  return row;
}

// ---------- data ----------
function itemsFromDigest(digest) {
  return (digest?.groups || []).flatMap((g) => g.items).sort((a, b) => b.score - a.score);
}
function activeDigestItems() {
  if (state.selectedDay === "latest") return itemsFromDigest(state.latest);
  return itemsFromDigest(state.archive.find((e) => e.day === state.selectedDay));
}
/** Unfiltered items for the active tab (digest for the selected day, or the hot / live logs). */
function viewItems() {
  if (state.view === "hot") return state.hotItems;
  if (state.view === "live") return state.liveItems;
  return activeDigestItems();
}
function baseItems() {
  let items = viewItems();
  if (state.source !== "all") items = items.filter((i) => i.source === state.source);
  if (state.filter !== "all") items = items.filter((i) => i.interest === state.filter);
  return items;
}

// ---------- pagination ----------
function pageModel(current, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, pages, current, current - 1, current + 1]);
  const nums = [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const model = [];
  let prev = 0;
  for (const n of nums) {
    if (n - prev > 1) model.push("…");
    model.push(n);
    prev = n;
  }
  return model;
}
function render() {
  const inDigest = state.view === "digest";
  $("#dateWrap").style.display = inDigest ? "" : "none"; // dated history is digest-only
  $("#sourceWrap").style.display = "";
  $("#filterWrap").style.display = "";

  const items = baseItems();
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / state.pageSize));
  if (state.page > pages) state.page = pages;
  const start = (state.page - 1) * state.pageSize;

  const list = $("#list");
  list.replaceChildren();
  const showInterest = state.view !== "digest" || state.filter === "all";
  const useRelative = state.view === "live";
  for (const it of items.slice(start, start + state.pageSize)) list.appendChild(renderItem(it, showInterest, useRelative));

  $("#empty").hidden = total > 0;
  list.hidden = total === 0;

  const pager = $("#pager");
  pager.hidden = total === 0;
  if (total > 0) {
    $("#range").textContent = `${start + 1}–${Math.min(start + state.pageSize, total)} of ${total}`;
    const pagesEl = $("#pages");
    pagesEl.replaceChildren();
    const nav = (label, target, opts = {}) => {
      const b = el("button", "pgbtn" + (opts.active ? " active" : ""), label);
      b.disabled = Boolean(opts.disabled);
      if (!opts.disabled && target) b.addEventListener("click", () => goto(target));
      return b;
    };
    pagesEl.appendChild(nav("‹", state.page - 1, { disabled: state.page <= 1 }));
    for (const p of pageModel(state.page, pages)) {
      if (p === "…") pagesEl.appendChild(el("span", "pgbtn gap", "…"));
      else pagesEl.appendChild(nav(String(p), p, { active: p === state.page }));
    }
    pagesEl.appendChild(nav("›", state.page + 1, { disabled: state.page >= pages }));
  }

  $("#meta").textContent = state.meta;
}
function goto(page) {
  state.page = page;
  render();
  $(".viewhead")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------- filter builders ----------
function buildSources() {
  const sel = $("#sourceSel");
  const items = viewItems();
  const counts = new Map();
  for (const it of items) counts.set(it.source, (counts.get(it.source) || 0) + 1);
  const present = [...counts.keys()].sort(
    (a, b) => (SOURCE_ORDER.indexOf(a) + 1 || 99) - (SOURCE_ORDER.indexOf(b) + 1 || 99),
  );
  sel.replaceChildren();
  sel.appendChild(new Option(`All (${items.length})`, "all"));
  for (const src of present) sel.appendChild(new Option(`${sourceLabel(src)} (${counts.get(src)})`, src));
  if (![...sel.options].some((o) => o.value === state.source)) state.source = "all";
  sel.value = state.source;
}
function buildFilter() {
  const sel = $("#filter");
  const items = viewItems();
  const counts = new Map();
  for (const it of items) counts.set(it.interest, (counts.get(it.interest) || 0) + 1);
  sel.replaceChildren();
  sel.appendChild(new Option(`All interests (${items.length})`, "all"));
  for (const [name, n] of counts) sel.appendChild(new Option(`${name} (${n})`, name));
  if (![...sel.options].some((o) => o.value === state.filter)) state.filter = "all";
  sel.value = state.filter;
}
function buildDates() {
  const sel = $("#dateSel");
  sel.replaceChildren();
  sel.appendChild(new Option("Latest", "latest"));
  for (const e of state.archive) {
    const label = new Date(e.day + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    sel.appendChild(new Option(`${label} (${e.itemCount})`, e.day));
  }
  sel.value = state.selectedDay;
}

async function load() {
  const [digest, hotLog, rollingLog, archive] = await Promise.all([
    getDigest(),
    getHotLog(),
    getRollingLog(),
    getDigestArchive(),
  ]);
  state.latest = digest;
  state.archive = archive || [];
  state.hotItems = hotLog || [];
  state.liveItems = rollingLog || [];
  if (digest) {
    const when = digest.generatedISO ? new Date(digest.generatedISO).toLocaleString() : "—";
    state.meta = `${digest.itemCount} item(s) · updated ${when}`;
    if (digest.errors?.length) state.meta += ` · ${digest.errors.length} note(s)`;
  } else {
    state.meta = "No digest yet";
  }
  await updateLiveBadge();
  buildDates();
  buildSources();
  buildFilter();
  render();
}

async function updateLiveBadge() {
  const badge = $("#liveBadge");
  const status = await chrome.runtime.sendMessage({ type: "getStatus" }).catch(() => null);
  const unread = status?.status?.unread || 0;
  badge.hidden = unread === 0;
  badge.textContent = unread > 99 ? "99+" : String(unread);
}

// ---------- events ----------
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", async () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    state.view = tab.dataset.tab;
    state.page = 1;
    buildSources();
    buildFilter();
    render();
    if (state.view === "live") {
      await chrome.runtime.sendMessage({ type: "markRollingRead" }).catch(() => {});
      $("#liveBadge").hidden = true;
    }
  });
});
$("#sourceSel").addEventListener("change", (e) => {
  state.source = e.target.value;
  state.page = 1;
  render();
});
$("#filter").addEventListener("change", (e) => {
  state.filter = e.target.value;
  state.page = 1;
  render();
});
$("#dateSel").addEventListener("change", (e) => {
  state.selectedDay = e.target.value;
  state.page = 1;
  buildSources();
  buildFilter();
  render();
});
$("#pageSize").addEventListener("change", (e) => {
  state.pageSize = Number(e.target.value);
  state.page = 1;
  render();
});
$("#refresh").addEventListener("click", async () => {
  const btn = $("#refresh");
  btn.disabled = true;
  btn.innerHTML = '<span class="spin"></span> Fetching…';
  try {
    await chrome.runtime.sendMessage({ type: "runNow" });
    state.selectedDay = "latest";
    await load();
  } finally {
    btn.disabled = false;
    btn.textContent = "Fetch now";
  }
});

load();
