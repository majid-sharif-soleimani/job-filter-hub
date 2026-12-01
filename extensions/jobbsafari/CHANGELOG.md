# Changelog

## 1.2.0 (2026-12-01)
- Clicking an "Ansök" button (ad page or list card) sends `HUB_TRACK_APPLY` to the hub, which adds the job to the
  job tracker with status "Applied" (or moves its "Matched" record to "Applied"). A small toast confirms it.
- Scored jobs now carry `jobId` and the ad `url`, so the tracker finds the same record by job id.

## 1.1.0 (2026-12-01)
- "✕ Hide" button on recommended (green) cards: hides an ad you decided is not a fit. It is remembered
  (`userHiddenIds` + `rejectedIds`), so it stays hidden after a reload and is skipped in later runs with a
  "Hidden by you" badge. "Forget rejected ads" in the options brings these back too.

## 1.0.0 (2026-11-25)
- First version, built from consultant-job-filter 1.0.0: jobbsafari.se list pages (`/lediga-jobb…`), ad pages fetched
  in the background (JSON-LD JobPosting when present, else the "Beskrivning" section), hide/fade rejected ads,
  keyword and location rules, auto next page over `?page=N` links. No "save" (the site has no save button the
  extension can use).
