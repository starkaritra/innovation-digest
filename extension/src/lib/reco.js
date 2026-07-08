/**
 * Click-based personalization (the "recommendation" layer). Fully on-device and private.
 *
 * When you open an item, we nudge a local affinity model: which sources you engage with, and which
 * terms show up in things you read. Future items are then boosted toward that profile. This is a
 * lightweight online model (decayed counts), not a black box — you can inspect or reset it.
 */
import { tokenize } from "./ranking.js";

export const MIN_OPENS = 3; // below this the signal is too weak — personalization stays off
const DECAY = 0.98; // gently forget old preferences on each update
const MAX_TERMS = 400; // cap the term vocabulary so storage stays bounded

export function emptyModel() {
  return { termAffinity: {}, sourceAffinity: {}, opens: 0, updatedISO: null };
}

/** Update the model when the user opens an item. Mutates + returns the model. */
export function updateModelOnOpen(model, item, nowISO = new Date().toISOString()) {
  const m = model && typeof model === "object" ? model : emptyModel();
  m.termAffinity ||= {};
  m.sourceAffinity ||= {};
  // decay existing weights so preferences drift with you
  for (const k in m.termAffinity) m.termAffinity[k] *= DECAY;
  for (const k in m.sourceAffinity) m.sourceAffinity[k] *= DECAY;

  if (item.source) m.sourceAffinity[item.source] = (m.sourceAffinity[item.source] || 0) + 1;
  const terms = new Set(tokenize(`${item.title} ${item.abstract || item.summary || ""}`));
  for (const t of terms) m.termAffinity[t] = (m.termAffinity[t] || 0) + 1;

  // prune to the strongest MAX_TERMS
  const entries = Object.entries(m.termAffinity);
  if (entries.length > MAX_TERMS) {
    entries.sort((a, b) => b[1] - a[1]);
    m.termAffinity = Object.fromEntries(entries.slice(0, MAX_TERMS));
  }
  m.opens = (m.opens || 0) + 1;
  m.updatedISO = nowISO;
  return m;
}

/**
 * Build a personalization scorer from the model. Returns a function (item) -> 0..1, or null when
 * there isn't enough history yet (so ranking excludes the signal entirely).
 */
export function makePersonalFn(model) {
  if (!model || (model.opens || 0) < MIN_OPENS) return null;
  const termAff = model.termAffinity || {};
  const srcAff = model.sourceAffinity || {};
  const maxTerm = Math.max(1, ...Object.values(termAff));
  const maxSrc = Math.max(1, ...Object.values(srcAff));
  return (item) => {
    const terms = tokenize(`${item.title} ${item.abstract || item.summary || ""}`);
    let termScore = 0;
    if (terms.length) {
      let sum = 0;
      for (const t of terms) sum += (termAff[t] || 0) / maxTerm;
      termScore = Math.min(1, sum / Math.sqrt(terms.length)); // dampen long docs
    }
    const srcScore = (srcAff[item.source] || 0) / maxSrc;
    return Math.max(0, Math.min(1, 0.6 * termScore + 0.4 * srcScore));
  };
}
