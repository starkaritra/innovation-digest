/**
 * Config schema for the self-contained Innovation Digest extension.
 *
 * The config is the crux of the product. It is a versioned object stored in chrome.storage.sync.
 * Everything is client-side now (no Worker), so this schema also carries AI provider settings and
 * the run bookkeeping (lastRollupISO / lastHotCheckISO) that used to live in Worker KV.
 */

export const CONFIG_VERSION = 2;

export const CADENCES = ["daily", "weekly", "monthly"];
export const AI_PROVIDERS = ["auto", "chrome", "gemini", "off"];

/** Cadence -> minimum elapsed hours before the roll-up is due again. */
export const CADENCE_HOURS = { daily: 24, weekly: 24 * 7, monthly: 24 * 30 };

let _uid = 0;
/** Stable-ish id for a new interest card (time + counter; only needs to be unique in one config). */
export function newInterestId() {
  return `int_${Date.now().toString(36)}_${(_uid++).toString(36)}`;
}

/** A blank interest ("what I care about") with every source present but sensibly defaulted. */
export function makeEmptyInterest() {
  return {
    id: newInterestId(),
    name: "",
    domain: "", // taxonomy domain key (e.g. "cs"); optional, organizational + preset driver
    topic: "", // taxonomy topic key (e.g. "ml"); optional
    keywords: [],
    include: [], // extra keywords that must appear (AND filter); empty = no constraint
    exclude: [], // keywords that, if present, drop the item
    arxiv: { enabled: true, categories: [], query: "" },
    semanticScholar: { enabled: false, query: "" },
    hackerNews: { enabled: false },
    github: { enabled: false, language: "" },
    reddit: { enabled: false, subreddits: [] },
    articleSources: [], // curated catalog keys (org blogs / science mags)
    feeds: [], // custom RSS/Atom URLs
  };
}

export const DEFAULT_CONFIG = Object.freeze({
  version: CONFIG_VERSION,
  interests: [],

  // Scheduled roll-up (the organized digest).
  cadence: "daily", // "daily" | "weekly" | "monthly"
  sendHourLocal: 9, // local hour (0-23) the roll-up is allowed to fire

  // Hot alerts: quiet unless an item clears the salience bar.
  hotAlerts: {
    enabled: false,
    sensitivity: 70, // 0-100; higher = only truly notable items ping
    checkEveryHours: 3,
  },

  // Live rolling feed: poll article/news (RSS) sources frequently and surface them as they arrive.
  rolling: {
    enabled: true,
    everyMinutes: 60,
  },

  // Free AI ladder: on-device Chrome AI -> user Gemini key -> abstracts.
  ai: {
    provider: "auto", // "auto" | "chrome" | "gemini" | "off"
    geminiApiKey: "", // user's own free key, stored locally; optional
    geminiModel: "gemini-2.5-flash",
  },

  // Bounds.
  maxItemsPerRun: 60, // cap items summarized/scored per run
  perSourceLimit: 25, // max items pulled from each source per interest
  seenWindowDays: 90, // rolling window for the dedupe seen-set
  digestTtlDays: 30, // retention for the dated digest archive

  // Bookkeeping (managed by the pipeline; drives window-based recency).
  lastRollupISO: null,
  lastHotCheckISO: null,
  lastRollingISO: null,
});

function asStringArray(v) {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (typeof v === "string") {
    return v
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function clampInt(v, min, max, fallback) {
  const n = Number.parseInt(v, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Normalize one raw interest object into the canonical shape (tolerant of partial input). */
export function normalizeInterest(raw) {
  const base = makeEmptyInterest();
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    id: typeof src.id === "string" && src.id ? src.id : base.id,
    name: String(src.name ?? "").trim(),
    domain: String(src.domain ?? "").trim(),
    topic: String(src.topic ?? "").trim(),
    keywords: asStringArray(src.keywords),
    include: asStringArray(src.include),
    exclude: asStringArray(src.exclude),
    arxiv: {
      enabled: src.arxiv?.enabled ?? base.arxiv.enabled,
      categories: asStringArray(src.arxiv?.categories),
      query: String(src.arxiv?.query ?? "").trim(),
    },
    semanticScholar: {
      enabled: src.semanticScholar?.enabled ?? base.semanticScholar.enabled,
      query: String(src.semanticScholar?.query ?? "").trim(),
    },
    hackerNews: { enabled: src.hackerNews?.enabled ?? base.hackerNews.enabled },
    github: {
      enabled: src.github?.enabled ?? base.github.enabled,
      language: String(src.github?.language ?? "").trim(),
    },
    reddit: {
      enabled: src.reddit?.enabled ?? base.reddit.enabled,
      subreddits: asStringArray(src.reddit?.subreddits),
    },
    articleSources: asStringArray(src.articleSources),
    feeds: asStringArray(src.feeds),
  };
}

/**
 * Merge a stored/partial config onto defaults and normalize every field. Never throws; always
 * returns a valid, complete config so the UI and pipeline can rely on the shape.
 */
export function normalizeConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const cfg = { ...DEFAULT_CONFIG, ...src };
  cfg.version = CONFIG_VERSION;
  cfg.interests = Array.isArray(src.interests) ? src.interests.map(normalizeInterest) : [];
  cfg.cadence = CADENCES.includes(src.cadence) ? src.cadence : DEFAULT_CONFIG.cadence;
  cfg.sendHourLocal = clampInt(src.sendHourLocal, 0, 23, DEFAULT_CONFIG.sendHourLocal);

  const ha = src.hotAlerts && typeof src.hotAlerts === "object" ? src.hotAlerts : {};
  cfg.hotAlerts = {
    enabled: Boolean(ha.enabled),
    sensitivity: clampInt(ha.sensitivity, 0, 100, DEFAULT_CONFIG.hotAlerts.sensitivity),
    checkEveryHours: clampInt(ha.checkEveryHours, 1, 24, DEFAULT_CONFIG.hotAlerts.checkEveryHours),
  };

  const roll = src.rolling && typeof src.rolling === "object" ? src.rolling : {};
  cfg.rolling = {
    enabled: roll.enabled ?? DEFAULT_CONFIG.rolling.enabled,
    everyMinutes: clampInt(roll.everyMinutes, 30, 720, DEFAULT_CONFIG.rolling.everyMinutes),
  };

  const ai = src.ai && typeof src.ai === "object" ? src.ai : {};
  cfg.ai = {
    provider: AI_PROVIDERS.includes(ai.provider) ? ai.provider : DEFAULT_CONFIG.ai.provider,
    geminiApiKey: String(ai.geminiApiKey ?? "").trim(),
    geminiModel: String(ai.geminiModel ?? "").trim() || DEFAULT_CONFIG.ai.geminiModel,
  };

  cfg.maxItemsPerRun = clampInt(src.maxItemsPerRun, 1, 300, DEFAULT_CONFIG.maxItemsPerRun);
  cfg.perSourceLimit = clampInt(src.perSourceLimit, 1, 100, DEFAULT_CONFIG.perSourceLimit);
  cfg.seenWindowDays = clampInt(src.seenWindowDays, 1, 365, DEFAULT_CONFIG.seenWindowDays);
  cfg.digestTtlDays = clampInt(src.digestTtlDays, 1, 365, DEFAULT_CONFIG.digestTtlDays);
  cfg.lastRollupISO = typeof src.lastRollupISO === "string" ? src.lastRollupISO : null;
  cfg.lastHotCheckISO = typeof src.lastHotCheckISO === "string" ? src.lastHotCheckISO : null;
  cfg.lastRollingISO = typeof src.lastRollingISO === "string" ? src.lastRollingISO : null;
  return cfg;
}

/** True when at least one interest has a name and one enabled source or feed. */
export function isConfigReady(cfg) {
  if (!cfg || !Array.isArray(cfg.interests) || cfg.interests.length === 0) return false;
  return cfg.interests.some((it) => it.name.trim() && interestHasSource(it));
}

export function interestHasSource(it) {
  return Boolean(
    it.arxiv?.enabled ||
      it.semanticScholar?.enabled ||
      it.hackerNews?.enabled ||
      it.github?.enabled ||
      it.reddit?.enabled ||
      (it.articleSources && it.articleSources.length) ||
      (it.feeds && it.feeds.length),
  );
}
