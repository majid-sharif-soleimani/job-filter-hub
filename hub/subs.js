// The sub-extensions bundled in this hub. Each one lives unchanged in extensions/<id>/.
// - prefix: the message-type prefix the sub-extension uses (LJF_SCORE, IJF_TOGGLE, ...)
// - match:  pages where the toolbar button belongs to this sub-extension
// - pages:  (optional) extra pages of the sub-extension, generated with the storage shim like its options page
//           (generated/<id>/<page>) and linked from the hub page
// Used by the background router, the hub page and tools/build.mjs (keep it plain data).
var JF_SUBS = [
  {
    id: "linkedin",
    name: "LinkedIn",
    prefix: "LJF_",
    site: "https://www.linkedin.com/jobs/search/",
    match: "^https://([a-z0-9-]+\\.)*linkedin\\.com/"
  },
  {
    id: "indeed",
    name: "Indeed",
    prefix: "IJF_",
    site: "https://www.indeed.com/",
    match: "^https://([a-z0-9-]+\\.)*indeed\\.com/"
  },
  {
    id: "consultant",
    name: "consultant.dev",
    prefix: "CJF_",
    site: "https://consultant.dev/",
    match: "^https://(www\\.)?consultant\\.dev/"
  },
  {
    id: "platsbanken",
    name: "Platsbanken (Arbetsförmedlingen)",
    prefix: "AFJF_",
    site: "https://arbetsformedlingen.se/platsbanken/annonser",
    match: "^https://(www\\.)?arbetsformedlingen\\.se/"
  },
  {
    id: "jobbsafari",
    name: "Jobbsafari",
    prefix: "JSJF_",
    site: "https://jobbsafari.se/lediga-jobb",
    match: "^https://(www\\.)?jobbsafari\\.se/"
  },
  {
    id: "nordicroles",
    name: "NordicRoles",
    prefix: "NRJF_",
    site: "https://nordicroles.com/jobs",
    match: "^https://(www\\.)?nordicroles\\.com/"
  },
  {
    id: "thehub",
    name: "The Hub",
    prefix: "THJF_",
    site: "https://thehub.io/jobs",
    match: "^https://(www\\.)?thehub\\.io/",
    pages: [{ file: "bookmarks.html", label: "★ Bookmarks" }]
  }
];

if (typeof module !== "undefined") module.exports = JF_SUBS;
