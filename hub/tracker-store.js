// Match history: every job a filter's AI marks as a match is kept in chrome.storage.local under
// "hub::applications" (outside the sub-extensions' namespaces). Background only: there is no page or
// menu for it (the Job Tracker UI and the Gmail menu were removed in 1.4.0). Records written by earlier
// versions (with status and notes) are kept as they are.
(() => {
  if (globalThis.JFTracker) return;
  const KEY = "hub::applications";
  const area = () => chrome.storage.local;

  // serialise read-modify-write (several scores can finish at the same time)
  let queue = Promise.resolve();
  const locked = (fn) => (queue = queue.then(fn, fn));

  async function all() {
    const d = await area().get(KEY);
    return Array.isArray(d[KEY]) ? d[KEY] : [];
  }
  const save = (list) => area().set({ [KEY]: list.slice(-5000) });

  const fold = (s) =>
    String(s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  const recordId = (site, title, company) => `${site}:${fold(company)}|${fold(title)}`.slice(0, 300);

  function upsert(rec) {
    return locked(async () => {
      const list = await all();
      const now = Date.now();
      const id = rec.id || recordId(rec.site || "manual", rec.title, rec.company);
      const i = list.findIndex((r) => r.id === id);
      if (i >= 0) {
        // keep earlier fields (status, notes, history, createdAt); refresh what the filter knows
        const keep = list[i];
        list[i] = { ...keep, ...rec, id, status: keep.status, notes: keep.notes, history: keep.history, createdAt: keep.createdAt, updatedAt: now };
      } else {
        list.push({ status: "Matched", notes: "", history: [], ...rec, id, createdAt: now, updatedAt: now });
      }
      await save(list);
      return list.find((r) => r.id === id);
    });
  }

  // Called by the service worker when a sub-extension's AI score says "match"
  function recordMatch(sub, job, result, sender) {
    if (!job || !job.title) return;
    return upsert({
      site: sub.id,
      siteName: sub.name,
      title: String(job.title).slice(0, 200),
      company: String(job.company || "").slice(0, 200),
      info: String(job.cardText || "").replace(/\s*\|\s*… checking\s*$/, "").slice(0, 400),
      url: (sender && (sender.url || (sender.tab && sender.tab.url))) || "",
      score: result.score,
      reason: result.reason || ""
    }).catch(() => {});
  }

  globalThis.JFTracker = { KEY, all, recordMatch };
})();
