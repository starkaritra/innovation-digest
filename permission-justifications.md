# Chrome Web Store — listing copy & permission justifications

This file is the source of truth for the store listing. Copy these into the CWS Developer Dashboard.

## Single-purpose description
Innovation Digest aggregates research and technology updates from public sources the user chooses
(arXiv, Semantic Scholar, Hacker News, GitHub, Reddit, and selected article feeds) into a personal,
on-device digest, a live feed, and browser notifications — with no account and no server.

## Name
Innovation Digest

## Short description (≤132 chars)
Your research & tech radar — one on-device digest, a live feed, and smart alerts. No account, no
server, no tracking.

## Detailed description
Innovation Digest turns the sources you care about into one clean, ranked digest — entirely inside
your browser.

• Pick interests with a Domain → Topic taxonomy that auto-fills the right sources.
• Sources: arXiv, Semantic Scholar, Hacker News, GitHub, Reddit, plus curated org/science article
  feeds (Google Research/DeepMind, OpenAI, Microsoft Research, NVIDIA, Hugging Face, MIT, NASA,
  Nature, Quanta, and more) — and any custom RSS feed.
• Smart ranking: BM25 relevance + freshness + engagement (stars/points/citations), with optional
  semantic matching and on-device personalization from what you open.
• Three views: a scheduled Digest, a Live feed of articles as they publish, and Hot alerts that only
  ping when something clears a salience bar you set.
• Filter by source or interest, browse a dated history with a retention limit you choose.
• Delivery is browser notifications — no email, no account, no backend.

Privacy-first: everything is stored locally in your browser. No analytics, no tracking, no data sold
or shared. Optional AI summaries use your own free Google Gemini key (stored on this device only) or
Chrome's built-in on-device AI when available.

## Category
Productivity

## Language
English

## Permission justifications
Paste these into the "Permission justification" fields during submission.

- **storage** — Save your interests, settings, digests, and de-duplication state locally so the
  extension remembers them between sessions.
- **alarms** — Run the scheduled digest, the periodic live-feed poll, and hot-alert checks on a timer
  while the browser is open.
- **notifications** — Show the digest roll-up and hot-alert notifications.
- **host permissions (fixed source hosts)** — Fetch content directly from the sources the extension
  supports (arXiv, Semantic Scholar, Hacker News, GitHub, Reddit) and the curated article-feed hosts,
  and — only if you provide a key — Google's Gemini API.
- **optional host permissions** — Requested at the moment you add a *custom* RSS/Atom feed, scoped to
  only that feed's origin. Never requested up front.

## Data safety form answers
- Does this extension collect user data? **No** — nothing is sent to the developer or any server we
  control. All storage is local to the user's browser.
- Data sold to third parties? **No.**
- Data used for anything besides the app's single purpose? **No.**
- Note to reviewers: optional AI features call Google's Gemini API using the *user's own* API key,
  entered by the user and stored locally; the developer receives no data.

## Privacy policy URL
Link to the hosted `PRIVACY.md` (e.g. the GitHub raw URL or a GitHub Pages URL).

## Screenshots to capture (1280×800)
1. Settings — interests with Domain → Topic taxonomy + source toggles.
2. Digest — ranked list with the Source filter open.
3. Live tab — article feed with relative timestamps.
4. A hot-alert browser notification.
5. (optional) Settings — schedule, hot alerts, live feed, AI provider.
