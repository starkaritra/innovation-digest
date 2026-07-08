# Innovation Digest

A **self-contained Chrome extension** that tracks the research and tech topics you care about and
notifies you when something new — or something genuinely *hot* — shows up. No server, no email, no
account, no API keys required.

- Pick **interests**, each pulling from **arXiv, Semantic Scholar, RSS/Atom, Hacker News, GitHub,
  and Reddit**.
- Get one organized **digest** on your cadence (daily / weekly / monthly) as a browser notification.
- Optionally enable **hot alerts** that stay silent unless an item clears a salience bar you set.
- Optional, free AI summaries via **on-device Chrome AI → your free Gemini key → abstracts**.

Everything lives in [`extension/`](./extension). See its
[README](./extension/README.md) to build, load, and develop it.

```bash
cd extension && npm install && npm run build   # load extension/dist as an unpacked extension
```

## Install

- **GitHub Releases** — download `innovation-digest-vX.Y.Z.zip` from the
  [Releases](https://github.com/starkaritra/innovation-digest/releases) page, unzip, and load it via
  `edge://extensions` (or `chrome://extensions`) → Developer mode → **Load unpacked**. _(v2.0.0 is live.)_
- **Microsoft Edge Add-ons** (free) — the same MV3 build runs unchanged on Edge. _(listing planned)_
- **Chrome Web Store** — planned (requires a one-time $5 developer account). _(listing planned)_

## Releasing

Distribution is **tag-driven**: bump `version` in **both** `extension/manifest.json` and
`extension/package.json` to the same value, commit, then tag `vX.Y.Z` and push the tag. The Release
workflow tests, packages (`npm run package` → a store-ready zip with `manifest.json` at the root),
always creates a **GitHub Release** with the zip, and — when the matching repo variable is set —
publishes to **Edge Add-ons** (`PUBLISH_EDGE=true`) and/or the **Chrome Web Store** (`PUBLISH_CWS=true`).
The first upload to each store is manual (their APIs only *update* an existing listing); automation
handles every version after.

📖 **Full step-by-step (versioning, tagging, the GitHub Desktop tag gotcha, store setup,
verification, troubleshooting): [`RELEASING.md`](./RELEASING.md).** Product roadmap: [`ROADMAP.md`](./ROADMAP.md).

> **History:** this project began as a Cloudflare Worker + weekly-email digest with a companion
> config extension. It was pivoted to a fully client-side, notification-based extension — the email
> and server were removed because notifications only reach you while the browser is open anyway, so
> a backend added onboarding friction without value.
