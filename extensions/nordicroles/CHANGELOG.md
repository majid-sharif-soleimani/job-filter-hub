# Changelog

## 1.0.0 (hub 1.6.0)
- First version, for nordicroles.com job lists, built from the Jobbsafari filter.
- Matching jobs are saved on nordicroles.com: the job page opens in a background tab, "☆ Save job" is pressed once and the tab is closed. Already saved jobs are never pressed; each job is saved at most once (`savedIds`). Option "Save matching jobs" (default on); nothing is saved in a dry run.
- Location rule uses the job page's place (cards have none) and the card's work mode.
- Inside the hub, settings are copied from Jobbsafari on the first run.
