# Changelog

All notable changes to Innovation Digest are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]
_Nothing yet._

## [2.0.0] - 2026-07-08
First public release (GitHub Releases). Full pivot to a self-contained extension.

### Changed
- Full pivot from a Cloudflare Worker + weekly-email backend to a **self-contained MV3 extension**.
  Delivery is now browser notifications; no server, no email, no account.

### Added
- Six live sources (arXiv, Semantic Scholar, Hacker News, GitHub, Reddit, RSS/Atom) plus a curated
  article-feed catalog (Google Research/DeepMind, OpenAI, Microsoft Research, NVIDIA, Hugging Face,
  MIT, NASA, Nature, Quanta, and more).
- Domain → Topic interest taxonomy that auto-fills source selectors.
- Scheduled digest, a **Live** rolling feed with a toolbar unread badge, and **Hot** salience alerts.
- Ranking engine: BM25 relevance + exponential time-decay + engagement prior, with optional Gemini
  embeddings (semantic matching) and on-device click-based personalization.
- Digest UI: Source + Interest filters (across Digest/Live/Hot), pagination (5/10/25), and a dated
  archive with a configurable retention (TTL).
- Free AI ladder for summaries: on-device Chrome AI → user's own Gemini key → abstracts.
- API key stored device-local only (never synced or exported).
- Settings: **Advanced** section (max items per source, max items per run, dedupe window) and a
  **Data & privacy** section with reset controls (clear personalization, digest history, live & hot
  logs, seen state) — interests/settings are preserved.
- Collapsible interest cards (collapsed when added; new interests prepend to the top); source options
  reveal only when the source is enabled; article/news feeds tucked into a collapsible with a count.
- First-run onboarding: an empty-state with "Add interest" and a one-click **sample interest**.
- Digest: hover a score chip for a **"why ranked?"** breakdown (BM25 relevance / freshness /
  engagement / semantic / personalized).
- Release engineering: `npm run package` (builds + zips `dist/*` with `manifest.json` at the zip
  root for the stores), GitHub Actions CI (`ci.yml`) and Release (`release.yml`) workflows.
- Distribution from a version tag: **GitHub Release** (always), **Microsoft Edge Add-ons** (free,
  gated on `PUBLISH_EDGE`), and **Chrome Web Store** (gated on `PUBLISH_CWS`).
- Compliance docs: `PRIVACY.md`, `permission-justifications.md` (store listing + data-safety copy).
- Apache-2.0 `LICENSE` + `NOTICE`.

[Unreleased]: https://github.com/starkaritra/innovation-digest/compare/v2.0.0...HEAD
[2.0.0]: https://github.com/starkaritra/innovation-digest/releases/tag/v2.0.0
