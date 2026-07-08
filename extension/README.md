# Innovation Digest — Chrome MV3 extension

Pick the research/tech topics you care about. Get a **scheduled digest** — plus optional **“hot”
alerts** — delivered as **browser notifications**. Everything runs **locally in your browser**:
no server to deploy, no email, no account, no keys required.

> Fetches from **arXiv · Semantic Scholar · RSS/Atom · Hacker News · GitHub · Reddit**, dedupes
> against what you've already seen, scores each item for *salience*, and only notifies you when
> there's something new (and, for hot alerts, something genuinely notable).

---

## How it works

```
chrome.alarms ──► background service worker
                    │
                    ├─ scheduled roll-up  (your cadence: daily / weekly / monthly)
                    └─ hot check          (every few hours, silent unless something clears the bar)
                          │
        fetch each source (isolated) ─► dedupe ─► cap ─► summarize ─► score ─► group by interest
                          │
                          └─► chrome.notifications (one roll-up ping)  ─► click opens the digest page
```

- **Config page** (`options.html`) — the crux. Define interests, per-source selectors, global
  cadence, hot-alert sensitivity, and the (optional) AI provider.
- **Digest page** (`digest.html`) — your inbox: items grouped by interest, sorted by salience, with
  a separate 🔥 Hot tab.
- **Popup** — quick status, top items, “Fetch now”, and links to the digest / settings.

Nothing is ever sent anywhere except directly to the public source APIs (and, if you opt in, to
Google's Gemini endpoint with **your** key).

---

## Sources & the “hot” signal

| Source | Auth | “Hot” signal |
|---|---|---|
| arXiv | none | keyword match + recency |
| Semantic Scholar | optional | citations + keyword match |
| RSS / Atom feeds | none | keyword match + recency |
| Hacker News (Algolia) | none | points + comments |
| GitHub (Search API) | none | stars |
| Reddit (`.json`) | none | score + comments |
| Article & news (RSS) | none | curated org blogs & science mags — Google Research/DeepMind, OpenAI, MS Research, NVIDIA, AWS, Hugging Face, MIT/Stanford/Berkeley, CERN Courier, NASA, ESA, Nature, Quanta, IEEE Spectrum… |

### Ranking & matching

Each item gets a **0–100 salience score** from a transparent, weighted average over only the signals
it actually has (so papers aren't penalized for lacking engagement):

- **Lexical relevance — BM25** (the search-engine standard): term-frequency saturation + IDF over the
  batch, title field-boosted. Replaces naive keyword counting.
- **Freshness** — exponential time-decay (half-life tied to your cadence).
- **Engagement prior** — log-scaled, source-normalized (HN points, GitHub stars, Reddit score…).
- **Semantic match (optional)** — with a Gemini key, cosine similarity of embeddings (`text-embedding-004`)
  catches synonyms/paraphrases keywords miss.
- **Personalization (optional)** — a private, on-device model learns from which items you *open* (term +
  source affinity) and boosts similar items. Kicks in after a few clicks.

Every item carries a `rankParts` breakdown for explainability. The scheduled digest sorts by score;
hot alerts fire only above your **sensitivity** slider.

### Delivery surfaces

- **Digest** — the scheduled roll-up, paginated (5/10/25 per page), filter by interest.
- **Live** — article/news (RSS) sources polled frequently and surfaced as they arrive, with an unread
  count on the toolbar icon (separate from the scheduled digest).
- **Hot** — the salience-gated alerts.

> **Reddit note:** Reddit's `.json` endpoints work from a real browser but often reject requests
> from data-center IPs (so headless/CI runs may see a 403). It's isolated — a failing source never
> aborts a run; it's just reported. **Anthropic** and **Meta AI** no longer expose public RSS, so
> they're not in the article catalog (add a custom feed if you have a bridge).

---

## Summaries — a free fallback ladder (all optional)

The extension picks the **best available** summarizer automatically:

1. **On-device Chrome AI** (Gemini Nano) — zero key, fully private, free. Requires a recent Chrome
   with the built-in AI model available.
2. **Your free Gemini key** — paste an [AI Studio key](https://aistudio.google.com/apikey). Free
   tier; note Google may use free-tier prompts to improve models, so avoid private feeds.
3. **Abstracts / snippets** — no AI at all. Always works.

Set the provider to **Auto** (recommended), or pin one. With AI off, items show their title +
abstract and ranking uses keyword match + engagement + recency.

---

## Install (load unpacked)

```bash
cd extension
npm install
npm run build      # bundles into ./dist  (esbuild flattens fast-xml-parser into the service worker)
```

1. Open `chrome://extensions`, enable **Developer mode**.
2. **Load unpacked** → select the **`extension/dist`** folder.
3. Click the toolbar icon → **Settings**, add an interest, enable some sources, **Save & fetch now**.
4. Open the **digest** to see results; the first *automated* run only records a baseline (so you're
   never flooded), then you're notified as genuinely-new items appear.

There is a build step because a MV3 service worker has no module resolution or `DOMParser`, so the
XML parser must be bundled in.

---

## Permissions (least privilege)

| Permission | Why |
|---|---|
| `storage` | your config (sync) + dedupe state, digest, and hot log (local) |
| `alarms` | periodic scheduled roll-up + hot checks |
| `notifications` | the roll-up / hot-alert pings |
| `host_permissions` (fixed source hosts) | fetch arXiv / S2 / HN / GitHub / Reddit / Gemini + the curated article-feed hosts (Google Research/DeepMind, OpenAI, Hugging Face, MIT, NASA, Nature, …) |
| `optional_host_permissions` | requested **only** for the specific origins of any *custom* RSS feeds you add, on the Save gesture |

No `tabs`, `cookies`, `scripting`, or content-script access.

---

## Develop / verify

```bash
npm test       # node --test — 35 unit + integration tests (no network)
npm run verify # runs the REAL pipeline against live arXiv/HN/GitHub/Reddit (headless proof)
npm run build  # -> ./dist
```

`src/lib/*` are pure ES modules (global `fetch` + `fast-xml-parser`), so the whole
fetch → dedupe → score → summarize pipeline runs and is tested in Node; only alarms, notifications,
and the pages need a real browser.

---

## Project layout

```
extension/
├── manifest.json            # MV3, least-privilege
├── build.mjs                # esbuild bundle -> dist/
├── src/
│   ├── background.js        # service worker: alarms, run orchestration, notifications, messaging
│   ├── options.{html,css,js}  # config page (the crux)
│   ├── digest.{html,css,js}   # digest / hot inbox viewer
│   ├── popup.{html,css,js}    # quick view
│   └── lib/
│       ├── config.js        # versioned config schema + normalization
│       ├── storage.js       # chrome.storage (sync config / local state)
│       ├── pipeline.js      # orchestrator (pure, Node-testable)
│       ├── dedupe.js  score.js  summarize.js  util.js  constants.js
│       └── sources/         # arxiv, semanticscholar, rss, hackernews, github, reddit, xml, index
├── scripts/verify-pipeline.mjs
└── test/                    # node --test
```
