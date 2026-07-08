/**
 * MV3 background service worker — the engine of the self-contained extension.
 *
 * chrome.alarms drive three periodic jobs:
 *   - scheduled roll-up on the global cadence (daily/weekly/monthly at sendHourLocal)
 *   - optional "hot" checks that stay silent unless an item clears the salience bar
 *   - a live "rolling" feed that polls article/news (RSS) sources frequently and surfaces them
 * Results are delivered as chrome.notifications + a toolbar badge (no email). Quiet by default.
 */
import { CADENCE_HOURS } from "./lib/config.js";
import { runPipeline } from "./lib/pipeline.js";
import { mergeDigests } from "./lib/merge.js";
import { upsertArchive } from "./lib/archive.js";
import { detectChromeAI } from "./lib/summarize.js";
import { computeSemanticSimilarities } from "./lib/embeddings.js";
import { makePersonalFn, updateModelOnOpen } from "./lib/reco.js";
import {
  getConfig,
  setConfig,
  getSeen,
  saveSeenBatch,
  setDigest,
  getDigest,
  getDigestArchive,
  setDigestArchive,
  addHotItems,
  addRollingItems,
  getRollingUnread,
  markRollingRead,
  getRecoModel,
  setRecoModel,
} from "./lib/storage.js";

const ALARM_ROLLUP = "rollup";
const ALARM_HOT = "hot";
const ALARM_ROLLING = "rolling";
const DIGEST_PAGE = "digest.html";

async function scheduleAlarms() {
  const cfg = await getConfig();
  await chrome.alarms.create(ALARM_ROLLUP, { periodInMinutes: 60, delayInMinutes: 1 });
  if (cfg.hotAlerts.enabled) {
    await chrome.alarms.create(ALARM_HOT, {
      periodInMinutes: Math.max(30, cfg.hotAlerts.checkEveryHours * 60),
      delayInMinutes: 2,
    });
  } else {
    await chrome.alarms.clear(ALARM_HOT);
  }
  if (cfg.rolling.enabled) {
    await chrome.alarms.create(ALARM_ROLLING, {
      periodInMinutes: Math.max(30, cfg.rolling.everyMinutes),
      delayInMinutes: 1,
    });
  } else {
    await chrome.alarms.clear(ALARM_ROLLING);
  }
}

/** Is the scheduled roll-up due now? Fires at ~sendHourLocal once per cadence window. */
export function isRollupDue(cfg, now = new Date()) {
  if (now.getHours() !== cfg.sendHourLocal) return false;
  if (!cfg.lastRollupISO) return true;
  const elapsedH = (now.getTime() - Date.parse(cfg.lastRollupISO)) / 36e5;
  return elapsedH >= CADENCE_HOURS[cfg.cadence] * 0.9;
}

function notify(id, { title, message, contextMessage }) {
  chrome.notifications.create(id, {
    type: "basic",
    iconUrl: chrome.runtime.getURL("icons/icon128.png"),
    title,
    message,
    contextMessage,
    priority: 1,
  });
}

async function updateBadge() {
  const unread = await getRollingUnread();
  await chrome.action.setBadgeBackgroundColor({ color: "#ea580c" });
  await chrome.action.setBadgeText({ text: unread > 0 ? (unread > 99 ? "99+" : String(unread)) : "" });
}

/** Build the optional ranking signals (semantic embeddings + click personalization) for a run. */
async function scoringDeps(cfg) {
  const deps = {};
  if (cfg.ai.geminiApiKey && cfg.ai.provider !== "off") {
    deps.computeSemantic = (items, interest) => computeSemanticSimilarities(items, interest, cfg);
  }
  const personalFn = makePersonalFn(await getRecoModel());
  if (personalFn) deps.personalFn = personalFn;
  return deps;
}

// --- seen preload cache: pipeline's getSeen is sync, so we preload the namespace first. -------
let seenCache = {};
async function preloadSeen(cfg, ns) {
  seenCache = {};
  await Promise.all(cfg.interests.map(async (it) => (seenCache[it.id] = await getSeen(it.id, ns))));
}

/** Persist the current digest and upsert today's dated archive entry (pruned to the TTL). */
async function storeDigest(cfg, digest) {
  await setDigest(digest);
  const archive = upsertArchive(await getDigestArchive(), digest, cfg.digestTtlDays);
  await setDigestArchive(archive);
}

/** Run the scheduled roll-up (delta, accumulates) or a manual snapshot ("Fetch now" = full view). */
async function runRollup(mode = "rollup") {
  const cfg = await getConfig();
  const snapshot = mode === "manual";
  if (!snapshot) await preloadSeen(cfg, "rollup");
  const result = await runPipeline(cfg, {
    mode,
    snapshot,
    getSeen: (id) => seenCache[id] ?? null,
    ...(await scoringDeps(cfg)),
  });

  if (snapshot) {
    // "Fetch now" shows a full current snapshot; it doesn't touch the seen-set or the schedule.
    await storeDigest(cfg, result);
    return { itemCount: result.itemCount, seeded: false, provider: result.provider, snapshot: true };
  }

  await saveSeenBatch(result.seenUpdates, "rollup");
  cfg.lastRollupISO = result.generatedISO;
  await setConfig(cfg);
  if (!result.seeded) {
    // Accumulate into the stored digest so a 0-new run never blanks the page.
    await storeDigest(cfg, mergeDigests(await getDigest(), result));
  }

  if (result.seeded) {
    notify("rollup-seed", {
      title: "Innovation Digest is set up",
      message: "Baseline recorded. You'll be notified when genuinely-new items appear.",
    });
  } else if (result.itemCount > 0) {
    const top = result.groups.slice(0, 3).map((g) => `${g.interest} (${g.items.length})`).join(", ");
    notify(`rollup-${Date.now()}`, {
      title: `${result.itemCount} new item${result.itemCount === 1 ? "" : "s"} in your digest`,
      message: top,
      contextMessage: "Click to open your digest",
    });
  }
  return { itemCount: result.itemCount, seeded: result.seeded, provider: result.provider };
}

/** Run a hot check. Silent unless an item clears the sensitivity threshold. */
async function runHot() {
  const cfg = await getConfig();
  if (!cfg.hotAlerts.enabled) return { hot: 0 };
  await preloadSeen(cfg, "hot");
  const result = await runPipeline(cfg, {
    mode: "hot",
    getSeen: (id) => seenCache[id] ?? null,
    ...(await scoringDeps(cfg)),
  });
  await saveSeenBatch(result.seenUpdates, "hot");
  cfg.lastHotCheckISO = result.generatedISO;
  await setConfig(cfg);

  const hot = result.hotItems || [];
  if (hot.length && (await addHotItems(hot)) > 0) {
    const lead = hot[0];
    notify(`hot-${Date.now()}`, {
      title: hot.length === 1 ? `🔥 ${lead.title}` : `🔥 ${hot.length} hot items`,
      message: hot.length === 1 ? `${lead.source} · score ${lead.score}` : lead.title,
      contextMessage: "Click to open your digest",
    });
  }
  return { hot: hot.length };
}

/** Poll article/news (RSS) sources and append new items to the live rolling feed. */
async function runRolling() {
  const cfg = await getConfig();
  if (!cfg.rolling.enabled) return { added: 0 };
  await preloadSeen(cfg, "rolling");
  const result = await runPipeline(cfg, {
    mode: "rolling",
    sourceFilter: new Set(["rss"]),
    getSeen: (id) => seenCache[id] ?? null,
    ...(await scoringDeps(cfg)),
  });
  await saveSeenBatch(result.seenUpdates, "rolling");
  cfg.lastRollingISO = result.generatedISO;
  await setConfig(cfg);

  const items = (result.groups || []).flatMap((g) => g.items);
  items.sort((a, b) => new Date(b.publishedISO || 0) - new Date(a.publishedISO || 0));
  const added = items.length ? await addRollingItems(items) : 0;
  await updateBadge();
  return { added };
}

// --- wiring -----------------------------------------------------------------------------------
chrome.runtime.onInstalled.addListener(() => {
  scheduleAlarms();
  updateBadge();
});
chrome.runtime.onStartup.addListener(() => {
  scheduleAlarms();
  updateBadge();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  try {
    if (alarm.name === ALARM_ROLLUP) {
      if (isRollupDue(await getConfig())) await runRollup("rollup");
    } else if (alarm.name === ALARM_HOT) {
      await runHot();
    } else if (alarm.name === ALARM_ROLLING) {
      await runRolling();
    }
  } catch (e) {
    console.error("alarm handler failed", alarm.name, e);
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if ((area === "sync" || area === "local") && changes.config) scheduleAlarms();
});

chrome.notifications.onClicked.addListener((id) => {
  chrome.tabs.create({ url: chrome.runtime.getURL(DIGEST_PAGE) });
  chrome.notifications.clear(id);
});

// Record a click-open into the personalization model (private, on-device).
async function trackOpen(item) {
  if (!item) return;
  const model = updateModelOnOpen((await getRecoModel()) || undefined, item);
  await setRecoModel(model);
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      if (msg?.type === "runNow") sendResponse({ ok: true, result: await runRollup("manual") });
      else if (msg?.type === "runHotNow") sendResponse({ ok: true, result: await runHot() });
      else if (msg?.type === "runRollingNow") sendResponse({ ok: true, result: await runRolling() });
      else if (msg?.type === "trackOpen") {
        await trackOpen(msg.item);
        sendResponse({ ok: true });
      } else if (msg?.type === "markRollingRead") {
        await markRollingRead();
        await updateBadge();
        sendResponse({ ok: true });
      } else if (msg?.type === "getStatus") {
        const cfg = await getConfig();
        const digest = await getDigest();
        const model = await getRecoModel();
        sendResponse({
          ok: true,
          status: {
            lastRollupISO: cfg.lastRollupISO,
            lastHotCheckISO: cfg.lastHotCheckISO,
            lastRollingISO: cfg.lastRollingISO,
            cadence: cfg.cadence,
            hotEnabled: cfg.hotAlerts.enabled,
            rollingEnabled: cfg.rolling.enabled,
            chromeAI: detectChromeAI(),
            hasGeminiKey: Boolean(cfg.ai.geminiApiKey),
            personalizedOpens: model?.opens || 0,
            unread: await getRollingUnread(),
            itemCount: digest?.itemCount ?? 0,
            generatedISO: digest?.generatedISO ?? null,
          },
        });
      } else sendResponse({ ok: false, error: "unknown message" });
    } catch (e) {
      sendResponse({ ok: false, error: e.message });
    }
  })();
  return true;
});
