// Bookmarks page: the jobs the filter bookmarked (storage "bookmarks"), with a remembered Hide on each.
// Hiding a job here also adds it to userHiddenIds + rejectedIds, so it is hidden on thehub.io lists too
// (the same as the "✕ Hide" button on a green card).
const $ = (id) => document.getElementById(id);
let bookmarks = {};

async function load() {
  ({ bookmarks = {} } = await chrome.storage.local.get("bookmarks"));
  render();
}

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter((k) => k !== null && k !== undefined && k !== ""));
  return e;
}

function render() {
  const q = $("q").value.trim().toLowerCase();
  const showHidden = $("showHidden").checked;
  const all = Object.values(bookmarks).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  const hiddenN = all.filter((b) => b.hidden).length;
  $("hiddenCount").textContent = hiddenN ? `(${hiddenN})` : "";
  const rows = all.filter((b) => (showHidden || !b.hidden) && (!q || [b.title, b.company, b.place, b.reason].join(" ").toLowerCase().includes(q)));
  $("count").textContent = `${rows.length} of ${all.length}`;
  const list = $("list");
  list.textContent = "";
  if (!rows.length) {
    list.append(el("div", { className: "empty", textContent: all.length ? "No jobs to show." : "No bookmarks yet. Run the filter on a thehub.io job list: every matching job is added here." }));
    return;
  }
  for (const b of rows) {
    const hide = el("button", { textContent: b.hidden ? "Show again" : "✕ Hide", className: b.hidden ? "show" : "", title: b.hidden ? "Show this job again" : "Not a fit: hide this job (remembered)" });
    hide.onclick = () => setHidden(b.id, !b.hidden);
    const remove = el("button", { textContent: "Remove", className: "remove", title: "Delete the bookmark (the job will not be bookmarked again)" });
    remove.onclick = () => removeBookmark(b.id);
    const date = b.savedAt ? new Date(b.savedAt).toLocaleDateString() : "";
    list.append(
      el("div", { className: "job" + (b.hidden ? " hidden" : "") },
        el("span", { className: "score" + (typeof b.score === "number" ? "" : " none"), textContent: typeof b.score === "number" ? `AI ${b.score}` : "—" }),
        el("div", { className: "main" },
          el("a", { className: "title", href: b.url, target: "_blank", rel: "noopener", textContent: b.title || b.url }),
          el("div", { className: "meta", textContent: [b.company, b.place, date && "bookmarked " + date, b.hidden && "hidden"].filter(Boolean).join(" · ") }),
          b.reason ? el("div", { className: "reason", textContent: b.reason }) : null
        ),
        el("div", { className: "btns" }, hide, remove)
      )
    );
  }
}

async function setHidden(id, hidden) {
  const d = await chrome.storage.local.get(["bookmarks", "userHiddenIds", "rejectedIds"]);
  const bm = d.bookmarks || {};
  if (!bm[id]) return;
  bm[id].hidden = hidden;
  const uh = new Set(d.userHiddenIds || []);
  const rej = new Set(d.rejectedIds || []);
  if (hidden) {
    uh.add(id);
    rej.add(id);
  } else {
    uh.delete(id);
    rej.delete(id);
  }
  await chrome.storage.local.set({ bookmarks: bm, userHiddenIds: [...uh].slice(-10000), rejectedIds: [...rej].slice(-10000) });
}

async function removeBookmark(id) {
  if (!confirm("Remove this bookmark? The job will not be bookmarked again.")) return;
  const { bookmarks: bm = {} } = await chrome.storage.local.get("bookmarks");
  delete bm[id];
  await chrome.storage.local.set({ bookmarks: bm });
}

chrome.storage.onChanged.addListener((ch, area) => {
  if (area === "local" && ch.bookmarks) {
    bookmarks = ch.bookmarks.newValue || {};
    render();
  }
});
$("q").oninput = render;
$("showHidden").onchange = render;
load();
