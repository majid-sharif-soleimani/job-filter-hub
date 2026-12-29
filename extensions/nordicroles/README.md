# NordicRoles Job Filter (AI)

Chrome extension (Manifest V3) for [nordicroles.com](https://nordicroles.com/jobs) job lists. It reads every job on the
current list page, asks an AI model how well it fits **your** resume and rules, hides the ones that don't fit and presses
**☆ Save job** on the ones that do. Built from the Jobbsafari filter (same settings, AI providers and panel). Part of
[job-filter-hub](https://github.com/majid-sharif-soleimani/job-filter-hub), and also works as a standalone extension.

## Install
1. `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select this folder.
2. Inside Job Filter Hub, the settings already filled in for Jobbsafari (API key, resume, criteria) are copied on the first run.
   Otherwise the first click on the icon opens the options page.

## Use
Log in on nordicroles.com, open a job list (`nordicroles.com/jobs`, with the site's own filters if you like) and click the icon.
Each job page is fetched in the background, scored, and the card gets a badge. Rejected jobs are hidden (or faded) and
remembered. For a matching job (option "Save matching jobs", on by default) its job page opens in a background tab next to
the list, the extension presses **☆ Save job**, waits for **✔ Saved** and closes the tab. A job that is already saved is
never pressed (that would unsave it), and each job is saved at most once. Nothing is saved in a dry run.
"Auto next page" in the panel follows **Next →** until you press Stop.

## Privacy
API keys, resume and settings are stored only in your browser (`chrome.storage.local`) and are sent only to the AI provider
you choose. Job pages are read from nordicroles.com itself.

---

## راهنمای فارسی
- ابتدا در nordicroles.com وارد حساب خود شوید، لیست کارها (`nordicroles.com/jobs`) را باز کنید و روی آیکون کلیک کنید.
- اکستنشن صفحهٔ هر کار را در پس‌زمینه می‌خواند، به AI می‌دهد و نمره را روی کارت نشان می‌دهد. کارهای رد شده پنهان (یا کم‌رنگ) می‌شوند.
- برای هر کار مناسب، صفحهٔ جزئیات آن در یک تب پس‌زمینه باز می‌شود، دکمهٔ «☆ Save job» زده می‌شود و تب بسته می‌شود.
- کاری که از قبل Saved است دست نمی‌خورد و هر کار فقط یک بار سیو می‌شود.
