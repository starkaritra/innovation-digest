/**
 * Optional semantic matching via Google's free embeddings model (text-embedding-004).
 * Only used when the user has set a Gemini key. Embeds the interest profile + each item and returns
 * cosine similarities in [0,1]. Degrades gracefully (returns null) on any failure, so ranking simply
 * falls back to its other signals. Testable via injected `fetchImpl`.
 */

const EMBED_URL =
  "https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:batchEmbedContents";
const MODEL = "models/text-embedding-004";
const MAX_BATCH = 90;

function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function profileText(interest) {
  return [interest.name, ...(interest.keywords || [])].filter(Boolean).join(", ");
}

async function embed(texts, apiKey, fetchImpl) {
  const body = {
    requests: texts.map((t) => ({
      model: MODEL,
      content: { parts: [{ text: t.slice(0, 8000) }] },
    })),
  };
  const res = await fetchImpl(EMBED_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`embeddings HTTP ${res.status}`);
  const json = await res.json();
  return (json.embeddings || []).map((e) => e.values || []);
}

/**
 * @returns {Promise<Map<string, number>|null>} id -> cosine similarity in [0,1], or null if disabled/failed.
 */
export async function computeSemanticSimilarities(items, interest, config, opts = {}) {
  const apiKey = config?.ai?.geminiApiKey;
  if (!apiKey || !items.length) return null;
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const batch = items.slice(0, MAX_BATCH);
  const texts = [profileText(interest), ...batch.map((it) => `${it.title}. ${it.abstract || ""}`)];
  const vecs = await embed(texts, apiKey, fetchImpl);
  if (vecs.length !== texts.length) throw new Error("embeddings count mismatch");
  const profileVec = vecs[0];
  const sims = new Map();
  for (let i = 0; i < batch.length; i++) {
    const cos = cosine(profileVec, vecs[i + 1]);
    sims.set(batch[i].id, Math.max(0, Math.min(1, cos)));
  }
  return sims;
}
