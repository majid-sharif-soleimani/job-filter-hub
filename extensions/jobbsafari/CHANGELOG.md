# Changelog

## 1.2.0 (2026-12-07)
- Likes matching ads: when an ad passes (green), the extension clicks its heart ("Spara jobb"), so the job is
  saved on your jobbsafari.se account. A heart that is already on is left alone, and each ad is liked at most
  once (`likedIds`), so a heart you take off is never put back. Option "Like matching ads" (on by default);
  nothing is liked in a dry run.

## 1.1.0 (2026-12-01)
- "✕ Hide" button on recommended (green) cards: hides an ad you decided is not a fit. It is remembered
  (`userHiddenIds` + `rejectedIds`), so it stays hidden after a reload and is skipped in later runs with a
  "Hidden by you" badge. "Forget rejected ads" in the options brings these back too.

## 1.0.0 (2026-11-25)
- First version, built from consultant-job-filter 1.0.0: jobbsafari.se list pages (`/lediga-jobb…`), ad pages fetched
  in the background (JSON-LD JobPosting when present, else the "Beskrivning" section), hide/fade rejected ads,
  keyword and location rules, auto next page over `?page=N` links. No "save" (the site has no save button the
  extension can use).
