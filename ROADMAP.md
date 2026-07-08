# Innovation Digest — Roadmap

_Updated 2026-07-08. **v2.0.0 is released on GitHub.** Remaining work: store listings + product polish._

## 0. Where it stands today
- Self-contained MV3 extension (`extension/`), no server/email. Builds to `extension/dist` via esbuild.
- Features: 6 live sources + curated article-feed catalog; scheduled digest + live rolling feed + hot
  alerts; BM25 + time-decay + engagement ranking (+ optional Gemini embeddings + on-device click
  personalization); Source/Interest filters + dated archive with configurable TTL across all tabs;
  collapsible interest cards; reset controls; onboarding; "why ranked?" tooltip.
- Quality gate: **61 unit/integration tests** (`npm test`), `npm run build` clean, verified in-browser via CDP.
- **Shipped:** repo `github.com/starkaritra/innovation-digest`, CI + Release workflows green,
  **v2.0.0 published** with `innovation-digest-v2.0.0.zip` on the Releases page. Apache-2.0.

---

## 1. Next steps (product / tech)
Priority order (✅ = done):
1. **Icons & branding** — replace the placeholder 16/48/128 icons with a real logo (needed for a decent store listing). ⬅ blocks store submission
2. ✅ **First-run onboarding** — empty-state with a one-click sample interest.
3. ✅ **Reset controls** — clear personalization / digest history / live & hot / seen state.
4. **Reddit resilience** — Reddit `.json` sometimes 403s; surface per-source errors more visibly (a small "sources with issues" note in the digest header) and consider an OAuth-app fallback later.
5. ✅ **`rankParts` "why ranked?"** — score-chip hover breakdown.
6. ✅ **Options polish** — Advanced settings (perSourceLimit/maxItemsPerRun/seenWindowDays) surfaced under a collapsible; interest cards collapsible + decluttered.
7. **Accessibility pass** — keyboard nav, aria-labels on the icon-only controls, contrast check in both themes.
8. **Cross-browser check** — verify on Chrome + Edge + Brave (all Chromium); note Firefox needs MV3 tweaks (out of scope for v1).
9. **Screenshots** — capture 1280×800 shots for the store listings (Settings, Digest w/ Source filter, Live tab, a notification).
10. **Host `PRIVACY.md`** — GitHub Pages or raw URL, linked from both store listings.

## 2. Housekeeping — ✅ DONE
- ✅ `git init`, root `.gitignore`, author Aritra Das only (no AI trailers), `LICENSE` (Apache-2.0) + `NOTICE` + `CHANGELOG.md`.
- ✅ Pushed to GitHub after pre-publish report + approval.

---

## 3. CI/CD — ✅ BUILT (in `main`)
Two workflows at `.github/workflows/`, npm steps run in `working-directory: extension`.

### `ci.yml` — every push + PR to main _(passing)_
`npm ci` → `npm test` (61 tests) → `npm run build` → upload `extension/dist` artifact.

### `release.yml` — on tag `v*.*.*`
`npm ci` → verify tag == manifest == package version → `npm test` → **`npm run package`** →
then three channels:
1. **GitHub Release** with the zip (`softprops/action-gh-release`) — always runs.
2. **Edge Add-ons** (`wdzeng/edge-addon@v2`) — gated on `PUBLISH_EDGE == 'true'`.
3. **Chrome Web Store** (`mnao305/chrome-extension-upload@v5`) — gated on `PUBLISH_CWS == 'true'`.

### `extension/scripts/package.mjs` — ✅ BUILT
Builds, then zips **contents of `dist/`** so `manifest.json` is at the zip root (both stores require
this). Cross-platform, and **fails the build if `manifest.json` and `package.json` versions differ**.

### Version flow
Bump `manifest.json` **and** `package.json` to the same value, commit, then `git tag vX.Y.Z && git push origin vX.Y.Z`.

---

## 4. Distribution — two FREE channels + optional Chrome

Strategy: **ship free on Edge Add-ons + GitHub Releases now; add the $5 Chrome store later for reach.**
The same MV3 build runs unchanged on all Chromium browsers, so Edge needs zero code changes.

| Channel | Cost | Status |
|---|---|---|
| **GitHub Releases** | free | ✅ automated (every tag attaches the zip) |
| **Microsoft Edge Add-ons** | free | job ready; needs one-time manual first upload + secrets |
| **Chrome Web Store** | $5 one-time | job ready; optional, do later |

> Both stores' publish APIs can only **update an existing** listing — so the **first version of each
> must be uploaded manually** through the dashboard; every version after is automated by the tag.

### 4a. Edge Add-ons setup (free)
1. Sign in to the **Microsoft Partner Center** → Edge program (no fee).
2. Create the add-on, upload `innovation-digest-vX.Y.Z.zip` (from `npm run package`) **manually once** →
   note the **Product ID**.
3. Generate API creds (Partner Center → API): a **Client ID** + **API key**.
4. Add repo secrets `EDGE_PRODUCT_ID`, `EDGE_CLIENT_ID`, `EDGE_API_KEY`; set repo variable `PUBLISH_EDGE=true`.
5. Thereafter every `vX.Y.Z` tag auto-submits the new version to Edge.

### 4b. Chrome Web Store setup (optional, $5)
1. Register a **CWS developer account** (one-time $5).
2. Manually upload the zip once → note the **item id**.
3. Google Cloud project → enable **Chrome Web Store API** → OAuth creds → generate a **refresh token**.
4. Add secrets `CWS_EXTENSION_ID`, `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`, `CWS_REFRESH_TOKEN`; set `PUBLISH_CWS=true`.

### 4c. Listing assets to produce (both stores)
- **Real icon** 128×128 (placeholder exists) + (Edge) 300×300 store logo.
- **Screenshots** 1280×800, 1–5: Settings (interests + taxonomy), Digest with Source filter, Live tab, a notification.
- Short (≤132 chars) + detailed description — draft in [`permission-justifications.md`](./permission-justifications.md).
- Category: Productivity. Language: English.

### 4d. Compliance — ✅ docs written
- **`PRIVACY.md`** — no backend/telemetry; all data local; Gemini key device-only; network only to enabled sources. **Host it** (GitHub Pages / raw URL) and link in both listings.
- **`permission-justifications.md`** — per-permission text + data-safety answers ("no data collected").
- Single-purpose statement + Gemini free-tier caveat included.

### 4e. Go-live checklist
1. Finalize real icon + screenshots.
2. Host `PRIVACY.md`; link it in each listing.
3. `npm run package` → manual first upload to Edge (and, if doing it, Chrome).
4. Fill listing + privacy + data-safety + permission justifications → submit for review.
5. Add store secrets + set `PUBLISH_EDGE` / `PUBLISH_CWS` → tags auto-publish thereafter.

---

## 5. Open decisions
- ✅ License — **Apache-2.0** (chosen; `LICENSE` + `NOTICE` in repo).
- Where to host the privacy policy (GitHub Pages vs a raw file) — still open.
- Whether to ship on-device-AI-first (Chrome built-in) as the default AI provider once broadly available.
- Firefox/AMO port (MV3 differences) — post-v1.
- Real logo/branding.

---

## 6. Detailed release procedure
The full, repeatable steps for cutting a release and publishing to each channel (including the
GitHub Desktop tag gotcha, verification commands, store setup, and troubleshooting) live in
**[`RELEASING.md`](./RELEASING.md)**.
