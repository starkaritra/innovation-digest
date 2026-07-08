/** Toolbar popup — compact status + top items + actions. */
import { getConfig, getDigest } from "./lib/storage.js";
import { SOURCE_LABELS } from "./lib/constants.js";

const $ = (s) => document.querySelector(s);

function tier(score) {
  if (score >= 80) return "t-hot";
  if (score >= 60) return "t-high";
  if (score >= 40) return "t-mid";
  return "t-low";
}

function openPage(page) {
  chrome.tabs.create({ url: chrome.runtime.getURL(page) });
  window.close();
}

async function load() {
  const cfg = await getConfig();
  if (!cfg.interests?.length) {
    $("#status").textContent = "No interests yet — open Settings to add some.";
    $("#top").replaceChildren();
    return;
  }
  const status = await chrome.runtime.sendMessage({ type: "getStatus" }).catch(() => null);
  const digest = await getDigest();
  const parts = [];
  if (status?.status) {
    const s = status.status;
    parts.push(`${s.itemCount} item${s.itemCount === 1 ? "" : "s"}`);
    parts.push(s.generatedISO ? new Date(s.generatedISO).toLocaleString() : "not fetched yet");
    if (s.hotEnabled) parts.push("hot alerts on");
  }
  $("#status").textContent = parts.join(" · ") || "Ready.";

  const top = $("#top");
  top.replaceChildren();
  const items = (digest?.groups || [])
    .flatMap((g) => g.items)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
  if (!items.length) {
    top.appendChild(Object.assign(document.createElement("p"), { className: "empty", textContent: "No items yet — press Fetch now." }));
    return;
  }
  for (const it of items) {
    const row = document.createElement("div");
    row.className = "row";
    const sc = document.createElement("span");
    sc.className = `badge score ${tier(it.score)}`;
    sc.textContent = String(it.score);
    const dot = document.createElement("span");
    dot.className = `src-dot src-${it.source}`;
    dot.title = it.source === "rss" ? it.feedName || "Article" : SOURCE_LABELS[it.source] || it.source;
    const a = document.createElement("a");
    a.href = it.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = it.title;
    a.title = it.title;
    a.addEventListener("click", () => {
      chrome.runtime
        .sendMessage({
          type: "trackOpen",
          item: { id: it.id, source: it.source, title: it.title, abstract: it.summary || "", interest: it.interest },
        })
        .catch(() => {});
    });
    row.append(sc, dot, a);
    top.appendChild(row);
  }
}

$("#fetch").addEventListener("click", async () => {
  const btn = $("#fetch");
  btn.disabled = true;
  btn.innerHTML = '<span class="spin"></span> Fetching…';
  try {
    await chrome.runtime.sendMessage({ type: "runNow" });
    await load();
  } finally {
    btn.disabled = false;
    btn.textContent = "Fetch now";
  }
});
$("#open").addEventListener("click", () => openPage("digest.html"));
$("#settings").addEventListener("click", () => openPage("options.html"));

load().catch((e) => ($("#status").textContent = e.message));
