/**
 * Summarization with a free fallback ladder:
 *   on-device Chrome AI  ->  user's free Gemini key  ->  abstracts (no AI, always works).
 *
 * `resolveProvider` picks the best available option given the config and the runtime. Each provider
 * returns a Map<id, {summary, relevance?}>; the pipeline fills any gaps with a trimmed abstract, so
 * the digest always renders even if AI fails. Testable via injected `fetchImpl` / `scope`.
 */

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
export const BATCH_SIZE = 10;

const SYSTEM =
  "You are a research analyst writing a concise digest. For each item, write ONE short paragraph " +
  "(2-4 sentences): what it is, why it matters, and its relevance to the given topic. Also rate its " +
  "relevance to the topic from 0 to 1. Be factual; do not invent findings. Return ONLY a JSON array.";

/** Is Chrome's built-in on-device AI (Prompt API) available in this runtime? */
export function detectChromeAI(scope = globalThis) {
  return typeof scope.LanguageModel !== "undefined" || Boolean(scope.ai?.languageModel);
}

/** Decide which provider to use. @returns {"chrome"|"gemini"|"off"} */
export function resolveProvider(config, scope = globalThis) {
  const p = config?.ai?.provider || "auto";
  const hasKey = Boolean(config?.ai?.geminiApiKey);
  const chrome = detectChromeAI(scope);
  if (p === "off") return "off";
  if (p === "chrome") return chrome ? "chrome" : "off";
  if (p === "gemini") return hasKey ? "gemini" : "off";
  // auto
  if (chrome) return "chrome";
  if (hasKey) return "gemini";
  return "off";
}

export function abstractFallback(item) {
  const a = (item.abstract || "").trim();
  return a ? a.slice(0, 600) + (a.length > 600 ? "…" : "") : "(no summary available)";
}

function buildBatchPrompt(items) {
  const payload = items.map((it) => ({
    id: it.id,
    topic: it.interest,
    title: it.title,
    abstract: (it.abstract || "(no abstract)").slice(0, 3000),
  }));
  return (
    'Summarize each item. Respond with a JSON array of {"id","summary","relevance"} (relevance 0-1). ' +
    "Keep the same ids. Items:\n" +
    JSON.stringify(payload)
  );
}

export function parseBatchResponse(text) {
  const out = new Map();
  let s = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const a = s.indexOf("[");
  const b = s.lastIndexOf("]");
  if (a !== -1 && b > a) s = s.slice(a, b + 1);
  try {
    const arr = JSON.parse(s);
    if (Array.isArray(arr)) {
      for (const el of arr) {
        if (el && typeof el.id === "string" && typeof el.summary === "string") {
          const rel = typeof el.relevance === "number" ? Math.min(1, Math.max(0, el.relevance)) : null;
          out.set(el.id, { summary: el.summary.trim(), relevance: rel });
        }
      }
    }
  } catch {
    /* leave empty -> abstract fallback */
  }
  return out;
}

function extractText(body) {
  return body?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") ?? "";
}

async function geminiBatch(items, config, fetchImpl) {
  const url = `${GEMINI_BASE}/${encodeURIComponent(config.ai.geminiModel)}:generateContent`;
  const reqBody = {
    system_instruction: { parts: [{ text: SYSTEM }] },
    contents: [{ parts: [{ text: buildBatchPrompt(items) }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 2048, responseMimeType: "application/json" },
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": config.ai.geminiApiKey },
      body: JSON.stringify(reqBody),
    });
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    return parseBatchResponse(extractText(await res.json()));
  }
  throw new Error("Gemini failed after retries");
}

async function chromeSummarize(items, scope) {
  const out = new Map();
  const factory = scope.LanguageModel || scope.ai?.languageModel;
  let session;
  try {
    session = await (factory.create ? factory.create() : factory.createTextSession());
  } catch (e) {
    throw new Error(`on-device AI unavailable: ${e.message}`);
  }
  for (const it of items) {
    try {
      const prompt =
        `Topic: ${it.interest}\nTitle: ${it.title}\nAbstract: ${(it.abstract || "").slice(0, 2000)}\n\n` +
        "Write 2-3 plain sentences: what it is and why it matters.";
      const text = await session.prompt(prompt);
      if (text && text.trim()) out.set(it.id, { summary: text.trim(), relevance: null });
    } catch {
      /* skip -> abstract fallback */
    }
  }
  try {
    session.destroy?.();
  } catch {
    /* ignore */
  }
  return out;
}

/**
 * Summarize items with the resolved provider.
 * @returns {Promise<{summaries:Map<string,{summary,relevance}>, provider:string, errors:string[]}>}
 */
export async function summarizeItems(items, config, opts = {}) {
  const scope = opts.scope || globalThis;
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const provider = opts.forceProvider || resolveProvider(config, scope);
  const summaries = new Map();
  const errors = [];
  if (!items.length || provider === "off") return { summaries, provider, errors };

  if (provider === "gemini") {
    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const batch = items.slice(i, i + BATCH_SIZE);
      try {
        for (const [id, v] of await geminiBatch(batch, config, fetchImpl)) summaries.set(id, v);
      } catch (e) {
        errors.push(`gemini batch ${Math.floor(i / BATCH_SIZE)}: ${e.message}`);
      }
    }
  } else if (provider === "chrome") {
    try {
      for (const [id, v] of await chromeSummarize(items, scope)) summaries.set(id, v);
    } catch (e) {
      errors.push(e.message);
    }
  }
  return { summaries, provider, errors };
}
