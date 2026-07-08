/**
 * Client-side dedupe. Replaces the Worker's KV single-writer seen-set with a plain object kept in
 * chrome.storage.local, namespaced per interest. Same guarantees: stable per-source ids, batch
 * de-duplication, and pruning to a rolling window so the set never grows forever.
 */

/** @returns {{ids:Set<string>, firstSeen:Map<string,number>}} from a stored plain object. */
export function toSeenSet(stored) {
  const ids = new Set();
  const firstSeen = new Map();
  const entries = stored && Array.isArray(stored.ids) ? stored.ids : [];
  for (const e of entries) {
    if (e && typeof e.id === "string") {
      ids.add(e.id);
      firstSeen.set(e.id, typeof e.ts === "number" ? e.ts : Date.parse(e.ts) || Date.now());
    }
  }
  return { ids, firstSeen };
}

/** Split items into genuinely-new vs already-seen; also collapses duplicate ids within the batch. */
export function filterNew(items, seen) {
  const fresh = [];
  const batch = new Set();
  for (const it of items) {
    if (seen.ids.has(it.id) || batch.has(it.id)) continue;
    batch.add(it.id);
    fresh.push(it);
  }
  return fresh;
}

/** Serialize a seen-set back to a plain object, pruning entries older than the window. */
export function pruneSeen(seen, allIds, windowDays, nowMs = Date.now()) {
  const cutoff = nowMs - windowDays * 24 * 60 * 60 * 1000;
  const ids = [];
  for (const id of allIds) {
    const ts = seen.firstSeen.get(id) ?? nowMs;
    if (ts >= cutoff) ids.push({ id, ts });
  }
  return { ids };
}
