# NordicRoles Job Filter (AI): Architecture

> Built from the Jobbsafari filter (`extensions/jobbsafari`, itself from consultant-job-filter). Message/storage prefix: `NRJF_` / `nrjf-`.
> Settings, AI providers, prompt rules, panel, badges, Hide button and caching are the same; see that file for the shared parts.

## nordicroles.com specifics (as of 2026-12, seen in Majid's logged-in Chrome)

| Thing | How it is found | Notes |
|---|---|---|
| List page | `/jobs` (home redirects there), `?q=…&sort=…&page=N` | Next.js, 20 jobs per page. |
| Card | `<a href="/jobs/<uuid>">` with `h3` title, `p` company, language chip, work mode, `🗣 …`, salary, skill chips, "posted …" | No location on the card. |
| Id | the UUID in the job URL | |
| Job page | fetched with `fetch()` (same origin, logged in) | JSON-LD `JobPosting` (full description, `jobLocation`, `inLanguage`); "Company · City" under the `h1`; "Key factors at a glance" section. |
| Location rule | job page place + card work mode | Run after the fetch (cards have no place). |
| Save | `<button>☆ Save job</button>` → `<button>✔ Saved</button>` on the job page only | `X-Frame-Options: DENY`, so no iframe: the background opens the job page in an inactive tab with `#nrjf-save`; content.js there clicks once (never when ✔ Saved: that unsaves), reports `NRJF_SAVE_RESULT`, background closes the tab. One tab at a time, 30 s timeout. |
| Next page | `a[rel="next"]` ("Next →") | Full load; resume page in `sessionStorage` (`nrjf-resume-page`). |

## Messages
Content → background: `NRJF_SCORE {job}`, `NRJF_STATE`, `NRJF_SAVE {url}` → `{ok, result: "saved"|"already"|"clicked"|"no-button"|"timeout"}`.
Save tab → background: `NRJF_SAVE_RESULT {result}`.

## Storage
As Jobbsafari, plus `savedIds` (`string[]`, last 10000): jobs saved (or found saved) by the extension; never saved again.
On the first run inside the hub, `settings` is copied from `jobbsafari::settings` (or consultant/platsbanken) when this sub has none.
