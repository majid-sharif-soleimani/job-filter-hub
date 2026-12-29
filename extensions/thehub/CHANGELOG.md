# Changelog

## 1.1.0 (hub 1.8.0, 2026-12-29)
- Matching jobs are also saved with thehub.io's own save button when you are logged in (listed on thehub.io under My
  jobs). A saved job is never clicked, each job is saved at most once, and nothing is saved in a dry run. The
  extension's Bookmarks page works as before.
- "✕ Hide" on green cards moved next to the AI badge; it no longer covers the site's save button.
- My jobs page (thehub.io/client/my-jobs): a remembered "✕ Hide" on every job, with "Show" / "Show again". Hiding does
  not unsave the job on the site.

## 1.0.0 (hub 1.7.0, 2026-12-29)
- First version, for thehub.io job lists, built from the NordicRoles filter.
- Matching jobs are bookmarked in the extension (thehub.io has no save button for visitors who are not logged in), each
  at most once; nothing is bookmarked in a dry run. Option "Bookmark matching jobs" (default on).
- Bookmarks page (★ Bookmarks in the panel, link in the options, button on the hub page) with search, a remembered
  "✕ Hide" on every job (also hides it on thehub.io lists), "Show hidden" / "Show again", and Remove.
- Location rule uses the card's place, so jobs in other places are rejected without fetching their page.
- Inside the hub, settings are copied from NordicRoles or Jobbsafari on the first run.
