# Innovation Digest — Roadmap (next steps · CI/CD · Chrome Web Store release)

_Status recorded 2026-07-07. Nothing here is built yet — this is the plan to pick up later._

## 0. Where it stands today
- Self-contained MV3 extension (`extension/`), no server/email. Builds to `extension/dist` via esbuild.
- Features: 6 live sources + curated article-feed catalog; scheduled digest + live rolling feed + hot
  alerts; BM25 + time-decay + engagement ranking (+ optional Gemini embeddings + on-device click
  personalization); Source/Interest filters + dated archive with configurable TTL across all tabs.
- Quality gate: **61 unit/integration tests** (`npm test`), `npm run build` clean, verified in-browser via CDP.
- **Not** a git repo yet; version `2.0.0`.

---

## 1. Next steps (product / tech) — do before release
Priority order:
1. **Icons & branding** — replace the placeholder 16/48/128 icons with a real logo (needed for a decent store listing).
2. **First-run onboarding** — options page currently opens empty; add a "get started" hint / one preset interest so a new user sees value immediately.
3. **Reset controls** — a "Clear personalization model" button and a "Clear history/archive" button (privacy + user control). Model + archive already isolated in `storage.local`.
4. **Reddit resilience** — Reddit `.json` sometimes 403s; surface per-source errors more visibly (a small "sources with issues" note in the digest header) and consider an OAuth-app fallback later.
5. **`rankParts` "why ranked?"** — optional tooltip/expander exposing the score breakdown (lexical/recency/engagement/semantic/personal) for transparency.
6. **Options polish** — group Advanced settings (perSourceLimit, maxItemsPerRun, seenWindowDays) under a collapsible; they're not surfaced in the UI yet.
7. **Accessibility pass** — keyboard nav, aria-labels on the icon-only controls, contrast check in both themes.
8. **Cross-browser check** — verify on Chrome + Edge + Brave (all Chromium); note Firefox needs MV3 tweaks (out of scope for v1).

## 2. Housekeeping before first commit
- `git init` at `innovation-digest/`; add root `.gitignore` (`extension/node_modules/`, `extension/dist/`, `*.zip`, `.DS_Store`).
- Author: **Aritra Das <aritradas0303@gmail.com>** only — no Co-authored-by / AI trailers.
- Add `LICENSE` (repo convention elsewhere = Apache-2.0; decide per this project) + `CHANGELOG.md`.
- Push to GitHub **only after an explicit pre-publish report + approval**.

---

## 3. CI/CD plan (GitHub Actions)
Two workflows at repo root `.github/workflows/`. All npm steps run in `working-directory: extension`.

### `ci.yml` — on every push + PR
- setup-node 20 (cache npm, `cache-dependency-path: extension/package-lock.json`)
- `npm ci` → `npm test` (the 61 tests) → `npm run build` (esbuild bundle must succeed)
- upload `extension/dist` as a build artifact
- (optional) a lint step later (eslint/prettier — not set up yet)

### `release.yml` — on pushing a tag `v*.*.*`
- `npm ci` → `npm test` → **`npm run package`** (new script: build + zip `dist/*` → `extension/innovation-digest.zip`, manifest at zip root)
- create a GitHub Release with the zip attached (`softprops/action-gh-release`, `generate_release_notes: true`)
- **conditional CWS publish** (gated on a repo variable `PUBLISH_CWS == 'true'` so it's off until secrets exist):
  `mnao305/chrome-extension-upload@v5` with `publish: true` using secrets below.

### New `package.mjs` (to add under `extension/scripts/`)
- run `build.mjs`, then zip the **contents of `dist/`** (not the folder) so `manifest.json` sits at the zip root — CWS requires this.
- cross-platform: `Compress-Archive -Path dist/*` on Windows, `cd dist && zip -r ../innovation-digest.zip .` on Linux/CI.
- add `"package": "node scripts/package.mjs"` to `extension/package.json`.

### GitHub secrets / variables to create (manual, in repo settings)
| Name | Type | Purpose |
|---|---|---|
| `CWS_EXTENSION_ID` | secret | the published item id (after first manual upload) |
| `CWS_CLIENT_ID` | secret | Google OAuth client id (Chrome Web Store API) |
| `CWS_CLIENT_SECRET` | secret | OAuth client secret |
| `CWS_REFRESH_TOKEN` | secret | OAuth refresh token (generated once) |
| `PUBLISH_CWS` | variable | `'true'` to enable auto-publish in release.yml |

> Version bumping = single source of truth. Bump `manifest.json` **and** `package.json` version, then
> tag `vX.Y.Z`. (Later: a tiny script to sync both from the tag.)

---

## 4. Chrome Web Store release plan
### 4a. One-time account setup (manual, ~$5)
- Register a **Chrome Web Store developer account** (one-time $5 fee).
- Create a Google Cloud project → enable **Chrome Web Store API** → OAuth consent + credentials →
  generate the **refresh token** (for the CI secrets above). This is the only way to automate publishing.

### 4b. Listing assets to produce
- **Icon** 128×128 (have a placeholder — needs a real one).
- **Screenshots** 1280×800 (or 640×400), 1–5 — show: Settings (interests + taxonomy), the Digest with
  Source filter, the Live tab, a notification.
- **Small promo tile** 440×280 (optional but recommended).
- **Short description** (≤132 chars) + **detailed description** (see draft below).
- **Category**: Productivity. **Language**: English.

### 4c. Compliance (the parts reviewers check hardest)
- **Single-purpose statement**: "Aggregates research/tech updates from public sources into a
  personal, on-device digest and browser notifications."
- **Privacy policy** (required — host a `PRIVACY.md`): key points already true of the design —
  - No backend, no account, no analytics/telemetry, no data sold or shared.
  - All data (interests config, digests, dedupe state, personalization model) stays in the browser
    (`storage.sync`/`storage.local`). The optional Gemini API key is stored **local-only**, never synced.
  - Network calls go **only** to the public source APIs the user enables (arXiv, Semantic Scholar,
    Hacker News, GitHub, Reddit, the selected article feeds) and, **only if the user provides a key**,
    to Google's Gemini/embeddings endpoint.
- **Permission justifications** (write these in the listing):
  - `storage` — save your settings, digests, and dedupe state locally.
  - `alarms` — run the scheduled digest / hot / rolling checks periodically.
  - `notifications` — deliver the digest and hot-alert pings.
  - `host_permissions` (fixed source hosts) — fetch content from the enabled sources + article feeds.
  - `optional_host_permissions` — requested only for a **custom** feed URL the user adds.
- **Data safety form**: declare "no data collected" (nothing leaves the device to us). Note the
  Gemini free-tier caveat in the description (Google may use free-tier prompts to improve models →
  advise not sending private feeds).

### 4d. Draft store copy (to refine)
- **Name**: Innovation Digest
- **Short**: "Your research & tech radar — one on-device digest + smart alerts. No account, no server."
- **Detailed**: pull from `extension/README.md` (sources, ranking, live feed, privacy) trimmed for users.

### 4e. Release steps (checklist)
1. Finalize icons + screenshots + descriptions.
2. Add `PRIVACY.md` (host it — GitHub Pages/raw URL is fine) and link it in the listing.
3. `npm run package` → upload `innovation-digest.zip` **manually the first time** (to get the item id).
4. Fill listing + privacy + data-safety + permission justifications → **Submit for review** (days-scale).
5. After approval, put the item id + OAuth secrets into GitHub, set `PUBLISH_CWS=true`.
6. Thereafter: bump version, tag `vX.Y.Z` → CI builds, tests, packages, releases, and auto-publishes.

---

## 5. Open decisions to make later
- License for this project (Apache-2.0 vs MIT).
- Where to host the privacy policy (GitHub Pages vs a raw file).
- Whether to ship on-device-AI-first (Chrome built-in) as the default AI provider once broadly available.
- Firefox/AMO port (MV3 differences) — post-v1.
- Real logo/branding.
