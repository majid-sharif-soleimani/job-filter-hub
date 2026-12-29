# Job Filter Hub (AI)

One Chrome extension that bundles seven AI job filters. It is only an entry point: on each site it runs that site's own filter, with the same panel, settings page and behaviour as the standalone extension.

| Site | Bundled extension | Source |
|---|---|---|
| LinkedIn | `extensions/linkedin/` (LinkedIn Job Filter 1.10.8) | [linkedin-job-filter](https://github.com/majid-sharif-soleimani/linkedin-job-filter) @ `08cf465` |
| Indeed | `extensions/indeed/` (Indeed Job Filter 1.5.3) | [indeed-job-filter](https://github.com/majid-sharif-soleimani/indeed-job-filter) @ `2c77720` |
| consultant.dev | `extensions/consultant/` (Consultant.dev Job Filter 1.0.0) | consultant-job-filter.zip |
| Platsbanken | `extensions/platsbanken/` (Platsbanken Job Filter 1.1.0) | platsbanken-job-filter.zip |
| Jobbsafari | `extensions/jobbsafari/` (Jobbsafari Job Filter 1.2.0) | written for this hub, from consultant-job-filter (also works standalone) |
| NordicRoles | `extensions/nordicroles/` (NordicRoles Job Filter 1.0.0) | written for this hub, from the Jobbsafari filter (also works standalone); presses **Save job** on matching jobs |
| The Hub | `extensions/thehub/` (The Hub Job Filter 1.1.0) | written for this hub, from the NordicRoles filter (also works standalone); saves matching jobs with the site's save button (when logged in) and on its own **Bookmarks page**, with a remembered **✕ Hide** there and on the site's My jobs page |

The files in `extensions/<id>/` are exact copies of the originals and are never edited (Jobbsafari, NordicRoles and The Hub have no separate original; they are maintained here).

## Install

1. Uninstall (or turn off) the standalone extensions, otherwise each site gets two panels.
2. Open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick this folder.
3. Click the toolbar button anywhere outside the supported sites (or open the extension's options) to get the hub page. Open **Settings** for a site, enter the API key and resume, then use **Copy AI settings and resume** to fill in the other sites.

Settings from the old standalone extensions can't be carried over automatically (Chrome keeps each extension's storage separate), so they have to be entered once here.

## Match history

There is no job tracker page or Gmail menu (removed in 1.4.0). In the background, every job that a filter's AI marks as a **match** is still saved (title, company, site, AI score, page link) in `chrome.storage.local` under the key `hub::applications`, so the history is there if a feature needs it later. Records saved by earlier versions are kept.

## How it works

- **Toolbar button**: the click goes to the filter of the site in the active tab. On any other page it opens the hub page.
- **Background**: Chrome allows one service worker per extension, so `background.js` loads a small router (`hub/router.js`) and each site's original `background.js` inside its own function scope (`generated/<id>/background.js`). Each one gets its own `chrome` object that only differs in: toolbar clicks (only for its site), messages (only its own `LJF_` / `IJF_` / `CJF_` / `AFJF_` / `JSJF_` / `NRJF_` types), `openOptionsPage()` (its own settings page), injected file paths, and storage.
- **Storage**: all of them use the same key names (`settings`, `scoreCache`, ...). Each site's data is stored under its own prefix (`linkedin::settings`, ...) by `hub/storage-ns.js` and `hub/page-shim.js`, which run before the original content scripts and settings pages.
- **Manifest**: merged from the sub-extensions' manifests (permissions, host permissions, content scripts per site).

## Updating a bundled extension

Copy the new version over `extensions/<id>/` (without its `.git`), then run:

```
node tools/build.mjs
```

This regenerates `manifest.json`, `background.js` and `generated/`. Commit the result; Chrome loads the generated files directly, so nothing needs to be built after cloning.

Adding a new site: copy its extension to `extensions/<id>/`, add an entry to `hub/subs.js` (id, name, message prefix, site URL pattern; optionally `pages` for extra pages such as The Hub's Bookmarks page, which are generated with the storage shim and get a button on the hub page) and rebuild.

## Changelog

### 1.8.0 (2026-12-29)
- The Hub 1.1.0: matching jobs are saved with thehub.io's own save button when logged in; "✕ Hide" no longer covers that
  button; a remembered "✕ Hide" on thehub.io's My jobs page.

### 1.7.0 (2026-12-29)
- New site: The Hub (thehub.io), `extensions/thehub/` 1.0.0. Matching jobs are bookmarked on the extension's own
  Bookmarks page (thehub.io shows no save button when logged out), where every job has a remembered "✕ Hide".
- `hub/subs.js` entries can list extra pages (`pages`); `tools/build.mjs` generates them with the storage shim and the hub
  page shows a button for each.
