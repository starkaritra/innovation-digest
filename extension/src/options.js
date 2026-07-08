/** Options page controller — the config editor (the crux of the product). */
import { DEFAULT_CONFIG, makeEmptyInterest, newInterestId, CADENCES } from "./lib/config.js";
import { getConfig, setConfig } from "./lib/storage.js";
import { detectChromeAI } from "./lib/summarize.js";
import { domainOptions, topicOptions, getPreset } from "./lib/taxonomy.js";
import { catalogByCategory } from "./lib/catalog.js";

const $ = (sel, root = document) => root.querySelector(sel);
const csv = (arr) => (arr || []).join(", ");
const lines = (arr) => (arr || []).join("\n");

const els = {
  interests: $("#interests"),
  noInterests: $("#noInterests"),
  addInterest: $("#addInterest"),
  cadence: $("#cadence"),
  sendHourLocal: $("#sendHourLocal"),
  digestTtlDays: $("#digestTtlDays"),
  hotEnabled: $("#hotEnabled"),
  sensitivity: $("#sensitivity"),
  sensVal: $("#sensVal"),
  checkEveryHours: $("#checkEveryHours"),
  aiProvider: $("#aiProvider"),
  aiStatus: $("#aiStatus"),
  geminiFields: $("#geminiFields"),
  geminiApiKey: $("#geminiApiKey"),
  geminiModel: $("#geminiModel"),
  rollingEnabled: $("#rollingEnabled"),
  rollingEveryMinutes: $("#rollingEveryMinutes"),
  save: $("#save"),
  runNow: $("#runNow"),
  status: $("#status"),
  tpl: $("#interestTpl"),
};

// Populate the hour dropdown 0..23.
for (let h = 0; h < 24; h++) {
  const opt = document.createElement("option");
  opt.value = String(h);
  opt.textContent = `${String(h).padStart(2, "0")}:00`;
  els.sendHourLocal.appendChild(opt);
}

function populateDomains(sel, selected) {
  sel.replaceChildren();
  sel.appendChild(new Option("— select —", ""));
  for (const { key, label } of domainOptions()) sel.appendChild(new Option(label, key));
  sel.value = selected || "";
}

function populateTopics(sel, domainKey, selected) {
  sel.replaceChildren();
  sel.appendChild(new Option("— select —", ""));
  for (const { key, label } of topicOptions(domainKey)) sel.appendChild(new Option(label, key));
  sel.value = selected || "";
}

/** Auto-fill an interest card's source selectors from the chosen domain/topic preset. */
function applyPreset(node, domainKey, topicKey) {
  const preset = getPreset(domainKey, topicKey);
  if (!preset) return;
  if (preset.arxivCategories?.length) $(".i-arxiv-cats", node).value = preset.arxivCategories.join(", ");
  if (preset.subreddits) $(".i-reddit-subs", node).value = preset.subreddits.join(", ");
  if (preset.githubLanguage) $(".i-gh-lang", node).value = preset.githubLanguage;
  const src = new Set(preset.sources || []);
  $(".s-arxiv", node).checked = src.has("arxiv");
  $(".s-hn", node).checked = src.has("hackerNews");
  $(".s-gh", node).checked = src.has("github");
  $(".s-reddit", node).checked = src.has("reddit");
  const nameEl = $(".i-name", node);
  if (!nameEl.value.trim()) {
    const t = topicOptions(domainKey).find((o) => o.key === topicKey);
    if (t) nameEl.value = t.label;
  }
}

function renderArticleSources(container, selectedKeys) {
  const selected = new Set(selectedKeys);
  container.replaceChildren();
  for (const { category, sources } of catalogByCategory()) {
    const grp = document.createElement("div");
    grp.className = "asrc-group";
    grp.appendChild(Object.assign(document.createElement("div"), { className: "asrc-cat", textContent: category }));
    for (const s of sources) {
      const lbl = document.createElement("label");
      lbl.className = "asrc-item";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.value = s.key;
      cb.checked = selected.has(s.key);
      lbl.append(cb, Object.assign(document.createElement("span"), { textContent: s.name }));
      grp.appendChild(lbl);
    }
    container.appendChild(grp);
  }
}

function collectArticleSources(node) {
  return [...node.querySelectorAll(".article-sources input:checked")].map((cb) => cb.value);
}

function renderInterest(interest) {
  const node = els.tpl.content.firstElementChild.cloneNode(true);
  node.dataset.id = interest.id || newInterestId();
  $(".i-name", node).value = interest.name || "";
  const domainSel = $(".i-domain", node);
  const topicSel = $(".i-topic", node);
  populateDomains(domainSel, interest.domain);
  populateTopics(topicSel, interest.domain, interest.topic);
  domainSel.addEventListener("change", () => populateTopics(topicSel, domainSel.value, ""));
  topicSel.addEventListener("change", () => applyPreset(node, domainSel.value, topicSel.value));
  $(".i-keywords", node).value = csv(interest.keywords);
  $(".s-arxiv", node).checked = interest.arxiv?.enabled ?? true;
  $(".i-arxiv-cats", node).value = csv(interest.arxiv?.categories);
  $(".i-arxiv-query", node).value = interest.arxiv?.query || "";
  $(".s-s2", node).checked = interest.semanticScholar?.enabled ?? false;
  $(".i-s2-query", node).value = interest.semanticScholar?.query || "";
  $(".s-hn", node).checked = interest.hackerNews?.enabled ?? false;
  $(".s-gh", node).checked = interest.github?.enabled ?? false;
  $(".i-gh-lang", node).value = interest.github?.language || "";
  $(".s-reddit", node).checked = interest.reddit?.enabled ?? false;
  $(".i-reddit-subs", node).value = csv(interest.reddit?.subreddits);
  $(".i-feeds", node).value = lines(interest.feeds);
  renderArticleSources($(".article-sources", node), interest.articleSources || []);
  $(".i-include", node).value = csv(interest.include);
  $(".i-exclude", node).value = csv(interest.exclude);
  $(".remove", node).addEventListener("click", () => {
    node.remove();
    refreshEmpty();
  });
  els.interests.appendChild(node);
}

function refreshEmpty() {
  els.noInterests.style.display = els.interests.children.length ? "none" : "block";
}

function collectInterest(node) {
  return {
    id: node.dataset.id,
    name: $(".i-name", node).value,
    domain: $(".i-domain", node).value,
    topic: $(".i-topic", node).value,
    keywords: $(".i-keywords", node).value,
    include: $(".i-include", node).value,
    exclude: $(".i-exclude", node).value,
    arxiv: {
      enabled: $(".s-arxiv", node).checked,
      categories: $(".i-arxiv-cats", node).value,
      query: $(".i-arxiv-query", node).value,
    },
    semanticScholar: { enabled: $(".s-s2", node).checked, query: $(".i-s2-query", node).value },
    hackerNews: { enabled: $(".s-hn", node).checked },
    github: { enabled: $(".s-gh", node).checked, language: $(".i-gh-lang", node).value },
    reddit: { enabled: $(".s-reddit", node).checked, subreddits: $(".i-reddit-subs", node).value },
    articleSources: collectArticleSources(node),
    feeds: $(".i-feeds", node).value,
  };
}

function collectConfig(base) {
  return {
    ...base,
    interests: [...els.interests.children].map(collectInterest),
    cadence: CADENCES.includes(els.cadence.value) ? els.cadence.value : "daily",
    sendHourLocal: Number(els.sendHourLocal.value),
    digestTtlDays: Number(els.digestTtlDays.value),
    hotAlerts: {
      enabled: els.hotEnabled.checked,
      sensitivity: Number(els.sensitivity.value),
      checkEveryHours: Number(els.checkEveryHours.value),
    },
    rolling: {
      enabled: els.rollingEnabled.checked,
      everyMinutes: Number(els.rollingEveryMinutes.value),
    },
    ai: {
      provider: els.aiProvider.value,
      geminiApiKey: els.geminiApiKey.value.trim(),
      geminiModel: els.geminiModel.value.trim() || DEFAULT_CONFIG.ai.geminiModel,
    },
  };
}

function updateAiStatus() {
  const p = els.aiProvider.value;
  els.geminiFields.style.display = p === "gemini" || p === "auto" ? "block" : "none";
  const chrome = detectChromeAI();
  let msg;
  if (p === "off") msg = "AI off — items show their title and abstract/snippet.";
  else if (p === "chrome")
    msg = chrome ? "On-device Chrome AI detected ✓" : "On-device Chrome AI not available in this browser — will fall back to abstracts.";
  else if (p === "gemini") msg = "Using your Gemini key. Free-tier prompts may be used by Google to improve models — avoid private feeds.";
  else msg = chrome
    ? "Auto: on-device Chrome AI detected ✓ (used first; falls back to your Gemini key, then abstracts)."
    : "Auto: on-device AI not detected — will use your Gemini key if set, else abstracts.";
  els.aiStatus.textContent = msg;
}

function setStatus(text, kind = "") {
  els.status.textContent = text;
  els.status.className = `status ${kind}`;
}

async function save() {
  const current = await getConfig();
  const normalized = await setConfig(collectConfig(current));
  await requestFeedPermissions(normalized);
  setStatus("Saved ✓", "ok");
  return normalized;
}

/** RSS feeds can be any origin; request host access for them on this user gesture (MV3). */
async function requestFeedPermissions(cfg) {
  const origins = [];
  for (const it of cfg.interests || []) {
    for (const url of it.feeds || []) {
      try {
        origins.push(new URL(url).origin + "/*");
      } catch {
        /* ignore malformed */
      }
    }
  }
  if (!origins.length || !chrome.permissions) return;
  try {
    const has = await chrome.permissions.contains({ origins });
    if (!has) await chrome.permissions.request({ origins });
  } catch {
    /* user declined or unsupported — feeds just won't fetch */
  }
}

async function load() {
  const cfg = await getConfig();
  els.interests.innerHTML = "";
  cfg.interests.forEach(renderInterest);
  refreshEmpty();
  els.cadence.value = cfg.cadence;
  els.sendHourLocal.value = String(cfg.sendHourLocal);
  els.digestTtlDays.value = String(cfg.digestTtlDays);
  els.hotEnabled.checked = cfg.hotAlerts.enabled;
  els.sensitivity.value = String(cfg.hotAlerts.sensitivity);
  els.sensVal.textContent = String(cfg.hotAlerts.sensitivity);
  els.checkEveryHours.value = String(cfg.hotAlerts.checkEveryHours);
  els.rollingEnabled.checked = cfg.rolling.enabled;
  els.rollingEveryMinutes.value = String(cfg.rolling.everyMinutes);
  els.aiProvider.value = cfg.ai.provider;
  els.geminiApiKey.value = cfg.ai.geminiApiKey;
  els.geminiModel.value = cfg.ai.geminiModel;
  updateAiStatus();
}

// --- events ---
els.addInterest.addEventListener("click", () => {
  renderInterest(makeEmptyInterest());
  refreshEmpty();
});
els.sensitivity.addEventListener("input", () => {
  els.sensVal.textContent = els.sensitivity.value;
});
els.aiProvider.addEventListener("change", updateAiStatus);
els.save.addEventListener("click", () => save().catch((e) => setStatus(e.message, "err")));
els.runNow.addEventListener("click", async () => {
  try {
    await save();
    setStatus("Fetching…");
    const resp = await chrome.runtime.sendMessage({ type: "runNow" });
    if (!resp?.ok) throw new Error(resp?.error || "run failed");
    const r = resp.result;
    setStatus(
      r.seeded
        ? "Baseline recorded ✓ — open the digest after the next fetch."
        : `Done ✓ — showing ${r.itemCount} recent item(s). Open the digest.`,
      "ok",
    );
  } catch (e) {
    setStatus(e.message, "err");
  }
});

load().catch((e) => setStatus(e.message, "err"));
