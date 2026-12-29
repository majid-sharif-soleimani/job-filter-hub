# The Hub Job Filter (AI)

Chrome extension (Manifest V3) for [thehub.io](https://thehub.io/jobs) job lists. It reads every job on the current list
page, asks an AI model how well it fits **your** resume and rules, hides the ones that don't fit and **bookmarks** the ones
that do. Built from the NordicRoles filter (same settings, AI providers and panel). Part of
[job-filter-hub](https://github.com/majid-sharif-soleimani/job-filter-hub), and also works as a standalone extension.

## Install
1. `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select this folder.
2. Inside Job Filter Hub, the settings already filled in for NordicRoles or Jobbsafari (API key, resume, criteria) are
   copied on the first run. Otherwise the first click on the icon opens the options page.

## Use
Open a job list (`thehub.io/jobs`, with the site's own filters if you like) and click the icon. Each job page is fetched
in the background, scored, and the card gets a badge. Rejected jobs are hidden (or faded) and remembered. Every matching
job (option "Bookmark matching jobs", on by default) is added to the extension's **Bookmarks page**: open it with
**★ Bookmarks** in the panel, the link in the options, or the button on the hub page. Nothing is bookmarked in a dry run,
and each job is bookmarked at most once. "Auto next page" in the panel follows the pager until you press Stop.

On the Bookmarks page every job has **✕ Hide**: the job leaves the list (tick "Show hidden" to see it again, "Show again"
to bring it back) and is hidden on thehub.io lists too. **Remove** deletes the bookmark for good. "✕ Hide" on a green card
on thehub.io does the same.

When you are logged in to thehub.io, every match is also saved with the site's own save button, so it appears on
[My jobs](https://thehub.io/client/my-jobs). A job that is already saved is never clicked (that would unsave it). On My
jobs every row has **✕ Hide** as well; hidden rows can be shown again there or on the Bookmarks page, and hiding never
unsaves a job.

## Privacy
API keys, resume, settings and bookmarks are stored only in your browser (`chrome.storage.local`) and are sent only to
the AI provider you choose. Job pages are read from thehub.io itself.
