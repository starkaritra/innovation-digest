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

> **History:** this project began as a Cloudflare Worker + weekly-email digest with a companion
> config extension. It was pivoted to a fully client-side, notification-based extension — the email
> and server were removed because notifications only reach you while the browser is open anyway, so
> a backend added onboarding friction without value.
