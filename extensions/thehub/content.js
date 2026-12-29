(() => {
  // Guard against double injection. After the extension is reloaded, the old copy of
  // this script stays on the page but is disconnected; let the new copy take over.
  const alive = () => {
    try {
      return !!chrome.runtime?.id;
    } catch {
      return false;
    }
  };
  if (window.__thjfAlive && window.__thjfAlive()) return;
  window.__thjfAlive = alive;
  document.getElementById("thjf-panel")?.remove(); // panel left by a disconnected old copy

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let running = false;
  let stopRequested = false;
  let autoNextOn = false; // panel checkbox "Auto next page" (chrome.storage.local.autoNext)
  let hideRejected = true; // settings.hideRejected (also a panel checkbox)
  let lastDonePage = 0; // page number of the last finished run on this page (0 = none)

  // ================= DOM helpers (thehub.io, Nuxt, markup as of 2026-12) =================
  //   list:  /jobs (also /jobs?search=…&location=…&page=N), server-rendered, ~16 jobs per page
  //   card:  <div class="card card-job-find-list"> with span.card-job-find-list__position (title),
  //          div.bullet-inline-list > span (company, place, job type), and an empty
  //          <a class="card-job-find-list__link" href="/jobs/<24-hex id>"> over the whole card.
  //   pager: <a class="page-link" aria-label="Go to next page" href="/jobs?page=N">›</a>
  const LINK = 'a[href*="/jobs/"]';
  const ID_RE = /\/jobs\/([0-9a-f]{24})\/?(?:[?#]|$)/i;

  const linkId = (a) => ((a?.getAttribute("href") || "").match(ID_RE) || [])[1] || null;

  function getCards() {
    const links = [...document.querySelectorAll(LINK)].filter((a) => linkId(a) && !a.closest("header, footer, nav"));
    const cards = links.map((a) => {
      let el = a.closest(".card-job-find-list") || a;
      const id = linkId(a);
      // grow only while the wrapper holds just this one job (the list wraps each card in a spacing div)
      while (
        el.parentElement &&
        el.parentElement !== document.body &&
        !el.parentElement.matches("main, ul, ol, section") &&
        [...el.parentElement.querySelectorAll(LINK)].every((x) => linkId(x) === id || !linkId(x)) &&
        [...el.parentElement.children].filter((c) => !c.matches(".thjf-badge, .thjf-hide")).length === 1
      )
        el = el.parentElement;
      return el;
    });
    return [...new Set(cards)].filter((c) => cardJobId(c));
  }

  function cardJobId(card) {
    if (card.matches?.(LINK) && linkId(card)) return linkId(card);
    for (const a of card.querySelectorAll(LINK)) if (linkId(a)) return linkId(a);
    return null;
  }

  function cardHref(card) {
    const id = cardJobId(card);
    return id ? "https://thehub.io/jobs/" + id : null;
  }

  function findCard(id) {
    return getCards().find((c) => cardJobId(c) === id) || null;
  }

  const txt = (el) => (el?.textContent || "").replace(/\s+/g, " ").trim();
  function cardLines(card) {
    const raw = (card.innerText || card.textContent || "").split(/\n+/).map((l) => l.replace(/\s+/g, " ").trim());
    return raw.filter((l) => l && l.length < 200 && !/^(✓|✕|…|★|⚠|🚫|📍).*/.test(l) && l !== "✕ Hide");
  }
  const metaSpans = (card) => [...card.querySelectorAll(".bullet-inline-list > span")].map(txt).filter(Boolean);
  function cardTitle(card) {
    return txt(card.querySelector(".card-job-find-list__position")) || txt(card.querySelector("h1, h2, h3, h4")) || cardLines(card)[0] || cardJobId(card);
  }
  function cardCompany(card) {
    return metaSpans(card)[0] || cardLines(card)[1] || "";
  }
  // "London", "Copenhagen/Lisbon", "Remote" (the job type, e.g. "Full-time", is the last span)
  const JOB_TYPE = /^(full-time|part-time|internship|student|freelance|contract|temporary|co-founder|volunteer)$/i;
  function cardLocation(card) {
    return metaSpans(card).slice(1).filter((x) => !JOB_TYPE.test(x)).join(", ");
  }
  // Title and company (used by the keyword filter)
  const cardFields = (card) => [cardTitle(card), cardCompany(card)].filter(Boolean);
  const cardText = (card) => cardLines(card).join(" | ").slice(0, 600);

  const isSavedCard = () => false;

  // ================= Bookmarks =================
  // Every match is bookmarked twice: with the site's own save button when the user is logged in (see siteSave
  // below), and inside the extension (storage key "bookmarks": { id: {id, url, title, company, place, score,
  // reason, savedAt, hidden} }), listed on its Bookmarks page. savedIds = jobs bookmarked in the extension once;
  // never bookmarked again, so a job removed from the Bookmarks page doesn't come back.
  const savedIds = new Set();
  let bookmarkChain = Promise.resolve();

  // Returns "saved" or "done" (bookmarked before)
  function saveJob(id, info) {
    if (savedIds.has(id)) return Promise.resolve("done");
    savedIds.add(id);
    const p = bookmarkChain.then(async () => {
      const { bookmarks = {} } = await chrome.storage.local.get("bookmarks");
      if (!bookmarks[id]) bookmarks[id] = { id, url: "https://thehub.io/jobs/" + id, savedAt: Date.now(), hidden: false, ...info };
      await chrome.storage.local.set({ bookmarks, savedIds: [...savedIds].slice(-10000) });
      return "saved";
    });
    bookmarkChain = p.catch(() => {});
    return p;
  }

  // ================= Site save button (logged-in users; saved jobs are listed on /client/my-jobs) =================
  //   .card-job-find-list__tag > button.type-list with <img alt="save icon">
  //   saved: button.type-list.is-saved with <img alt="saved icon"> (changes after the site's server has answered)
  // The button is a toggle, so it is only clicked while it shows "not saved". siteSavedIds = jobs saved this way
  // once; never saved again, so a job the user unsaves on the site stays unsaved.
  const siteSavedIds = new Set();
  let siteSaveChain = Promise.resolve();
  const siteButton = (card) => card?.querySelector(".card-job-find-list__tag button.type-list") || null;
  const isSiteSaved = (btn) => !!btn && (btn.classList.contains("is-saved") || !!btn.querySelector('img[alt="saved icon"]'));

  // Returns "saved", "already" (saved before by the user), "done" (saved before by the extension),
  // "no-button" (not logged in) or "failed" (clicked, but the button did not change; tried again in the next run)
  function siteSave(id) {
    const p = siteSaveChain.then(async () => {
      if (siteSavedIds.has(id)) return "done";
      const btn = siteButton(findCard(id));
      if (!btn) return "no-button";
      const remember = () => {
        siteSavedIds.add(id);
        return chrome.storage.local.set({ siteSavedIds: [...siteSavedIds].slice(-10000) });
      };
      if (isSiteSaved(btn)) {
        await remember();
        return "already";
      }
      btn.click();
      for (let i = 0; i < 25; i++) {
        await sleep(200);
        if (isSiteSaved(siteButton(findCard(id)))) {
          await remember();
          return "saved";
        }
      }
      return "failed";
    });
    siteSaveChain = p.catch(() => {});
    return p;
  }

  // ================= Job page (fetched, not opened) =================
  function jsonLdJob(doc) {
    for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const data = JSON.parse(s.textContent);
        const list = [].concat(data, data?.["@graph"] || []).flat();
        const job = list.find((x) => x && [].concat(x["@type"]).includes("JobPosting"));
        if (job) return job;
      } catch {}
    }
    return null;
  }
  const htmlToText = (html) => {
    const d = new DOMParser().parseFromString(
      String(html || "").replace(/<li[^>]*>/gi, "\n• ").replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr)[^>]*>/gi, "\n"),
      "text/html"
    );
    return (d.documentElement.textContent || "").replace(/[ \t ]+/g, " ").replace(/ *\n[ \n]*/g, "\n").trim();
  };

  async function fetchDetail(id, url, attempt = 1) {
    const res = await fetch(url, { credentials: "include" });
    if (res.status === 429 && attempt < 3) {
      await sleep(3000 * attempt);
      return fetchDetail(id, url, attempt + 1);
    }
    if (!res.ok) throw new Error(`Job page HTTP ${res.status}`);
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    const ld = jsonLdJob(doc);
    const title = txt(doc.querySelector(".view-job-details__title, main h1, h1")) || ld?.title || "";
    const company = ld?.hiringOrganization?.name || txt(doc.querySelector('a[href^="/startups/"]'));
    const pagePlace = [...doc.querySelectorAll('.bullet-inline-list a[href*="location="]')].map(txt).filter(Boolean).join(", ");
    const ldPlace = [].concat(ld?.jobLocation || []).map((l) => [l?.address?.addressLocality, l?.address?.addressCountry?.name || l?.address?.addressCountry].filter(Boolean).join(", ")).filter(Boolean).join("; ");
    const where = pagePlace || ldPlace;
    const comp = [...doc.querySelectorAll(".compensation .value")].map(txt).filter(Boolean).join(" · ");

    const facts = [
      where && "Location: " + where + (ldPlace && ldPlace !== where ? ` (${ldPlace})` : ""),
      ld?.jobLocationType && "Location type: " + ld.jobLocationType,
      ld?.employmentType && "Employment: " + [].concat(ld.employmentType).join(", "),
      comp && "Compensation: " + comp,
      ld?.datePosted && "Published: " + String(ld.datePosted).slice(0, 10),
      ld?.validThrough && "Apply by: " + ld.validThrough
    ].filter(Boolean).join("\n");

    let prose = ld?.description ? htmlToText(ld.description) : "";
    if (prose.length < 200) {
      doc.querySelectorAll("script, style, svg, noscript, template, header, footer, nav, aside, form, button").forEach((e) => e.remove());
      doc.querySelectorAll("p, li, br, h1, h2, h3, h4, div, dd, section, tr, span").forEach((e) => e.append("\n"));
      prose = (doc.querySelector("main") || doc.body)?.textContent.replace(/[ \t ]+/g, " ").replace(/ *\n[ \n]*/g, "\n").trim() || prose;
    }
    const detailText = [facts, "=== Job description ===\n" + prose].filter(Boolean).join("\n\n").slice(0, 8000);
    return { title, company, where, detailText };
  }

  // ================= State =================
  // Remembered rejections (by AI, keyword or location). thehub.io has no "not interested"
  // button, so the extension hides these cards itself on every visit.
  const rejectedIds = new Set();
  // Jobs the user hid with the "Hide" button on a green card (a subset of rejectedIds, for the badge)
  const userHiddenIds = new Set();
  // Cached AI results, used to show badges again after a reload without a new AI call
  let scoreCacheView = {};

  chrome.storage.local.get(["autoNext", "settings", "rejectedIds", "userHiddenIds", "scoreCache", "savedIds", "siteSavedIds"]).then((d) => {
    autoNextOn = !!d.autoNext;
    hideRejected = d.settings?.hideRejected ?? true;
    for (const id of d.rejectedIds || []) rejectedIds.add(id);
    for (const id of d.userHiddenIds || []) userHiddenIds.add(id);
    for (const id of d.savedIds || []) savedIds.add(id);
    for (const id of d.siteSavedIds || []) siteSavedIds.add(id);
    scoreCacheView = d.scoreCache || {};
    ui.syncChecks();
  }).catch(() => {});
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== "local") return;
    if (ch.rejectedIds && !(ch.rejectedIds.newValue || []).length) {
      // "Forget rejected" in options
      rejectedIds.clear();
      userHiddenIds.clear();
      badges.clear();
    }
    if (ch.scoreCache) scoreCacheView = ch.scoreCache.newValue || {};
    if (ch.userHiddenIds) {
      // hidden or shown again on the Bookmarks page
      const now = new Set(ch.userHiddenIds.newValue || []);
      for (const id of [...userHiddenIds]) if (!now.has(id)) { userHiddenIds.delete(id); badges.delete(id); }
      for (const id of now) if (!userHiddenIds.has(id)) { userHiddenIds.add(id); badges.delete(id); }
    }
    if (ch.rejectedIds) {
      const now = new Set(ch.rejectedIds.newValue || []);
      for (const id of [...rejectedIds]) if (!now.has(id)) rejectedIds.delete(id);
      for (const id of now) rejectedIds.add(id);
    }
    if (ch.settings) hideRejected = ch.settings.newValue?.hideRejected ?? true;
    ui.syncChecks();
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === "THJF_TOGGLE") {
      if (running && !ui.visible()) {
        ui.show(); // panel was closed: just bring it back, keep running
        ui.status("Running…");
      } else if (running) {
        stopRequested = true;
        ui.status("Stopping after the current job…");
      } else if (!getCards().length) {
        diagnose();
      } else {
        run().catch((e) => {
          ui.status("Error: " + e.message);
          finish();
        });
      }
      sendResponse({ ok: true });
    }
  });

  // ================= Keyword filter =================
  // Not trimmed: spaces are significant (" Java " matches only the word). Case-insensitive substring.
  function parseBlockKeywords(str) {
    return String(str || "")
      .split(/[,\n]/)
      .filter((k) => k.trim() !== "")
      .map((k) => ({ k, low: k.toLowerCase() }));
  }
  function keywordHit(card, keywords) {
    if (!keywords.length) return null;
    for (const field of cardFields(card)) {
      const hay = (" " + field + " ").toLowerCase();
      for (const { k, low } of keywords) if (hay.includes(low)) return { keyword: k, field };
    }
    return null;
  }

  // Whole-word, trimmed (used for the location list)
  function parseKeywords(str) {
    return String(str || "")
      .split(/[,\n]/)
      .map((k) => k.trim())
      .filter(Boolean)
      .map((k) => ({
        k,
        re: new RegExp(`(^|[^\\p{L}\\p{N}])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[^\\p{L}\\p{N}]|$)`, "iu")
      }));
  }

  // ================= Location rule =================
  // place = the job page's location ("Helsinki", "Oslo, Norway"); mode = the card's work mode ("Remote", "Hybrid")
  const REMOTE_RE = /\bremote\b|distans|etätyö|fjernarbeid|telecommute|\bwfh\b/i;
  const COUNTRY_ONLY = /^(sweden|sverige|se|finland|suomi|fi|norway|norge|no|denmark|danmark|dk|iceland|ísland|is|europe|eu|emea|nordics?|scandinavia|worldwide|anywhere|united kingdom|uk|germany|deutschland|spain|portugal|netherlands|france|estonia|poland)$/i;
  function locationProblem(place, mode, places) {
    if (!places.length) return null; // rule disabled
    if (REMOTE_RE.test(mode || "") || REMOTE_RE.test(place || "")) return null;
    const p = String(place || "").replace(/\(.*?\)/g, "").trim();
    if (!p) return null; // unknown: let the AI decide
    if (p.split(/[,;]/).every((x) => COUNTRY_ONLY.test(x.trim()))) return null;
    if (places.some(({ re }) => re.test(p))) return null;
    return p;
  }

  // ================= Rejected cards (hide or fade) =================
  function rememberRejected(id) {
    if (!id || rejectedIds.has(id)) return;
    rejectedIds.add(id);
    chrome.storage.local.set({ rejectedIds: [...rejectedIds].slice(-10000) }).catch(() => {});
  }
  function rememberUserHidden(id) {
    userHiddenIds.add(id);
    chrome.storage.local.set({ userHiddenIds: [...userHiddenIds].slice(-10000) }).catch(() => {});
  }
  function styleCard(card, id) {
    const rej = rejectedIds.has(id);
    const want = rej ? (hideRejected ? "none" : "") : "";
    if (card.style.display !== want) card.style.display = want;
    const op = rej && !hideRejected ? "0.45" : "";
    if (card.style.opacity !== op) card.style.opacity = op;
  }

  // ================= Next page =================
  // The pager is plain links (?page=N) that load a new page, so the run continues after the load:
  // the page number to resume is kept in sessionStorage (this tab only).
  const RESUME_KEY = "thjf-resume-page";
  const pageParam = () => parseInt(new URL(location.href).searchParams.get("page") || "1", 10) || 1;
  function nextPageUrl() {
    const rel = document.querySelector('a[rel="next"][href], a.page-link[aria-label="Go to next page"][href]');
    if (rel) return rel.href;
    const want = pageParam() + 1;
    const link = [...document.querySelectorAll('a[href*="page="]')].find((a) => {
      try {
        const u = new URL(a.href, location.href);
        return u.pathname === location.pathname && parseInt(u.searchParams.get("page"), 10) === want;
      } catch {
        return false;
      }
    });
    return link ? link.href : null;
  }

  async function goToNextPage(pageNo) {
    const url = nextPageUrl();
    if (!url) return { ok: false, why: "no link to the next page (last page?)" };
    try {
      sessionStorage.setItem(RESUME_KEY, String(pageNo + 1));
    } catch {}
    location.href = url;
    await sleep(20000); // the page is replaced before this ends
    try {
      sessionStorage.removeItem(RESUME_KEY);
    } catch {}
    return { ok: false, why: "the next page did not load" };
  }

  // Run started by "Auto next page" on the previous page: continue here
  (async () => {
    let resume = 0;
    try {
      resume = parseInt(sessionStorage.getItem(RESUME_KEY) || "0", 10);
      sessionStorage.removeItem(RESUME_KEY);
    } catch {}
    if (!resume) return;
    const { autoNext } = await chrome.storage.local.get("autoNext");
    if (!autoNext) return;
    for (let i = 0; i < 20 && !getCards().length; i++) await sleep(500);
    if (!getCards().length || running) return;
    run(resume).catch((e) => {
      ui.status("Error: " + e.message);
      finish();
    });
  })();

  // ================= Cache =================
  async function getCache() {
    const { scoreCache } = await chrome.storage.local.get("scoreCache");
    return scoreCache || {};
  }
  async function putCache(id, result) {
    const c = await getCache();
    c[id] = { ...result, ts: Date.now() };
    await chrome.storage.local.set({ scoreCache: c });
  }

  // ================= Main loop =================
  async function run(pageNo = 1) {
    const { settings } = await chrome.storage.local.get("settings");
    const threshold = settings?.threshold ?? 55;
    const delayMs = (settings?.delaySec ?? 0.5) * 1000;
    const dryRun = !!settings?.dryRun;
    const autoSave = settings?.autoSave ?? true;
    const MAX_PARALLEL = 5; // AI requests in flight at once

    running = true;
    stopRequested = false;
    ui.show();
    ui.setRunning(true);
    if (pageNo === 1) ui.reset();
    else ui.log(`—— Page ${pageNo} ——`, "", "ok");
    ui.status((pageNo > 1 ? `Page ${pageNo} · ` : "") + (dryRun ? "Running (dry run: nothing will be hidden)…" : "Running…"));

    const stats = { match: 0, saved: 0, siteSaved: 0, rejected: 0, keyword: 0, location: 0, skipped: 0, errors: 0 };
    const keywords = parseBlockKeywords(settings?.blockKeywords);
    const places = parseKeywords(settings?.commuteLocations);
    const cache = await getCache();
    const inFlight = new Set();
    const saving = []; // clicks on the site's save button still being confirmed
    let loginHintShown = false;
    const processed = new Set();
    let done = 0;
    let total = 0;
    const refreshStatus = (extra = "") =>
      ui.status(`${pageNo > 1 ? `Page ${pageNo} · ` : ""}Checked ${done}/${total} · scoring ${inFlight.size}${extra ? " · " + extra : ""}`);

    // reject = remember + hide/fade (not in dry run)
    function reject(id) {
      if (dryRun) return;
      rememberRejected(id);
      const c = findCard(id);
      if (c) styleCard(c, id);
    }

    function applyResult(id, title, result) {
      const fit = result.decision === "match" && result.score >= threshold;
      badge(id, result, fit);
      if (fit) {
        stats.match++;
        ui.log(`✅ ${result.score} · ${title}`, result.reason, "ok");
        if (autoSave && !dryRun) {
          const c = findCard(id);
          saveJob(id, { title, company: c ? cardCompany(c) : "", place: c ? cardLocation(c) : "", score: result.score, reason: result.reason || "" })
            .then((r) => {
              if (r === "saved") {
                stats.saved++;
                ui.log(`★ bookmarked · ${title}`, "", "ok");
              }
              ui.stats(stats, dryRun);
            })
            .catch((e) => ui.log(`★ bookmark failed · ${title}`, e.message, "warn"));
          saving.push(
            siteSave(id)
              .then((r) => {
                if (r === "saved") {
                  stats.siteSaved++;
                  ui.log(`💾 saved on The Hub · ${title}`, "", "ok");
                } else if (r === "failed") {
                  ui.log(`💾 not saved on The Hub · ${title}`, "The save button did not change. Run again to retry.", "warn");
                } else if (r === "no-button" && !loginHintShown) {
                  loginHintShown = true;
                  ui.log("💾 no save button on this page", "Log in to thehub.io to save matches there too. They are on the extension's Bookmarks page.", "warn");
                }
                ui.stats(stats, dryRun);
              })
              .catch((e) => ui.log(`💾 not saved on The Hub · ${title}`, e.message, "warn"))
          );
        }
      } else {
        stats.rejected++;
        reject(id);
        ui.log(`❌ ${result.score} · ${title}`, result.reason, "bad");
      }
      ui.stats(stats, dryRun);
    }

    function handleError(id, title, e) {
      stats.errors++;
      badge(id, { label: "⚠ Error (not checked)", kind: "warn", reason: e.message }, false);
      ui.log(`⚠️ error · ${title}`, e.message, "warn");
      if (/HTTP 40[13]/.test(e.message) && !/Job page/.test(e.message)) {
        ui.status("API key rejected. Check the extension options.");
        stopRequested = true;
      }
      ui.stats(stats, dryRun);
    }

    // Two passes, in case the list re-rendered while we worked
    for (let pass = 0; pass < 2 && !stopRequested; pass++) {
      const cards = getCards().filter((c) => !processed.has(cardJobId(c)));
      if (!cards.length) break;
      total += cards.length;

      for (const card0 of cards) {
        if (stopRequested) break;
        const id = cardJobId(card0);
        processed.add(id);
        done++;
        chrome.runtime.sendMessage({ type: "THJF_STATE", running: true, progress: String(done) }).catch(() => {});
        const card = findCard(id) || card0;
        const title = cardTitle(card);

        if (isSavedCard(card)) {
          badge(id, { label: "★ Saved (skipped)", kind: "skip", reason: "Already saved, not checked again" }, false);
          stats.skipped++;
          ui.stats(stats, dryRun);
          continue;
        }

        // Rejected before (remembered or cached): hide again, no AI call
        const cached = cache[id];
        if (userHiddenIds.has(id)) {
          badge(id, { label: "✕ Hidden by you", kind: "skip", reason: "You hid this ad" }, false);
          reject(id);
          stats.rejected++;
          ui.log(`🙈 hidden by you before · ${title}`, cached?.reason || "", "bad");
          ui.stats(stats, dryRun);
          continue;
        }
        if (rejectedIds.has(id) || (cached && !(cached.decision === "match" && cached.score >= threshold))) {
          const why = cached?.reason || "previously rejected";
          badge(id, { label: "✕ Rejected before" + (cached ? ` · AI ${cached.score}` : ""), reason: why }, false);
          reject(id);
          stats.rejected++;
          ui.log(`✕ rejected before · ${title}`, why, "bad");
          ui.stats(stats, dryRun);
          continue;
        }

        const hit = keywordHit(card, keywords);
        if (hit) {
          badge(id, { label: `🚫 Keyword: ${hit.keyword.trim()}`, reason: `Keyword "${hit.keyword}" found in "${hit.field}"` }, false);
          reject(id);
          stats.keyword++;
          ui.log(`🚫 keyword "${hit.keyword}" · ${title}`, hit.field, "bad");
          ui.stats(stats, dryRun);
          continue;
        }

        if (cached) {
          applyResult(id, title, cached);
          continue;
        }

        while (inFlight.size >= MAX_PARALLEL && !stopRequested) await Promise.race(inFlight);
        if (stopRequested) break;

        const cardPlace = cardLocation(card);
        const badCardLoc = cardPlace && locationProblem(cardPlace, cardPlace, places);
        if (badCardLoc) {
          badge(id, { label: `📍 Location: ${badCardLoc}`, reason: `[Gap] Location ${badCardLoc} is not in your commutable places and not remote` }, false);
          reject(id);
          stats.location++;
          ui.log(`📍 not commutable/remote · ${title}`, badCardLoc, "bad");
          ui.stats(stats, dryRun);
          continue;
        }

        let job;
        try {
          refreshStatus("reading job page…");
          badge(id, { label: "… checking", kind: "skip", reason: "" }, false);
          const d = await fetchDetail(id, cardHref(card));
          // Location rule again on the job page's place, when the card had none
          const badLoc = cardPlace ? null : locationProblem(d.where, d.where, places);
          if (badLoc) {
            const r = { score: 0, decision: "reject", reason: `[Gap] Location ${badLoc} is not in your commutable places and not remote` };
            badge(id, { label: `📍 Location: ${badLoc}`, reason: r.reason }, false);
            reject(id);
            stats.location++;
            ui.log(`📍 not commutable/remote · ${title}`, badLoc, "bad");
            ui.stats(stats, dryRun);
            continue;
          }
          job = { title: d.title || title, company: d.company || cardCompany(card), cardText: cardText(card), detailText: d.detailText };
        } catch (e) {
          handleError(id, title, e);
          continue;
        }

        const p = chrome.runtime
          .sendMessage({ type: "THJF_SCORE", job })
          .then(async (resp) => {
            if (!resp?.ok) throw new Error(resp?.error || "No response from background");
            await putCache(id, resp.result);
            applyResult(id, job.title, resp.result);
          })
          .catch((e) => handleError(id, job.title, e))
          .finally(() => {
            inFlight.delete(p);
            refreshStatus();
          });
        inFlight.add(p);
        refreshStatus();
        if (delayMs) await sleep(delayMs);
      }
    }

    refreshStatus("waiting for the last scores…");
    await Promise.allSettled([...inFlight]);
    if (saving.length) {
      ui.status("Saving the matches on The Hub…");
      await Promise.allSettled(saving); // before a page change, which would cut them off
    }

    ui.status(stopRequested ? "Stopped." : `Done for this page (${done} ads).` + (autoNextOn ? "" : ' Tick "Auto next page" to continue.'));
    ui.stats(stats, dryRun);
    lastDonePage = stopRequested ? 0 : pageNo;

    if (!stopRequested && autoNextOn) {
      ui.status(`Page ${pageNo} done · going to the next page…`);
      const res = await goToNextPage(pageNo);
      lastDonePage = 0;
      if (res.ok && !stopRequested && autoNextOn) {
        finish();
        return run(pageNo + 1);
      }
      if (!res.ok) ui.log(`⏹ No next page after page ${pageNo}`, res.why, "warn");
      ui.status(stopRequested || res.ok ? "Stopped." : `Done · no next page after page ${pageNo} (${res.why}).`);
    }
    finish();
  }

  // "Auto next page" ticked after a page finished: go on right away
  async function continueWithNextPage() {
    const pageNo = lastDonePage;
    lastDonePage = 0;
    running = true;
    ui.setRunning(true);
    ui.status(`Page ${pageNo} done · going to the next page…`);
    const res = await goToNextPage(pageNo);
    running = false;
    if (res.ok && !stopRequested && autoNextOn) return run(pageNo + 1).catch((e) => { ui.status("Error: " + e.message); finish(); });
    if (!res.ok) ui.log(`⏹ No next page after page ${pageNo}`, res.why, "warn");
    ui.status(res.ok ? "Stopped." : `Done · no next page after page ${pageNo} (${res.why}).`);
    finish();
  }

  function finish() {
    running = false;
    stopRequested = false;
    ui.setRunning(false);
    chrome.runtime.sendMessage({ type: "THJF_STATE", running: false }).catch(() => {});
  }

  function diagnose() {
    const info = {
      url: location.href,
      adLinks: [...document.querySelectorAll(LINK)].filter(linkId).length,
      cards: getCards().length,
      nextPage: nextPageUrl(),
      sampleHrefs: [...document.querySelectorAll("main a[href]")].map((a) => a.getAttribute("href")).slice(0, 15),
      sampleClasses: [...new Set([...document.querySelectorAll("main [class]")].map((e) => e.className))].slice(0, 25)
    };
    console.log("[THJF] diagnostic", info);
    ui.show();
    ui.reset();
    ui.status(/^\/(jobs)?\/?$/.test(location.pathname) ? "No jobs found on this page. Diagnostic (send this to Claude):" : "Open a job list first (thehub.io/jobs).");
    ui.log("Diagnostic", JSON.stringify(info), "warn");
  }

  // ================= Badges =================
  // Badges and hiding are re-applied every second (cheap, and safe if the list changes).
  const badges = new Map(); // id -> {label, kind, reason}
  const BADGE_COLORS = { ok: "#1e8e3e", bad: "#c5221f", skip: "#6b7280", warn: "#b06000" };

  function badge(id, result, fit) {
    let label = result.label;
    if (!label) {
      const tag = (String(result.reason || "").match(/^\s*\[(\w+)\]/) || [])[1];
      label = `${fit ? "✓" : "✕"} AI ${result.score}${tag ? " · " + tag : ""}`;
    }
    badges.set(id, { label, kind: result.kind || (fit ? "ok" : "bad"), reason: result.reason || "" });
    const c = findCard(id);
    if (c) applyBadge(c, id);
  }

  function applyBadge(card, id) {
    const info = badges.get(id);
    if (!info) return;
    const existing = card.querySelector(":scope > .thjf-badge");
    if (existing && existing.textContent === info.label && existing.title === info.reason) return;
    existing?.remove();
    const b = document.createElement("div");
    b.className = "thjf-badge";
    b.textContent = info.label;
    b.title = info.reason;
    if (getComputedStyle(card).position === "static") card.style.position = "relative";
    Object.assign(b.style, {
      position: "absolute",
      right: "8px",
      top: "8px",
      maxWidth: "45%",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      zIndex: 5,
      padding: "2px 8px",
      borderRadius: "10px",
      font: "600 12px system-ui, sans-serif",
      color: "#fff",
      background: BADGE_COLORS[info.kind] || BADGE_COLORS.bad,
      cursor: "help"
    });
    card.appendChild(b);
    applyHideButton(card, id, info);
  }

  // "Hide" button on recommended (green) cards: the user read the ad and decided it is not a fit.
  // The job is remembered with the rejected ones, so it stays hidden on every visit and in later runs.
  function hideByUser(id) {
    rememberRejected(id);
    rememberUserHidden(id);
    setBookmarkHidden(id, true);
    badges.set(id, { label: "✕ Hidden by you", kind: "skip", reason: "You hid this ad" });
    const c = findCard(id);
    if (c) {
      applyBadge(c, id);
      styleCard(c, id);
    }
    ui.log(`🙈 hidden by you · ${c ? cardTitle(c) : id}`, "", "bad");
  }

  async function setBookmarkHidden(id, hidden) {
    const { bookmarks } = await chrome.storage.local.get("bookmarks");
    if (!bookmarks?.[id]) return;
    bookmarks[id].hidden = hidden;
    await chrome.storage.local.set({ bookmarks });
  }

  function applyHideButton(card, id, info) {
    const existing = card.querySelector(":scope > .thjf-hide");
    const want = info.kind === "ok" && !rejectedIds.has(id);
    if (!want) return existing?.remove();
    // left of the badge, so the site's save button under it stays free
    const right = 8 + (card.querySelector(":scope > .thjf-badge")?.offsetWidth || 0) + 6 + "px";
    if (existing) return void (existing.style.right = right);
    const btn = makeHideButton(() => hideByUser(id));
    Object.assign(btn.style, { position: "absolute", right, top: "8px", zIndex: 12 });
    card.appendChild(btn);
  }

  function makeHideButton(onHide) {
    const btn = document.createElement("div"); // not a <button>: the card itself is often a link
    btn.className = "thjf-hide";
    btn.setAttribute("role", "button");
    btn.tabIndex = 0;
    btn.textContent = "✕ Hide";
    btn.title = "Not a fit: hide this ad (it stays hidden after a reload)";
    Object.assign(btn.style, {
      padding: "1px 8px",
      borderRadius: "10px",
      font: "600 12px system-ui, sans-serif",
      color: "#c5221f",
      background: "#fff",
      border: "1px solid #c5221f",
      cursor: "pointer",
      userSelect: "none"
    });
    const stop = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };
    btn.addEventListener("pointerdown", stop);
    btn.addEventListener("mousedown", stop);
    btn.addEventListener("click", (e) => {
      stop(e);
      onHide();
    });
    btn.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        stop(e);
        onHide();
      }
    });
    return btn;
  }

  // ================= My jobs page (/client/my-jobs, the site's own saved and applied jobs) =================
  //   table.my-jobs tbody tr.status-saved|interested|applied|na|unsaved, 8 per page, ?page=N without a full load.
  // Rows have no link to the job: a click is handled by the site's script, so the id is read from the row's Vue
  // component. Only the page's own JavaScript can see that; the background script does it (THJF_TAG_ROWS) and
  // leaves the id in data-thjf-id. Hiding here never unsaves the job on the site.
  let showHiddenRows = false;
  let lastTag = 0;
  const isMyJobs = () => /^\/client\/my-jobs\/?$/.test(location.pathname);

  function rowInfo(row) {
    const spans = metaSpans(row);
    return { title: txt(row.querySelector(".card-job-find-list__position")), company: spans[0] || "", place: spans.slice(1).filter((x) => !JOB_TYPE.test(x)).join(", ") };
  }

  // Also keeps an entry on the Bookmarks page, where "Show again" works like for every other hidden job
  async function setRowHidden(id, info, hidden) {
    const d = await chrome.storage.local.get(["bookmarks", "userHiddenIds", "rejectedIds"]);
    const bookmarks = d.bookmarks || {};
    const hid = new Set(d.userHiddenIds || []);
    const rej = new Set(d.rejectedIds || []);
    if (hidden && !bookmarks[id]) bookmarks[id] = { id, url: "https://thehub.io/jobs/" + id, savedAt: Date.now(), ...info };
    if (bookmarks[id]) bookmarks[id].hidden = hidden;
    for (const set of [hid, rej, userHiddenIds, rejectedIds]) hidden ? set.add(id) : set.delete(id);
    await chrome.storage.local.set({ bookmarks, userHiddenIds: [...hid].slice(-10000), rejectedIds: [...rej].slice(-10000) });
  }

  function hiddenRowsPill(n) {
    let pill = document.getElementById("thjf-hidden-rows");
    if (!n) return pill?.remove();
    if (!pill) {
      pill = document.createElement("button");
      pill.id = "thjf-hidden-rows";
      Object.assign(pill.style, {
        position: "fixed", left: "16px", bottom: "16px", zIndex: 2147483646, padding: "8px 14px", borderRadius: "18px",
        border: "1px solid #c7d2fe", background: "#eef2ff", color: "#222", font: "600 13px system-ui, sans-serif",
        cursor: "pointer", boxShadow: "0 4px 14px rgba(0,0,0,.15)"
      });
      pill.onclick = () => {
        showHiddenRows = !showHiddenRows;
        updateMyJobs();
      };
      document.body.appendChild(pill);
    }
    const label = `${n} hidden by you on this page · ${showHiddenRows ? "Hide" : "Show"}`;
    if (pill.textContent !== label) pill.textContent = label;
  }

  function updateMyJobs() {
    if (!isMyJobs()) return hiddenRowsPill(0);
    const rows = [...document.querySelectorAll("table.my-jobs tbody tr")];
    if (rows.some((r) => !r.dataset.thjfId) && Date.now() - lastTag > 2000) {
      lastTag = Date.now();
      chrome.runtime.sendMessage({ type: "THJF_TAG_ROWS" }).then(() => updateMyJobs()).catch(() => {});
    }
    let hiddenN = 0;
    for (const row of rows) {
      const id = row.dataset.thjfId;
      if (!id) continue;
      const hidden = userHiddenIds.has(id);
      if (hidden) hiddenN++;
      const display = hidden && !showHiddenRows ? "none" : "";
      if (row.style.display !== display) row.style.display = display;
      const opacity = hidden ? "0.5" : "";
      if (row.style.opacity !== opacity) row.style.opacity = opacity;

      const box = row.querySelector(".card-job-find-list__title");
      let btn = row.querySelector(".thjf-row-hide");
      if (!box || (btn && btn.dataset.hidden === String(hidden))) continue;
      btn?.remove();
      btn = makeHideButton(() => setRowHidden(id, rowInfo(row), !hidden).then(updateMyJobs).catch(() => {}));
      btn.className = "thjf-row-hide";
      btn.dataset.hidden = String(hidden);
      btn.style.display = "inline-block";
      btn.style.marginTop = "6px";
      if (hidden) {
        btn.textContent = "Show again";
        btn.title = "Show this job again";
        btn.style.color = btn.style.borderColor = "#1e8e3e";
      } else {
        btn.title = "Not a fit: hide this job (it stays saved on The Hub)";
      }
      box.appendChild(btn);
    }
    hiddenRowsPill(hiddenN);
  }
  setInterval(() => alive() && updateMyJobs(), 500);

  // Every second: badges (also from the cache after a reload) and hiding of remembered rejections
  setInterval(() => {
    let threshold = 55;
    for (const card of getCards()) {
      const id = cardJobId(card);
      if (!badges.has(id)) {
        const c = scoreCacheView[id];
        if (userHiddenIds.has(id)) badges.set(id, { label: "✕ Hidden by you", kind: "skip", reason: "You hid this ad" });
        else if (c) badges.set(id, { label: `${c.decision === "match" ? "✓" : "✕"} AI ${c.score}`, kind: c.decision === "match" ? "ok" : "bad", reason: c.reason || "" });
        else if (rejectedIds.has(id)) badges.set(id, { label: "✕ Rejected before", kind: "bad", reason: "Rejected in an earlier run" });
      }
      applyBadge(card, id);
      styleCard(card, id);
    }
    ui.hiddenCount(getCards().filter((c) => rejectedIds.has(cardJobId(c))).length);
  }, 1000);

  // ================= Floating panel =================
  const ui = (() => {
    let root, statusEl, statsEl, logEl, autoNextEl, hideEl, hiddenEl;
    const history = [];
    function build() {
      root = document.createElement("div");
      root.id = "thjf-panel";
      root.innerHTML = `
        <div data-r="handle" title="Drag to move" style="display:flex;align-items:center;gap:8px;margin:-10px -12px 6px;padding:8px 12px;cursor:move;user-select:none;background:#eef2ff;border-radius:10px 10px 0 0;border-bottom:1px solid #c7d2fe">
          <strong style="flex:1">⠿ The Hub Job Filter</strong>
          <button data-a="bookmarks" style="cursor:pointer" title="Open the bookmarked jobs">★ Bookmarks</button>
          <button data-a="details" style="cursor:pointer" title="Show/hide per-ad report">Details ▾</button>
          <button data-a="rerun" style="cursor:pointer;display:none" title="Run again on this page">↻ Run again</button>
          <button data-a="stop" style="cursor:pointer">Stop</button>
          <button data-a="close" style="cursor:pointer">✕</button>
        </div>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;user-select:none"><input type="checkbox" data-a="autonext"> Auto next page <span style="color:#777">(until Stop)</span></label>
        <label style="display:flex;align-items:center;gap:6px;margin-bottom:4px;cursor:pointer;user-select:none"><input type="checkbox" data-a="hide"> Hide rejected <span data-r="hidden" style="color:#777"></span></label>
        <div data-r="status" style="margin-bottom:4px"></div>
        <div data-r="stats" style="margin-bottom:6px;color:#555"></div>
        <div data-r="log" style="display:none;max-height:420px;overflow:auto;border-top:1px solid #ddd;padding-top:4px"></div>`;
      Object.assign(root.style, {
        position: "fixed", left: "16px", bottom: "16px", width: "340px", zIndex: 2147483647,
        background: "#fff", color: "#222", border: "1px solid #ccc", borderRadius: "10px",
        boxShadow: "0 6px 24px rgba(0,0,0,.18)", padding: "10px 12px", font: "13px/1.4 system-ui, sans-serif"
      });
      statusEl = root.querySelector('[data-r="status"]');
      statsEl = root.querySelector('[data-r="stats"]');
      logEl = root.querySelector('[data-r="log"]');
      hiddenEl = root.querySelector('[data-r="hidden"]');
      autoNextEl = root.querySelector('[data-a="autonext"]');
      autoNextEl.onchange = () => {
        autoNextOn = autoNextEl.checked;
        chrome.storage.local.set({ autoNext: autoNextOn }).catch(() => {});
        if (autoNextOn && !running && lastDonePage > 0) continueWithNextPage();
      };
      hideEl = root.querySelector('[data-a="hide"]');
      hideEl.onchange = async () => {
        hideRejected = hideEl.checked;
        const { settings } = await chrome.storage.local.get("settings");
        await chrome.storage.local.set({ settings: { ...(settings || {}), hideRejected } });
      };
      syncChecks();

      const detailsBtn = root.querySelector('[data-a="details"]');
      const setExpanded = (on) => {
        logEl.style.display = on ? "block" : "none";
        root.style.width = on ? "480px" : "340px";
        detailsBtn.textContent = on ? "Details ▴" : "Details ▾";
        try { localStorage.setItem("thjf-panel-expanded", on ? "1" : "0"); } catch {}
        const r = root.getBoundingClientRect();
        if (r.right > window.innerWidth) root.style.left = Math.max(0, window.innerWidth - r.width - 8) + "px";
        if (r.bottom > window.innerHeight && root.style.top) root.style.top = Math.max(0, window.innerHeight - r.height - 8) + "px";
      };
      let expanded = false;
      try { expanded = localStorage.getItem("thjf-panel-expanded") === "1"; } catch {}
      detailsBtn.onclick = () => setExpanded((expanded = !expanded));
      root.querySelector('[data-a="rerun"]').onclick = () => {
        if (running) return;
        if (!getCards().length) return status("No jobs found on this page.");
        run().catch((e) => { status("Error: " + e.message); finish(); });
      };
      root.querySelector('[data-a="bookmarks"]').onclick = () => chrome.runtime.sendMessage({ type: "THJF_OPEN_BOOKMARKS" }).catch(() => {});
      root.querySelector('[data-a="stop"]').onclick = () => {
        if (running) {
          stopRequested = true;
          status("Stopping after the current job…");
        }
      };
      root.querySelector('[data-a="close"]').onclick = () => {
        root.remove();
        root = null;
      };
      document.body.appendChild(root);
      for (const h of history) render(...h);
      makeDraggable(root, root.querySelector('[data-r="handle"]'));
      setExpanded(expanded);
    }

    function makeDraggable(panel, handle) {
      const KEY = "thjf-panel-pos";
      const place = (x, y) => {
        x = Math.max(0, Math.min(x, window.innerWidth - panel.offsetWidth));
        y = Math.max(0, Math.min(y, window.innerHeight - 40));
        Object.assign(panel.style, { left: x + "px", top: y + "px", bottom: "auto", right: "auto" });
      };
      try {
        const pos = JSON.parse(localStorage.getItem(KEY) || "null");
        if (pos) place(pos.x, pos.y);
      } catch {}
      handle.addEventListener("pointerdown", (e) => {
        if (e.target.closest("button")) return;
        e.preventDefault();
        const r = panel.getBoundingClientRect();
        const dx = e.clientX - r.left;
        const dy = e.clientY - r.top;
        handle.setPointerCapture(e.pointerId);
        const move = (ev) => place(ev.clientX - dx, ev.clientY - dy);
        const up = () => {
          handle.removeEventListener("pointermove", move);
          handle.removeEventListener("pointerup", up);
          try {
            const r2 = panel.getBoundingClientRect();
            localStorage.setItem(KEY, JSON.stringify({ x: r2.left, y: r2.top }));
          } catch {}
        };
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", up);
      });
    }

    function show() {
      if (!root || !document.body.contains(root)) build();
      setRunning(running);
    }
    function setRunning(on) {
      if (!root) return;
      root.querySelector('[data-a="rerun"]').style.display = on ? "none" : "";
      root.querySelector('[data-a="stop"]').style.display = on ? "" : "none";
    }
    const visible = () => !!root && document.body.contains(root);
    function reset() {
      history.length = 0;
      if (logEl) logEl.innerHTML = "";
      if (statsEl) statsEl.textContent = "";
    }
    function status(t) {
      if (statusEl) statusEl.textContent = t;
    }
    function stats(s, dry) {
      if (statsEl)
        statsEl.textContent = `Match: ${s.match}${s.saved ? ` (★ ${s.saved} bookmarked)` : ""}${s.siteSaved ? ` (💾 ${s.siteSaved} saved on The Hub)` : ""} · ${dry ? "Would reject" : "Rejected"} by AI: ${s.rejected} · by keyword: ${s.keyword} · by location: ${s.location} · Errors: ${s.errors}`;
    }
    function log(head, detail, kind) {
      history.push([head, detail, kind]);
      if (history.length > 300) history.shift();
      render(head, detail, kind);
    }
    function render(head, detail, kind) {
      if (!logEl) return;
      const d = document.createElement("div");
      d.style.margin = "4px 0";
      d.style.color = kind === "ok" ? "#1e8e3e" : kind === "bad" ? "#c5221f" : "#b06000";
      d.innerHTML = `<div style="font-weight:600"></div><div style="color:#555;font-size:12px"></div>`;
      d.children[0].textContent = head;
      d.children[1].textContent = detail || "";
      logEl.prepend(d);
    }
    function syncChecks() {
      if (autoNextEl) autoNextEl.checked = autoNextOn;
      if (hideEl) hideEl.checked = hideRejected;
    }
    function hiddenCount(n) {
      if (hiddenEl) hiddenEl.textContent = n ? `(${n} on this page)` : "";
    }
    return { show, visible, setRunning, reset, status, stats, log, syncChecks, hiddenCount };
  })();
})();
