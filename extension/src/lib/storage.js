/**
 * chrome.storage layer for the self-contained extension.
 *  - config  -> storage.sync  (small; syncs across the user's Chrome). Falls back to local on quota.
 *  - seen    -> storage.local (per-interest dedupe sets; can be large).
 *  - digest  -> storage.local (the latest rendered digest of record).
 *  - hotlog  -> storage.local (recent hot-alert items, capped).
 *
 * chrome is read lazily from globalThis so pure logic stays unit-testable elsewhere.
 */
import { normalizeConfig, DEFAULT_CONFIG } from "./config.js";

export const CONFIG_KEY = "config";
export const SEEN_KEY = "seen";
export const DIGEST_KEY = "digest";
export const DIGEST_ARCHIVE_KEY = "digest.archive";
export const HOTLOG_KEY = "hotlog";
export const ROLLING_KEY = "rolling.log";
export const ROLLING_UNREAD_KEY = "rolling.unread";
export const RECO_KEY = "reco.model";
// The Gemini API key is a SECRET: kept in storage.local ONLY (never storage.sync, never inside the
// synced/exported config blob), so it can't propagate across devices or leak via a shared config.
export const SECRET_GEMINI_KEY = "secret.geminiKey";
const HOTLOG_MAX = 100;
const ROLLING_MAX = 200;

function c() {
  const api = globalThis.chrome;
  if (!api?.storage) throw new Error("chrome.storage unavailable (must run in an extension context).");
  return api;
}

async function getGeminiKey() {
  const api = c();
  return (await api.storage.local.get(SECRET_GEMINI_KEY))[SECRET_GEMINI_KEY] || "";
}

async function setGeminiKey(key) {
  const api = c();
  if (key) await api.storage.local.set({ [SECRET_GEMINI_KEY]: key });
  else await api.storage.local.remove(SECRET_GEMINI_KEY);
}

export async function getConfig() {
  const api = c();
  const fromSync = await api.storage.sync.get(CONFIG_KEY);
  let raw = fromSync[CONFIG_KEY];
  if (!raw) raw = (await api.storage.local.get(CONFIG_KEY))[CONFIG_KEY];
  const cfg = raw ? normalizeConfig(raw) : { ...DEFAULT_CONFIG, ai: { ...DEFAULT_CONFIG.ai } };
  // Re-inject the secret key from its separate local store (never lives in the synced blob).
  cfg.ai.geminiApiKey = await getGeminiKey();
  return cfg;
}

export async function setConfig(config) {
  const api = c();
  const normalized = normalizeConfig(config);
  // Peel off the secret before persisting the config anywhere.
  const key = normalized.ai.geminiApiKey;
  await setGeminiKey(key);
  const toStore = { ...normalized, ai: { ...normalized.ai, geminiApiKey: "" } };
  try {
    await api.storage.sync.set({ [CONFIG_KEY]: toStore });
    await api.storage.local.remove(CONFIG_KEY);
  } catch {
    await api.storage.local.set({ [CONFIG_KEY]: toStore });
  }
  return normalized; // returned in-memory copy keeps the key for the caller's convenience
}

export async function getSeen(interestId, ns = "rollup") {
  const api = c();
  const all = (await api.storage.local.get(SEEN_KEY))[SEEN_KEY] || {};
  const nsMap = all[ns] || {};
  return nsMap[interestId] || null;
}

/** Merge a batch of {interestId: prunedSeen} into the stored seen map for a namespace (single write). */
export async function saveSeenBatch(updates, ns = "rollup") {
  const api = c();
  const all = (await api.storage.local.get(SEEN_KEY))[SEEN_KEY] || {};
  const nsMap = all[ns] || {};
  for (const [id, val] of Object.entries(updates)) nsMap[id] = val;
  all[ns] = nsMap;
  await api.storage.local.set({ [SEEN_KEY]: all });
}

export async function getDigest() {
  const api = c();
  return (await api.storage.local.get(DIGEST_KEY))[DIGEST_KEY] || null;
}

export async function setDigest(digest) {
  await c().storage.local.set({ [DIGEST_KEY]: digest });
}

// ---- dated digest archive (history + TTL) ----
export async function getDigestArchive() {
  return (await c().storage.local.get(DIGEST_ARCHIVE_KEY))[DIGEST_ARCHIVE_KEY] || [];
}

export async function setDigestArchive(archive) {
  await c().storage.local.set({ [DIGEST_ARCHIVE_KEY]: archive });
}

export async function getHotLog() {
  const api = c();
  return (await api.storage.local.get(HOTLOG_KEY))[HOTLOG_KEY] || [];
}

/** Prepend new hot items (dedup by id), cap the log. */
export async function addHotItems(items) {
  const api = c();
  const existing = (await api.storage.local.get(HOTLOG_KEY))[HOTLOG_KEY] || [];
  const seen = new Set(existing.map((i) => i.id));
  const fresh = items.filter((i) => !seen.has(i.id));
  const merged = [...fresh, ...existing].slice(0, HOTLOG_MAX);
  await api.storage.local.set({ [HOTLOG_KEY]: merged });
  return fresh.length;
}

// ---- live rolling feed ----
export async function getRollingLog() {
  return (await c().storage.local.get(ROLLING_KEY))[ROLLING_KEY] || [];
}

/** Prepend new rolling items (dedup by id), cap, and bump the unread counter. */
export async function addRollingItems(items) {
  const api = c();
  const existing = (await api.storage.local.get(ROLLING_KEY))[ROLLING_KEY] || [];
  const seen = new Set(existing.map((i) => i.id));
  const fresh = items.filter((i) => !seen.has(i.id));
  if (!fresh.length) return 0;
  const merged = [...fresh, ...existing].slice(0, ROLLING_MAX);
  const unread = ((await api.storage.local.get(ROLLING_UNREAD_KEY))[ROLLING_UNREAD_KEY] || 0) + fresh.length;
  await api.storage.local.set({ [ROLLING_KEY]: merged, [ROLLING_UNREAD_KEY]: unread });
  return fresh.length;
}

export async function getRollingUnread() {
  return (await c().storage.local.get(ROLLING_UNREAD_KEY))[ROLLING_UNREAD_KEY] || 0;
}

export async function markRollingRead() {
  await c().storage.local.set({ [ROLLING_UNREAD_KEY]: 0 });
}

// ---- personalization model ----
export async function getRecoModel() {
  return (await c().storage.local.get(RECO_KEY))[RECO_KEY] || null;
}

export async function setRecoModel(model) {
  await c().storage.local.set({ [RECO_KEY]: model });
}

// ---- reset / clear helpers (user-facing "reset" controls) ----
/** Forget the on-device personalization model (click-affinity). */
export async function clearRecoModel() {
  await c().storage.local.remove(RECO_KEY);
}

/** Delete the current digest + the dated archive (history). */
export async function clearDigestHistory() {
  await c().storage.local.remove([DIGEST_KEY, DIGEST_ARCHIVE_KEY]);
}

/** Clear the live rolling feed + hot log + unread badge counter. */
export async function clearFeeds() {
  await c().storage.local.remove([ROLLING_KEY, ROLLING_UNREAD_KEY, HOTLOG_KEY]);
}

/** Wipe dedupe state so the next run re-surfaces everything (a fresh start without losing config). */
export async function clearSeen() {
  await c().storage.local.remove(SEEN_KEY);
}
