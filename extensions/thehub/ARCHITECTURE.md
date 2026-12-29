# The Hub Job Filter (AI): Architecture

> Built from the NordicRoles filter (`extensions/nordicroles`). Message/storage prefix: `THJF_` / `thjf-`.
> Settings, AI providers, prompt rules, panel, badges, Hide button and caching are the same; see the Jobbsafari
> ARCHITECTURE for the shared parts.

## thehub.io specifics (as of 2026-12)

| Thing | How it is found | Notes |
|---|---|---|
| List page | `/jobs`, `?search=…&location=…&page=N` | Nuxt, server-rendered, ~16 jobs per page. |
| Card | `div.card-job-find-list`: `span.card-job-find-list__position` (title), `.bullet-inline-list > span` (company, place(s), job type), empty `a.card-job-find-list__link` over the card | Card = that div, or its spacing wrapper when the wrapper holds only it (the extension's own badge and Hide button are not counted). |
| Id | the 24-hex id in `/jobs/<id>` | |
| Job page | fetched with `fetch()` (same origin) | JSON-LD `JobPosting` (full description, `jobLocation`, `employmentType`, `validThrough`); title `h2.view-job-details__title`; place links `a[href*="location="]`; `.compensation .value` (salary, equity). |
| Location rule | card place first (no fetch when it fails), else the job page place | |
| Save | `.card-job-find-list__tag > button.type-list`; saved = class `is-saved`, img alt "saved icon" | Only when logged in. A toggle; `siteSave()` clicks it only when not saved, one at a time, and waits for the change. `saveJob()` also bookmarks in the extension. |
| My jobs | `/client/my-jobs`: `table.my-jobs tbody tr.status-*` | Rows have no link. `THJF_TAG_ROWS` makes the background run `tagMyJobsRows()` in the page (world MAIN), which copies the id from the row's Vue component to `data-thjf-id`. |
| Next page | `a.page-link[aria-label="Go to next page"]` | Full load; resume page in `sessionStorage` (`thjf-resume-page`). |

## Messages
Content → background: `THJF_SCORE {job}`, `THJF_STATE`, `THJF_OPEN_BOOKMARKS`, `THJF_TAG_ROWS`.

## Storage
As NordicRoles (`settings`, `scoreCache`, `rejectedIds`, `userHiddenIds`, `savedIds`, `autoNext`), plus `siteSavedIds` (saved with the site's button once) and
`bookmarks`: `{ <id>: {id, url, title, company, place, score, reason, savedAt, hidden} }`.
Hide on the Bookmarks page sets `hidden` and adds the id to `userHiddenIds` and `rejectedIds` (so the card is hidden on
the site too); "Show again" undoes all three. "Forget rejected ads" in the options also clears `hidden`.

## Bookmarks page in the hub
`hub/subs.js` lists it under `pages`; `tools/build.mjs` generates `generated/thehub/bookmarks.html` with the storage shim
(like the options page), and the hub page shows a **★ Bookmarks** button for it. The background opens that path through
`__jfOpenPage` inside the hub, and `bookmarks.html` when standalone.
