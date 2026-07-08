/**
 * Dated digest archive with a configurable TTL. Each calendar day gets one entry (the digest state
 * as of the latest run that day). Old entries are pruned past `ttlDays` so storage stays bounded and
 * the user controls retention. Pure + testable; storage.js wraps it.
 */

export function dayKey(iso = new Date().toISOString()) {
  return new Date(iso).toISOString().slice(0, 10); // YYYY-MM-DD (UTC)
}

/**
 * Upsert today's entry and prune anything older than the TTL.
 * @param {Array} archive existing entries (newest-first)
 * @param {object} digest the current digest ({generatedISO,itemCount,groups})
 * @param {number} ttlDays retention window
 * @param {string} today day key (for testing); defaults to now
 * @param {number} nowMs (for testing)
 */
export function upsertArchive(archive, digest, ttlDays, today = dayKey(), nowMs = Date.now()) {
  const entry = {
    day: today,
    generatedISO: digest?.generatedISO || new Date(nowMs).toISOString(),
    itemCount: digest?.itemCount || 0,
    groups: digest?.groups || [],
  };
  const rest = (Array.isArray(archive) ? archive : []).filter((e) => e.day !== today);
  const next = [entry, ...rest].sort((a, b) => (a.day < b.day ? 1 : -1));
  const cutoffMs = nowMs - ttlDays * 24 * 60 * 60 * 1000;
  const cutoffDay = dayKey(new Date(cutoffMs).toISOString());
  return next.filter((e) => e.day >= cutoffDay);
}

/** Prune without upserting (e.g. when the TTL is lowered). */
export function pruneArchive(archive, ttlDays, nowMs = Date.now()) {
  const cutoffDay = dayKey(new Date(nowMs - ttlDays * 864e5).toISOString());
  return (Array.isArray(archive) ? archive : []).filter((e) => e.day >= cutoffDay);
}
