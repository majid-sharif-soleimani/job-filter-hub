# Changelog

## 1.0.0 (hub 1.7.0, 2026-12-29)
- First version, for thehub.io job lists, built from the NordicRoles filter.
- Matching jobs are bookmarked in the extension (thehub.io has no save button for visitors who are not logged in), each
  at most once; nothing is bookmarked in a dry run. Option "Bookmark matching jobs" (default on).
- Bookmarks page (★ Bookmarks in the panel, link in the options, button on the hub page) with search, a remembered
  "✕ Hide" on every job (also hides it on thehub.io lists), "Show hidden" / "Show again", and Remove.
- Location rule uses the card's place, so jobs in other places are rejected without fetching their page.
- Inside the hub, settings are copied from NordicRoles or Jobbsafari on the first run.
