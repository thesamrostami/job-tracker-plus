// Job Tracker+: LinkedIn importer
// Runs only inside your LinkedIn tab. Reads your My Jobs pages (Saved, Applied, In progress, Archived)
// into the tracker. No network calls. Data lives in chrome.storage.local (see shared.js).
(() => {
  'use strict';
  if (window.__jtpLoaded) return;
  window.__jtpLoaded = true;

  let VERSION = '?';
  try { VERSION = chrome.runtime.getManifest().version; } catch { /* ignore */ }
  const DAY = 86400000;
  const UNIT_MS = { m: 60000, h: 3600000, d: DAY, w: 7 * DAY, mo: 30 * DAY, y: 365 * DAY };

  let stored = 0; // how many jobs are in the tracker
  let collecting = false;
  let stopReq = false;
  let panelOpen = false;
  let host, root;

  const txt = (el) => (el && typeof el.innerText === 'string' ? el.innerText : (el && el.textContent) || '');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = JTP.esc;

  // ---------- storage (local only) ----------
  async function refreshCount() {
    stored = Object.keys(await JTP.getJobs()).length;
    updateLauncher();
  }
  // Saves a batch of scraped jobs. Returns how many jobs are stored after.
  async function saveItems(items) {
    try {
      return await JTP.mutate((jobs) => {
        items.forEach((it) => upsert(jobs, it));
        return Object.keys(jobs).length;
      });
    } catch {
      return stored; // extension was reloaded; this tab needs a refresh
    }
  }

  // ---------- parsing ----------
  function unitKey(u) {
    u = u.toLowerCase();
    if (u.startsWith('mo')) return 'mo';
    if (u.startsWith('y')) return 'y';
    if (u.startsWith('w')) return 'w';
    if (u.startsWith('d')) return 'd';
    if (u.startsWith('h')) return 'h';
    return 'm';
  }

  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  function absDate(day, mon, year, now) {
    const m = MONTHS[String(mon).slice(0, 3).toLowerCase()];
    if (m == null || day < 1 || day > 31) return null;
    let y = year ? Number(year) : new Date(now).getFullYear();
    let t = new Date(y, m, Number(day), 12).getTime();
    if (!year && t > now + DAY) t = new Date(y - 1, m, Number(day), 12).getTime();
    return { t, p: DAY };
  }

  // Turns "Applied 2w ago" / "Applied on 3 Sep" into an approximate timestamp + how precise it is.
  function parseOne(text, now) {
    if (!text) return null;
    const a = text.match(/\b(a|an|one)\s+(minute|hour|day|week|month|year)\s+ago/i);
    if (a) { const k = unitKey(a[2]); return { t: now - UNIT_MS[k], p: UNIT_MS[k] }; }
    if (/\byesterday\b/i.test(text)) return { t: now - DAY, p: DAY };
    const m = text.match(/(\d+)\s*(mo|months?|yrs?|years?|y|w|weeks?|d|days?|h|hrs?|hours?|m|mins?|minutes?)\s+ago/i);
    if (m) {
      const k = unitKey(m[2]);
      return { t: now - Number(m[1]) * UNIT_MS[k], p: UNIT_MS[k] };
    }
    const dm = text.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\.?,?(?:\s+(\d{4}))?\b/);
    if (dm) { const r = absDate(dm[1], dm[2], dm[3], now); if (r) return r; }
    const md = text.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?\b/);
    if (md) { const r = absDate(md[2], md[1], md[3], now); if (r) return r; }
    if (/just now|today|moments? ago/i.test(text)) return { t: now, p: 3600000 };
    return null;
  }

  // When a card has several dates ("Posted 3w ago · Applied 1w ago"), prefer the one about you.
  function parseWhen(text, now) {
    if (!text) return null;
    const parts = text.split(/ · |(?=\()/);
    const mineFirst = [...parts.filter((l) => /applied|submitted|saved|viewed|downloaded|interview/i.test(l)), ...parts];
    for (const part of mineFirst) { const r = parseOne(part, now); if (r) return r; }
    return null;
  }

  function statusKey(t) {
    t = (t || '').toLowerCase();
    if (/interview/.test(t)) return 'Interviewing';
    if (/\boffer\b|\bhired\b/.test(t)) return 'Offer';
    if (/rejected|not selected|not moving forward|no longer being considered|not progressing/.test(t)) return 'Not selected';
    if (/longer accepting|closed|expired/.test(t)) return 'Closed';
    if (/downloaded/.test(t)) return 'Resume downloaded';
    if (/viewed/.test(t)) return 'Application viewed';
    if (/applied|submitted|application sent/.test(t)) return 'Applied';
    if (/\bsaved\b/.test(t)) return 'Saved';
    if (/posted/.test(t)) return 'Posted';
    return 'Other';
  }

  const NOISE = /^(easy apply|promoted|verified|·|•|…|\.\.\.|actively recruiting|be an early applicant|save|unsave|more actions|status is (online|offline|reachable)|connections?|\+?\d+ connections?|\+\d+|notes?|add (a )?note|edit note|yes|no|archive|unarchive|did you hear back\??|did you get an offer\??)$/i;
  // LinkedIn's "(Verified job)" tag after a title
  const cleanTitle = (t) => String(t || '').replace(/\s*\((verified( job)?|with verification)\)\s*$/i, '').replace(/,?\s*(with verification|verified)$/i, '').trim();
  const STATUS_RE = /\b(applied|applied on|submitted|application|posted|reposted|viewed|downloaded|ago|yesterday|today|no longer|accepting|expired|closed|archived|interview\w*|offer|rejected|not selected|not moving forward|saved on)\b/i;
  const JOB_RE = /\/jobs\/view\/(\d+)|[?&]currentJobId=(\d+)/;
  const JOB_SEL = 'a[href*="/jobs/view/"], a[href*="currentJobId="]';
  const jobId = (href) => { const m = (href || '').match(JOB_RE); return m ? (m[1] || m[2]) : null; };

  function tabFromText(t) {
    t = (t || '').toLowerCase();
    if (/applied/.test(t)) return 'APPLIED';
    if (/progress/.test(t)) return 'IN_PROGRESS';
    if (/interview/.test(t)) return 'INTERVIEW';
    if (/archiv/.test(t)) return 'ARCHIVED';
    if (/saved/.test(t)) return 'SAVED';
    return null;
  }

  function currentTab() {
    const p = new URLSearchParams(location.search);
    for (const k of ['cardType', 'stage', 'tab', 'filter', 'status']) {
      const v = p.get(k);
      if (v) return tabFromText(v) || v.toUpperCase();
    }
    const fromPath = tabFromText(location.pathname.replace(/tracker/i, ''));
    if (fromPath) return fromPath;
    // no hint in the URL: look for the selected tab/pill on the page
    const main = document.querySelector('main') || document.body;
    const sel = main.querySelectorAll('[aria-selected="true"], [aria-pressed="true"], [aria-checked="true"], [aria-current="page"], [aria-current="true"]');
    for (const el of sel) {
      const t = tabFromText(txt(el));
      if (t) return t;
    }
    return 'OTHER';
  }

  // Page that lists your saved/applied jobs (old "My Jobs" or new "Job tracker")
  function onJobsPage() {
    if (/my-items\/saved-jobs|tracker/i.test(location.pathname)) return true;
    const h = document.querySelector('main h1, main h2');
    return /^(job tracker|my jobs)/i.test(txt(h).trim() || '');
  }
  // Show the button on any jobs page so stored data and debug info are always reachable
  function showLauncher() {
    return onJobsPage() || /^\/(jobs|my-items)/.test(location.pathname);
  }

  // Climb up from the job link to the smallest block that holds only this one job.
  function cardFor(a) {
    let el = a, best = null, depth = 0;
    while (el && el !== document.body && depth < 10) {
      const ids = new Set();
      el.querySelectorAll(JOB_SEL).forEach((x) => {
        const id = jobId(x.href);
        if (id) ids.add(id);
      });
      if (ids.size > 1) break;
      best = el;
      if (el.tagName === 'LI') break;
      // new job tracker: each row has its own "More options for …" button and checkbox. Stop at the row,
      // or a page with a single job would read the whole page (header, tabs, pagination) as its card.
      if (el.querySelector('button[aria-label^="More options"], input[type="checkbox"]')) break;
      el = el.parentElement;
      depth++;
    }
    return best;
  }

  // Reads each separate piece of text in a card, in order. LinkedIn's new tracker puts title,
  // company and date in side-by-side spans, so the visible text runs together
  // ("Product OwnerOak Furnitureland · SwindonApplied 1d ago"). Reading the pieces keeps them apart.
  const HIDDEN_SEL = 'script,style,svg,noscript,button,.visually-hidden,.sr-only,.a11y-text,[class*="visually-hidden"]';
  const DATE_FRAG = /^\(?\s*(\d+\s*[a-z]+|an?|one)\s+ago\s*\)?$|^ago\)?$|^(on\s+)?\d{1,2}\s+[A-Za-z]{3,9}\.?(\s+\d{4})?\)?$|^(on\s+)?[A-Za-z]{3,9}\.?\s+\d{1,2}(,?\s+\d{4})?\)?$/i;
  const STATUS_WORD_ONLY = /^\(?(applied|applied on|posted|reposted|saved|saved on|viewed|submitted)\)?$/i;

  function segments(el) {
    const raw = [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (!p || p.closest(HIDDEN_SEL)) return NodeFilter.FILTER_REJECT;
        return n.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      },
    });
    const blocks = [];
    const BLOCK = 'p,div,li,h1,h2,h3,h4,h5,h6,section,article,a';
    while (w.nextNode()) { raw.push(w.currentNode.textContent); blocks.push(w.currentNode.parentElement.closest(BLOCK)); }

    // join pieces that are really one phrase ("Applied " + "1d ago"): a space at the seam, inside the same
    // line of the card. Separate lines ("Product Manager " / "SGI · Oxfordshire") stay apart.
    const joined = [];
    raw.forEach((t, i) => {
      const clean = t.replace(/\s+/g, ' ').trim();
      if (i > 0 && joined.length && blocks[i] === blocks[i - 1] && (/\s$/.test(raw[i - 1]) || /^\s/.test(t))) joined[joined.length - 1] += ' ' + clean;
      else joined.push(clean);
    });

    const segs = [];
    for (const t of joined) {
      if (t === segs[segs.length - 1]) continue; // screen-reader duplicate
      const prev = segs[segs.length - 1];
      if (prev && DATE_FRAG.test(t) && (STATUS_RE.test(prev) || STATUS_WORD_ONLY.test(prev))) {
        segs[segs.length - 1] = prev + ' ' + t; // "Applied" + "1d ago"
      } else if (prev && /^\(/.test(t) && !STATUS_RE.test(t) && !STATUS_RE.test(prev)) {
        segs[segs.length - 1] = prev + ' ' + t; // "Swindon" + "(Hybrid)"
      } else {
        segs.push(t);
      }
    }
    return segs;
  }

  // Last resort when a card is one single piece of text: split on known words.
  function splitJammed(s) {
    const m = s.match(/(Applied|Application viewed|Resume downloaded|No longer accepting|Posted|Reposted|Saved|Interview\w*|Submitted)/);
    const statusText = m ? s.slice(m.index).replace(/\)?\(/g, ' · (').trim() : '';
    let head = m ? s.slice(0, m.index) : s;
    let loc = '';
    if (head.includes(' · ')) { const i = head.indexOf(' · '); loc = head.slice(i + 3); head = head.slice(0, i); }
    const b = head.match(/^(.*[a-z0-9)])([A-Z][^]*)$/); // "Product OwnerOak Furnitureland"
    return { title: b ? b[1] : head, company: b ? b[2] : '', location: loc, statusText };
  }

  function scrapePage() {
    const main = document.querySelector('main') || document.body;
    const byId = new Map();
    main.querySelectorAll(JOB_SEL).forEach((a) => {
      const id = jobId(a.href);
      if (!id) return;
      const first = segments(a).filter((t) => !NOISE.test(t))[0] || '';
      const e = byId.get(id);
      if (!e) {
        const card = cardFor(a);
        if (card) byId.set(id, { id, card, title: first });
      } else if (!e.title || (first && first.length > e.title.length && !STATUS_RE.test(first))) {
        e.title = first;
      }
    });

    const tab = currentTab();
    const out = [];
    for (const { id, card, title: rawTitle } of byId.values()) {
      const segs = segments(card).filter((t) => !NOISE.test(t));
      let title = cleanTitle(rawTitle);
      let company = '', loc = '', statusText = '';

      if (segs.length <= 1) {
        const j = splitJammed(segs[0] || title);
        ({ title, company, statusText } = j);
        loc = j.location;
      } else {
        // the new tracker repeats the title (once for screen readers with "(Verified job)", once on screen)
        const rest = segs.filter((t) => t !== rawTitle && t !== title && cleanTitle(t) !== title);
        const status = rest.filter((t) => STATUS_RE.test(t));
        let other = rest.filter((t) => !STATUS_RE.test(t) && t !== '·' && t !== '•');
        const companyLink = card.querySelector('a[href*="/company/"]');
        const linked = companyLink ? segments(companyLink)[0] : '';
        if (linked) other = [linked, ...other.filter((t) => t !== linked)];
        company = other[0] || '';
        loc = other[1] || '';
        if (company.includes(' · ')) {
          // "Company · Location" is one line in the card: that location is the right one
          const [c, ...more] = company.split(' · ');
          loc = more.join(' · ');
          company = c;
        }
        statusText = status.join(' · ');
      }
      // the tab bar ("Applied · 45 · Interview · 4 · Archived") sometimes gets caught in a card's text
      if (JTP.isTabBarText(statusText)) statusText = '';

      let t = tab;
      if (t === 'OTHER') {
        const k = statusKey(statusText);
        if (['Applied', 'Application viewed', 'Resume downloaded', 'Not selected', 'Offer'].includes(k)) t = 'APPLIED';
        else if (k === 'Interviewing') t = 'INTERVIEW';
        else if (k === 'Saved') t = 'SAVED';
      }
      out.push({
        id,
        title: title || '(no title found)',
        company: company.trim(),
        location: loc.trim(),
        statusText,
        tab: t,
        ord: (currentPageNum() || 1) * 1000 + out.length,
        url: `https://www.linkedin.com/jobs/view/${id}/`,
      });
    }
    return out;
  }

  function upsert(jobs, it) {
    const now = Date.now();
    const old = jobs[it.id] || {};
    if (!it.statusText && old.statusText && !/[a-z][A-Z]/.test(old.title || '')) it.statusText = old.statusText;
    if (!it.company && old.company) it.company = old.company;
    if (!it.location && old.location) it.location = old.location;

    // LinkedIn lists interview jobs under Applied too: don't let that undo the interview
    // (unless we've already seen it leave the Interview tab)
    let alsoApplied = old.alsoApplied || null;
    if (old.tab === 'INTERVIEW' && it.tab === 'APPLIED' && old.leftTab !== 'INTERVIEW' && !/not selected|not moving forward|rejected/i.test(it.statusText || '')) {
      it.tab = 'INTERVIEW';
      alsoApplied = now;
    } else if (it.tab !== 'INTERVIEW') alsoApplied = null;
    let dateEst = old.dateEst ?? null;
    let prec = old.prec ?? null;
    // A new kind of date ("Saved" → "Applied") replaces the old one. The same application archived
    // ("Applied 2w ago" → "Applied 1mo ago") keeps the more precise date.
    const applyDate = (t) => /\bapplied\b/i.test(t || '');
    if (old.tab && old.tab !== it.tab && !(applyDate(old.statusText) && applyDate(it.statusText))) { dateEst = null; prec = null; }
    const w = parseWhen(it.statusText, now);
    // keep the more precise estimate ("3w ago" beats a later "1mo ago")
    if (w && (dateEst == null || prec == null || w.p <= prec)) { dateEst = w.t; prec = w.p; }

    const rec = {
      ...old,
      ...it,
      leftTab: null, // seen again, so we know where it is
      alsoApplied,
      dateEst,
      prec,
      status: statusKey(it.statusText),
      source: old.source || 'LinkedIn',
      mine: old.mine || '',
      note: old.note || '',
      firstSeen: old.firstSeen || now,
      lastSeen: now,
    };
    // You set this job's stage in the tracker, then it changed on LinkedIn: the newer change wins.
    if (rec.mine && old.tab && JTP.linkedInStage(old) !== JTP.linkedInStage(rec)) rec.mine = '';
    // keep a timeline of stage changes (used for "heard back" / "interviews" stats)
    const stage = JTP.stageOf(rec);
    const hist = old.history ? [...old.history] : [];
    if (!hist.length || JTP.stageOf(old) !== stage) hist.push({ s: stage, t: hist.length ? now : dateEst ?? now });
    rec.history = hist;
    jobs[it.id] = rec;
  }

  // ---------- pagination ----------
  // LinkedIn's new job tracker: <button aria-label="Page 2" aria-current="true"> and a plain "Next" button
  const pageBtnCurrent = () => (document.querySelector('main') || document).querySelector('button[aria-label^="Page "][aria-current="true"]');
  const offPage = (b) => !b || b.disabled || b.getAttribute('aria-disabled') === 'true';

  function currentPageNum() {
    const pb = pageBtnCurrent();
    if (pb) { const n = parseInt(pb.getAttribute('aria-label').replace(/\D+/g, ''), 10); if (!isNaN(n)) return n; }
    const main = document.querySelector('main') || document;
    const pag = main.querySelector('.artdeco-pagination, [class*="pagination"]');
    if (!pag) return null;
    const cur = pag.querySelector('[aria-current="true"], [aria-current="page"], li.active button, li.selected button');
    const n = cur ? parseInt(txt(cur), 10) : NaN;
    return isNaN(n) ? null : n;
  }
  function findNext() {
    const main = document.querySelector('main') || document;
    const pb = pageBtnCurrent();
    if (pb) {
      const n = parseInt(pb.getAttribute('aria-label').replace(/\D+/g, ''), 10);
      const nextNum = main.querySelector(`button[aria-label="Page ${n + 1}"]`);
      if (!offPage(nextNum)) return nextNum;
      const nextBtn = [...main.querySelectorAll('button')].find((b) => /^next$/i.test(txt(b).trim()));
      // no "Page n+1" button (pages hidden behind "…"): use Next. On the last page it's disabled or
      // does nothing, and the reading loop stops when the list doesn't change.
      return offPage(nextBtn) ? null : nextBtn;
    }
    const pag = main.querySelector('.artdeco-pagination, [class*="pagination"]') || main;
    const direct = pag.querySelector(
      'button[aria-label="Next"], button[aria-label*="next" i], .artdeco-pagination__button--next'
    );
    if (direct && !direct.disabled && direct.getAttribute('aria-disabled') !== 'true') return direct;

    const more = [...main.querySelectorAll('button')].find(
      (b) => /^(show|load|see) more/i.test(txt(b).trim()) && !b.disabled
    );
    if (more) return more;

    const cur = pag.querySelector('[aria-current="true"], [aria-current="page"], li.active button, li.selected button');
    const n = cur ? parseInt(txt(cur), 10) : NaN;
    if (!isNaN(n)) {
      const want = String(n + 1);
      return [...pag.querySelectorAll('button, a')].find(
        (b) => txt(b).trim() === want || b.getAttribute('aria-label') === `Page ${want}`
      ) || null;
    }
    return null;
  }

  const pageSig = () => scrapePage().map((i) => i.id).join(',');

  async function waitForChange(oldSig, timeout) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      await sleep(300);
      if (stopReq) return false;
      const s = pageSig();
      if (s && s !== oldSig) { await sleep(400); return true; }
    }
    return false;
  }

  async function collectAll() {
    if (collecting) return;
    collecting = true;
    stopReq = false;
    toggleCollectButtons();
    let pages = 0;
    const tab = currentTab();
    const fromStart = (currentPageNum() || 1) === 1;
    const seen = [];
    let complete = false;
    try {
      while (!stopReq && pages < 200) {
        const items = scrapePage();
        setBroken(pageProblem(items));
        if (broken) break;
        seen.push(...items);
        stored = await saveItems(items);
        pages++;
        setProgress(`Reading page ${pages}. ${stored} jobs in your tracker so far.`);
        updateLauncher();
        const next = findNext();
        if (!next) { complete = true; break; }
        const sig = pageSig();
        next.click();
        const changed = await waitForChange(sig, 12000);
        if (!changed) {
          // Next did nothing: fine if this was the last page
          const n = currentPageNum();
          complete = !!n && !document.querySelector(`button[aria-label="Page ${n + 1}"]`);
          break;
        }
        await sleep(800 + Math.random() * 1200); // go slow, like a person would
      }
      setProgress(
        broken
          ? (pages ? `Stopped after ${pages} page(s): the next page couldn't be read.` : '')
          : stopReq
          ? `Stopped after ${pages} page(s).`
          : `Done. Read ${pages} page(s). ${stored} jobs in your tracker.`
      );
      if (complete && fromStart && !stopReq && !broken) await noteMoved(tab, seen);
    } finally {
      collecting = false;
      toggleCollectButtons();
      updateLauncher();
    }
  }

  // LinkedIn redesigns these pages now and then. If there are job links but the cards can't be read
  // properly, save nothing (rather than fill the tracker with wrong data) and say so.
  let broken = '';
  const JUNK_COMPANY = /^(job tracker|my jobs|connections?|notes?|add note|\d+ selected|did you .*\?)$/i;
  function pageProblem(items) {
    const main = document.querySelector('main') || document;
    const links = new Set([...main.querySelectorAll(JOB_SEL)].map((a) => jobId(a.href)).filter(Boolean)).size;
    if (links >= 2 && !items.length) return 'none';
    if (items.length >= 3) {
      const good = items.filter((i) => i.title && i.title !== '(no title found)' && !i.title.includes(' · ') && i.company
        && !JUNK_COMPANY.test(i.company) && JTP.normName(i.company) !== JTP.normName(i.title)).length;
      if (good / items.length < 0.5) return 'garbled';
    }
    return '';
  }
  function setBroken(b) {
    if (b === broken) return;
    broken = b;
    $('warn').hidden = !b;
    $('warn').innerHTML = b
      ? '<b>LinkedIn seems to have changed this page.</b> Job Tracker+ can\'t read it reliably, so nothing from this page was saved and your tracker is unchanged. To report it, click <b>Show what it sees (debug)</b> below and send that text along with your report.'
      : '';
    $('launch').classList.toggle('broken', !!b);
    $('launch').title = b ? "Job Tracker+ can't read this LinkedIn page" : 'Job Tracker+';
  }

  // passive: whatever page you look at gets saved
  let lastSig = '';
  async function passive() {
    if (!onJobsPage() || collecting) return;
    const items = scrapePage();
    setBroken(pageProblem(items));
    if (broken || !items.length) return;
    const sig = currentTab() + ':' + items.map((i) => i.id).join(',');
    if (sig === lastSig) return;
    lastSig = sig;
    stored = await saveItems(items);
    // the whole tab is on this one page: anything we had under it has moved on LinkedIn
    if (!findNext() && (currentPageNum() || 1) === 1) await noteMoved(currentTab(), items);
    updateLauncher();
  }

  const TAB_LABEL = { SAVED: 'Saved', IN_PROGRESS: 'In progress', APPLIED: 'Applied', INTERVIEW: 'Interview', ARCHIVED: 'Archived' };
  // After seeing a whole tab: jobs we had under it that aren't there any more were moved on LinkedIn
  // (to Archived, say). We can't see where until you open that tab, so mark them and say so.
  async function noteMoved(tab, items) {
    if (!TAB_LABEL[tab] || !items.length) return;
    const ids = new Set(items.map((i) => i.id));
    let moved = [];
    try {
      moved = await JTP.mutate((jobs) => {
        const out = [];
        for (const j of Object.values(jobs)) {
          if (j.tab !== tab || ids.has(j.id)) continue;
          // gone from Interview but we've seen it under Applied: that's where it is now
          if (tab === 'INTERVIEW' && j.alsoApplied) {
            const before = JTP.stageOf(j);
            j.tab = 'APPLIED';
            j.alsoApplied = null;
            if (j.mine && JTP.linkedInStage({ ...j, tab: 'INTERVIEW' }) !== JTP.linkedInStage(j)) j.mine = '';
            const after = JTP.stageOf(j);
            if (after !== before) (j.history = j.history || []).push({ s: after, t: Date.now() });
            continue;
          }
          if (j.leftTab !== tab) { j.leftTab = tab; j.leftAt = Date.now(); }
          out.push(j.title);
        }
        return out;
      });
    } catch { return; }
    if (moved.length) {
      setProgress(`${moved.length} job${moved.length === 1 ? ' is' : 's are'} no longer under ${TAB_LABEL[tab]} on LinkedIn: ${moved.slice(0, 3).join(', ')}${moved.length > 3 ? '…' : ''}. Open the tab ${moved.length === 1 ? 'it' : 'they'} moved to (usually Archived) to update the tracker.`);
    }
  }

  // ---------- UI: a small panel for reading LinkedIn. The full tracker opens in its own tab. ----------
  const CSS = `
  :host{all:initial}
  *{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
  .wrap{--bg:#fff;--bg2:#f6f7f9;--line:#e4e7ec;--field:#d0d5dd;--ink:#101828;--muted:#667085;--brand:#2b3a8c;--brand-h:#222e72;--soft:#eef0fb}
  @media (prefers-color-scheme:dark){.wrap{--bg:#17191e;--bg2:#1f2228;--line:#2e323b;--field:#3a3f4a;--ink:#eceef2;--muted:#9aa2b1;--brand:#5b6cf0;--brand-h:#6f7ef3;--soft:#262b45}}
  #launch{position:fixed;right:20px;bottom:20px;display:flex;align-items:center;gap:8px;padding:9px 10px 9px 14px;border-radius:999px;border:0;background:var(--brand);color:#fff;font-size:13px;font-weight:600;cursor:pointer;box-shadow:0 10px 30px rgba(16,24,40,.3)}
  #launch:hover{background:var(--brand-h)}
  #launch.broken{background:#b54708}
  #launch.broken .n::after{content:" !"}
  .warnbox{padding:10px 12px;border-radius:10px;background:#fffaeb;border:1px solid #fedf89;color:#7a2e0e;font-size:12.5px;line-height:1.45}
  @media (prefers-color-scheme:dark){.warnbox{background:#3a2a12;border-color:#7a4b12;color:#fcd9a8}}
  #launch .n{padding:1px 8px;border-radius:999px;background:rgba(255,255,255,.18);font-variant-numeric:tabular-nums}
  #panel{position:fixed;right:20px;bottom:72px;width:min(360px,calc(100vw - 32px));background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:14px;overflow:hidden;box-shadow:0 24px 64px rgba(16,24,40,.22);font-size:13px}
  #panel[hidden]{display:none}
  header{display:flex;justify-content:space-between;align-items:center;padding:12px 12px 12px 16px;border-bottom:1px solid var(--line)}
  .brand{font-size:14px;font-weight:700}
  .local{display:block;font-size:11.5px;font-weight:400;color:var(--muted)}
  .body{padding:14px 16px 16px;display:grid;gap:12px;line-height:1.45}
  .stat{display:flex;align-items:baseline;gap:8px}
  .stat b{font-size:26px;line-height:1;font-variant-numeric:tabular-nums}
  .row{display:flex;gap:6px;flex-wrap:wrap}
  button{font:inherit;font-size:13px;font-weight:600;padding:7px 12px;border-radius:8px;border:1px solid var(--field);background:var(--bg);color:var(--ink);cursor:pointer}
  button:hover{background:var(--bg2)}
  button:focus-visible{outline:none;box-shadow:0 0 0 3px rgba(68,90,214,.3)}
  button.primary{background:var(--brand);border-color:var(--brand);color:#fff}
  button.primary:hover{background:var(--brand-h)}
  button:disabled{opacity:.5;cursor:default}
  button.icon{border:0;background:transparent;color:var(--muted);width:30px;height:30px;padding:0}
  button.icon:hover{background:var(--bg2);color:var(--ink)}
  button.ghost{border:0;background:transparent;color:var(--muted);font-weight:500;padding:7px 6px}
  button[hidden]{display:none}
  .muted{color:var(--muted);font-size:12.5px}
  .progress:empty{display:none}
  .progress{padding:9px 11px;border-radius:10px;background:var(--soft)}
  #dbg[hidden]{display:none}
  #dbgText{width:100%;height:160px;font:11px/1.4 ui-monospace,Menlo,Consolas,monospace;padding:8px;border:1px solid var(--field);border-radius:8px;background:var(--bg2);color:var(--ink)}
  `;

  function buildUI() {
    host = document.createElement('div');
    host.id = 'jtp-host';
    host.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483646;';
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <div class="wrap">
      <button id="launch" title="Job Tracker+">Job Tracker+<span class="n" id="launchN">0</span></button>
      <div id="panel" role="dialog" aria-label="Job Tracker+" hidden>
        <header>
          <div class="brand">Job Tracker+<span class="local">Import from LinkedIn · saved in this browser only</span></div>
          <button id="close" class="icon" aria-label="Close" title="Close (Esc)">✕</button>
        </header>
        <div class="body">
          <div class="stat"><b id="count">0</b><span class="muted">jobs in your tracker</span></div>
          <div class="muted" id="where"></div>
          <div class="row">
            <button id="collect" class="primary" title="Clicks through every page of this tab and saves each job">Read all pages</button>
            <button id="stop" hidden>Stop</button>
            <button id="open">Open tracker</button>
          </div>
          <div id="warn" class="warnbox" role="alert" hidden></div>
          <div id="progress" class="progress" role="status"></div>
          <div class="row"><button id="debug" class="ghost">Show what it sees (debug)</button></div>
          <div id="dbg" hidden><textarea id="dbgText" readonly></textarea></div>
        </div>
      </div>
      </div>`;
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      root.adoptedStyleSheets = [sheet];
    } catch {
      const st = document.createElement('style');
      st.textContent = CSS;
      root.prepend(st);
    }
    document.body.appendChild(host);

    // stop LinkedIn keyboard shortcuts from grabbing keys while typing in the panel
    ['keydown', 'keyup', 'keypress'].forEach((t) => host.addEventListener(t, (e) => e.stopPropagation()));

    $('launch').onclick = () => openPanel(!panelOpen);
    $('close').onclick = () => openPanel(false);
    $('open').onclick = openTracker;
    $('collect').onclick = collectAll;
    $('stop').onclick = () => { stopReq = true; };
    $('debug').onclick = showDebug;
    window.addEventListener('jtp-key', (e) => { if (panelOpen && e.detail && e.detail.key === 'Escape') openPanel(false); });
  }

  const $ = (id) => root.getElementById(id);

  function openTracker() {
    try {
      chrome.runtime.sendMessage({ type: 'jtp-open-tracker' });
    } catch {
      setProgress('The extension was updated. Refresh this page, then try again.');
    }
  }

  function openPanel(open) {
    panelOpen = open;
    $('panel').hidden = !open;
    if (open) { passive(); updateLauncher(); $('open').focus(); }
  }

  function setProgress(t) { $('progress').textContent = t || ''; }
  function toggleCollectButtons() {
    $('collect').hidden = collecting;
    $('stop').hidden = !collecting;
  }

  function updateLauncher() {
    if (!host) return;
    const show = showLauncher();
    $('launch').style.display = show ? '' : 'none';
    $('launchN').textContent = stored;
    $('count').textContent = stored;
    $('where').textContent = onJobsPage()
      ? 'Jobs on this page are saved as you look at them. Go to page 1 of a tab (Saved, Applied…) and click Read all pages to get the rest.'
      : 'Open My Jobs (Saved, Applied…) to read your LinkedIn jobs into the tracker.';
    $('collect').disabled = !onJobsPage();
    if (!show && panelOpen) openPanel(false);
  }

  // Shows what the extension sees on this page. Stays on screen; nothing is sent anywhere.
  function showDebug() {
    const main = document.querySelector('main');
    const links = (main || document).querySelectorAll(JOB_SEL);
    const items = scrapePage();
    const firstCard = items.length ? cardFor((main || document).querySelector(JOB_SEL)) : null;
    const pag = [...(main || document).querySelectorAll('button')]
      .map((b) => (b.getAttribute('aria-label') || txt(b)).trim())
      .filter((t) => t && t.length < 40).slice(-15);
    const info = [
      'path: ' + location.pathname + location.search,
      'title: ' + document.title,
      'main found: ' + !!main,
      'tracker page: ' + onJobsPage(),
      'tab detected: ' + currentTab(),
      'job links: ' + links.length,
      'jobs parsed: ' + items.length,
      'stored: ' + stored,
      'next button: ' + (findNext() ? (txt(findNext()) || findNext().getAttribute('aria-label') || 'yes').trim() : 'none'),
      'buttons (last 15): ' + pag.join(' | '),
      '--- first 2 parsed ---',
      JSON.stringify(items.slice(0, 2), null, 1),
      '--- first card text ---',
      firstCard ? txt(firstCard).slice(0, 400) : '(none)',
    ].join('\n');
    $('dbg').hidden = false;
    $('dbgText').value = info;
    $('dbgText').select();
  }

  // ---------- start ----------
  (async () => {
    buildUI();
    await refreshCount();
    JTP.onChange(() => { if (!collecting) refreshCount(); });
    let href = '';
    setInterval(() => {
      if (location.href !== href) {
        href = location.href;
        lastSig = '';
        updateLauncher();
        setTimeout(passive, 1200);
      }
    }, 800);
    let t;
    new MutationObserver(() => {
      if (!onJobsPage()) return;
      clearTimeout(t);
      t = setTimeout(passive, 1200);
    }).observe(document.body, { childList: true, subtree: true });
  })();
})();
