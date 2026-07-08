# Releasing Innovation Digest

The complete, repeatable procedure for cutting a new release and publishing to each channel.
Distribution is **tag-driven**: pushing a `vX.Y.Z` tag runs the Release workflow, which tests,
packages, publishes a GitHub Release, and (when enabled) submits to the Edge Add-ons and Chrome
Web Store.

- **v2.0.0** — released on GitHub Releases (2026-07-08).
- CI: `.github/workflows/ci.yml` · Release: `.github/workflows/release.yml`
- Packager: `extension/scripts/package.mjs` (`npm run package`)

---

## 1. The release model at a glance

```
bump version (manifest.json + package.json)  →  commit  →  tag vX.Y.Z  →  push tag
                                                                              │
                                        .github/workflows/release.yml fires  ▼
   verify tag == manifest == package  →  npm test  →  npm run package (zip)  →
      GitHub Release (always)  +  Edge Add-ons (if PUBLISH_EDGE)  +  Chrome (if PUBLISH_CWS)
```

`ci.yml` runs on every push/PR to `main` (test + build). `release.yml` runs **only** on `vX.Y.Z` tags.

---

## 2. Cutting a release — step by step

### 2.1 Pick the version (SemVer)
`MAJOR.MINOR.PATCH` — bump **MAJOR** for breaking changes, **MINOR** for new features, **PATCH** for
fixes. Example next versions from 2.0.0: a bugfix → `2.0.1`, a feature → `2.1.0`.

### 2.2 Bump the version in BOTH files (must match)
- `extension/manifest.json` → `"version"`
- `extension/package.json` → `"version"`

> The packager and the Release workflow both **fail** if these two disagree, and the workflow also
> fails if the git tag doesn't match them. One version, three places: manifest, package, tag.

### 2.3 Update the changelog
Move the relevant notes from `## [Unreleased]` into a new `## [X.Y.Z] - YYYY-MM-DD` section in
`CHANGELOG.md`, and refresh the compare/tag links at the bottom.

### 2.4 Sanity-check locally (optional but recommended)
```bash
cd extension
npm ci
npm test          # 61 tests
npm run package   # builds + zips → innovation-digest-vX.Y.Z.zip (manifest at zip root)
```
`npm run package` refuses to run if the two versions differ — a fast guard before you tag.

### 2.5 Commit
Author is always **Aritra Das <aritradas0303@gmail.com>**, no `Co-authored-by` / AI trailers.
```bash
git add -A
git commit -m "Release vX.Y.Z"
```

### 2.6 Tag on the LATEST commit
```bash
git tag -a vX.Y.Z -m "Innovation Digest vX.Y.Z"
```
Verify the tag points at your newest commit (annotated tags have their own SHA — dereference to the
commit):
```bash
git rev-parse "vX.Y.Z^{commit}"   # must equal:
git rev-parse HEAD
```

### 2.7 Push the commit AND the tag
The commit and tag must both reach the remote. The tag firing the workflow is what makes the release.

---

## 3. Pushing from GitHub Desktop (important gotcha)

GitHub Desktop **only pushes a tag alongside a commit push**. If you tag a commit that's *already*
pushed, the "Push" button shows "up to date" and the tag is **stranded locally** — the workflow never
fires. We hit exactly this for v2.0.0.

Reliable options:
1. **Push commit + tag together:** create the tag *before* pushing the commit, then push once.
2. **If the tag is already stranded** (commit pushed, tag local only), the simplest fix is to create
   the release from the GitHub web UI (this also creates the tag on the remote):
   - `Releases → Draft a new release → Choose a tag → type vX.Y.Z → "Create new tag: vX.Y.Z on publish"`
   - Target: `main` (or the exact commit), then **Publish release**.
   - This creates the tag on the remote, which triggers `release.yml` normally.

> If you ever move a tag (e.g. it pointed at the wrong commit), delete + recreate it locally
> (`git tag -d vX.Y.Z` then `git tag -a vX.Y.Z`), and make sure the remote gets the corrected tag.

---

## 4. Verify the release landed

```bash
git ls-remote --tags origin                 # tag present on remote?
gh run list --workflow=release.yml --limit 3  # Release workflow: completed / success?
gh release view vX.Y.Z --json name,isDraft,assets  # release + attached zip
```
Web UI:
- Tags: `https://github.com/starkaritra/innovation-digest/tags`
- Releases: `https://github.com/starkaritra/innovation-digest/releases`
- Actions: `https://github.com/starkaritra/innovation-digest/actions`

A healthy release shows `innovation-digest-vX.Y.Z.zip` attached (an `application/zip`, tens of KB).

---

## 5. Publishing to stores

Both store APIs can only **update an existing** listing, so the **first version of each store must be
uploaded manually** to create the listing and obtain its id. After that, tagging auto-publishes.

### 5.1 Microsoft Edge Add-ons (FREE) — do this for the first public store listing
1. Sign in to the **Microsoft Partner Center** and register for the **Edge program** (no fee):
   `https://partner.microsoft.com/dashboard/microsoftedge/`
2. **Create a new extension** → upload `innovation-digest-vX.Y.Z.zip` (from `npm run package`).
3. Fill the listing (see §6): description, category (Productivity), screenshots, privacy policy URL,
   permission justifications. **Submit for certification** (review is typically hours–days).
4. After it's published, copy the **Product ID** from the extension's overview page.
5. Create API credentials: Partner Center → **Settings → API access** (or the Edge publish API page)
   → generate a **Client ID** and an **API key**.
6. In the GitHub repo → **Settings → Secrets and variables → Actions**, add:
   - Secrets: `EDGE_PRODUCT_ID`, `EDGE_CLIENT_ID`, `EDGE_API_KEY`
   - Variable: `PUBLISH_EDGE` = `true`
7. From now on, every `vX.Y.Z` tag uploads and submits the new version to Edge automatically
   (via `wdzeng/edge-addon@v2` in `release.yml`).

### 5.2 Chrome Web Store (optional, one-time $5)
1. Register a **Chrome Web Store developer account** ($5 one-time): `https://chrome.google.com/webstore/devconsole`
2. Upload the zip manually once → note the **item id**.
3. Create a **Google Cloud** project → enable the **Chrome Web Store API** → configure OAuth consent →
   create OAuth client credentials → generate a **refresh token** (one-time; there are helper guides
   for the `chrome-extension-upload` action).
4. Add repo secrets `CWS_EXTENSION_ID`, `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`, `CWS_REFRESH_TOKEN`;
   set variable `PUBLISH_CWS` = `true`.
5. Tagging then auto-publishes to Chrome too (via `mnao305/chrome-extension-upload@v5` in `release.yml`).

### 5.3 Secrets & variables reference
| Name | Kind | Channel | Purpose |
|---|---|---|---|
| `PUBLISH_EDGE` | variable | Edge | `true` enables the Edge publish step |
| `EDGE_PRODUCT_ID` | secret | Edge | the add-on's Product ID |
| `EDGE_CLIENT_ID` | secret | Edge | Partner Center API client id |
| `EDGE_API_KEY` | secret | Edge | Partner Center API key |
| `PUBLISH_CWS` | variable | Chrome | `true` enables the Chrome publish step |
| `CWS_EXTENSION_ID` | secret | Chrome | the item id |
| `CWS_CLIENT_ID` | secret | Chrome | Google OAuth client id |
| `CWS_CLIENT_SECRET` | secret | Chrome | Google OAuth client secret |
| `CWS_REFRESH_TOKEN` | secret | Chrome | Google OAuth refresh token |

Until a channel's variable is `true` **and** its secrets exist, that publish step is skipped — so a
tag safely produces just a GitHub Release.

---

## 6. Store listing assets & compliance
Reuse the copy in [`permission-justifications.md`](./permission-justifications.md) (name, short/long
description, category, per-permission justifications, data-safety answers).

Still to produce before a store submission:
- **Real icon** 128×128 (a placeholder is in `extension/icons/`), plus a 300×300 Edge store logo.
- **Screenshots** 1280×800 (1–5): Settings (interests + taxonomy), Digest with the Source filter,
  the Live tab, and a browser notification.
- **Hosted privacy policy** — publish [`PRIVACY.md`](./PRIVACY.md) at a public URL (GitHub Pages or a
  raw file) and paste that URL into each listing.

Data-safety: declare **no data collected** — nothing is sent to the developer; all storage is local.
Note the Gemini free-tier caveat (Google may use free-tier prompts to improve models; advise not
sending private feeds).

---

## 7. Troubleshooting
- **Tagged but no workflow ran** → the tag didn't reach the remote (GitHub Desktop gotcha, §3).
  Check `git ls-remote --tags origin`.
- **Release workflow failed at the version check** → `manifest.json`, `package.json`, and the tag must
  all be the same `X.Y.Z`.
- **`npm run package` errored** → version mismatch between `manifest.json` and `package.json`.
- **Zip rejected by a store** → confirm `manifest.json` is at the **root** of the zip (the packager
  zips `dist/*`, not the `dist` folder — verify with any zip viewer).
- **Edge/Chrome publish step skipped** → the channel's `PUBLISH_*` variable isn't `true`, or its
  secrets are missing. This is expected until you finish that store's setup.
- **Fixing a bad release** → cut a new patch version; don't re-point a published tag.
