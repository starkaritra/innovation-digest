# Privacy Policy — Innovation Digest

_Last updated: 2026-07-08_

**Short version: Innovation Digest has no backend, no account, and no analytics. Everything runs and
stays inside your own browser. We never collect, receive, sell, or share your data.**

## Who operates this extension
Innovation Digest is a personal, open-source browser extension. There is no company server and no
operator-side data collection of any kind.

## What data the extension stores — and where
All data is stored **locally in your browser** using the standard extension storage APIs. None of it
is transmitted to the developer or any third party we control.

| Data | Where it lives | Leaves your device? |
|---|---|---|
| Your interests & settings | `chrome.storage.sync` (syncs across *your own* Chrome profile via Google, if you're signed in) | Only within your own Google-synced profile |
| Digests, dedupe state, live-feed items, personalization model | `chrome.storage.local` (this device only) | No |
| Optional Gemini API key | `chrome.storage.local` only (never synced, never exported) | No |

## Network requests the extension makes
The extension fetches content **only** from the public sources **you enable**, directly from your
browser:

- arXiv, Semantic Scholar, Hacker News, GitHub, Reddit, and any article/RSS feeds you select or add.
- **Only if you provide your own Google Gemini API key**, it calls Google's Generative Language API
  (Gemini + embeddings) to summarize and semantically rank items.

These requests go directly from your browser to those services under their own privacy policies. The
developer never sees them.

## Personalization
If you open items, the extension keeps a small **on-device** model (which sources/terms you engage
with) to improve ranking. It lives in `chrome.storage.local`, never leaves your device, and can be
cleared at any time.

## Data collection & sharing
- **We do not collect any data.** There is no telemetry, no analytics, no tracking, no ads.
- **We do not sell or share data.** There is no server to send it to.

## Third-party note (Gemini)
If you opt in with your own key, Google's **free-tier** terms may allow Google to use submitted
prompts to improve their models. Avoid summarizing private/paywalled feed content when using a
free-tier key. This is between you and Google; the extension developer is not involved.

## Permissions and why they're needed
See [`permission-justifications.md`](./permission-justifications.md).

## Your control
- Edit or delete your interests anytime in Settings.
- Clear local data via the browser's extension storage controls (and the in-app reset controls when
  available).
- Uninstalling the extension removes all locally stored data.

## Contact
Questions: open an issue on the project's GitHub repository.
