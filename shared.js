// Job Tracker+ shared data layer: used by the page panel, the LinkedIn reader and the tracker page.
// Everything lives in chrome.storage.local. No network calls.
(() => {
  'use strict';
  if (globalThis.JTP) return;

  const KEY = 'jtp_jobs_v1'; // where earlier builds kept all jobs in one entry; moved to one entry per job on first run
  const PREFS = 'jtp_prefs_v1';
  const DAY = 86400000;
  const MAX_DESC = 40000;

  // "mine" holds the stage you set yourself. LinkedIn jobs without one get a stage worked out from LinkedIn.
  const STAGES = ['Saved', 'In progress', 'Applied', 'Interviewing', 'Offer', 'Rejected', 'Ghosted', 'Withdrawn', 'Not interested', 'Closed'];
  const APPLIED_STAGES = ['Applied', 'Interviewing', 'Offer', 'Rejected', 'Ghosted', 'Withdrawn'];
  const ACTIVE_STAGES = ['In progress', 'Applied', 'Interviewing', 'Offer'];
  const CLOSED_STAGES = ['Rejected', 'Ghosted', 'Withdrawn', 'Not interested', 'Closed'];
  const WORK_MODES = ['Remote', 'Hybrid', 'On-site'];
  const JOB_TYPES = ['Full-time', 'Part-time', 'Permanent', 'Contract', 'Temporary', 'Internship'];

  // The board's columns. The first stage of a group is what a job gets when dropped there.
  const GROUPS = [
    { id: 'saved', label: 'Saved', stages: ['Saved', 'In progress'] },
    { id: 'applied', label: 'Applied', stages: ['Applied'] },
    { id: 'interviewing', label: 'Interviewing', stages: ['Interviewing'] },
    { id: 'offer', label: 'Offer', stages: ['Offer'] },
    { id: 'closed', label: 'Closed', stages: CLOSED_STAGES },
  ];
  const groupOf = (stage) => GROUPS.find((g) => g.stages.includes(stage)) || GROUPS[0];
  // CSS class suffix for a stage's colour
  const tone = (stage) => ({
    Saved: 'saved', 'In progress': 'progress', Applied: 'applied', Interviewing: 'interview', Offer: 'offer', Rejected: 'rejected',
  }[stage] || 'closed');

  const BOARDS = [
    [/(^|\.)linkedin\./, 'LinkedIn'], [/(^|\.)indeed\./, 'Indeed'], [/(^|\.)reed\.co\.uk$/, 'Reed'],
    [/(^|\.)totaljobs\./, 'Totaljobs'], [/(^|\.)monster\./, 'Monster'], [/(^|\.)glassdoor\./, 'Glassdoor'],
    [/(^|\.)cv-library\./, 'CV-Library'], [/(^|\.)jobsite\.co\.uk$/, 'Jobsite'], [/(^|\.)cwjobs\./, 'CWJobs'],
    [/(^|\.)adzuna\./, 'Adzuna'], [/guardianjobs|jobs\.theguardian\.com/, 'Guardian Jobs'],
    [/welcometothejungle|(^|\.)otta\.com$/, 'Welcome to the Jungle'], [/(^|\.)wellfound\.com$|(^|\.)angel\.co$/, 'Wellfound'],
    [/(^|\.)ziprecruiter\./, 'ZipRecruiter'], [/(^|\.)dice\.com$/, 'Dice'], [/(^|\.)stepstone\./, 'StepStone'],
    [/(^|\.)xing\./, 'XING'], [/civilservicejobs|findajob\.dwp/, 'Gov.uk'], [/(^|\.)jobs\.nhs\.uk$|(^|\.)trac\.jobs$/, 'NHS Jobs'],
    [/(^|\.)escapethecity\./, 'Escape the City'], [/(^|\.)hired\.com$/, 'Hired'], [/(^|\.)simplyhired\./, 'SimplyHired'],
    [/(^|\.)jobs\.ac\.uk$/, 'jobs.ac.uk'], [/(^|\.)charityjob\.co\.uk$/, 'CharityJob'], [/(^|\.)civilservicejobs\.service\.gov\.uk$/, 'Civil Service Jobs'], [/(^|\.)workinstartups\.com$/, 'Work in Startups'], [/(^|\.)builtin\.com$/, 'Built In'],
  ];
  const SOURCES = [...new Set([...BOARDS.map((b) => b[1]), 'Company site', 'Recruiter', 'Referral', 'Email', 'Other'])];

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');

  // ---------- storage ----------
  // Each job is stored under its own key ("jtp_job:<id>"), so a change writes only the jobs that changed,
  // not the whole list. Earlier builds kept every job in one entry (KEY); that's moved over once.
  const PREFIX = 'jtp_job:';
  const isJobKey = (k) => k.startsWith(PREFIX);
  let moved = null;
  function moveOldData() {
    moved = moved || (async () => {
      const r = await chrome.storage.local.get(KEY);
      const old = r[KEY];
      if (!old || typeof old !== 'object') return;
      const have = new Set(await jobKeys());
      const put = {};
      // a job already stored on its own is newer than the old list's copy of it
      for (const [id, j] of Object.entries(old)) if (j && !have.has(PREFIX + id)) put[PREFIX + id] = j;
      if (Object.keys(put).length) await chrome.storage.local.set(put);
      await chrome.storage.local.remove(KEY); // only after every job is stored on its own
    })().catch((e) => { moved = null; throw e; });
    return moved;
  }
  async function jobKeys() {
    if (chrome.storage.local.getKeys) return (await chrome.storage.local.getKeys()).filter(isJobKey);
    return Object.keys(await chrome.storage.local.get(null)).filter(isJobKey);
  }
  async function readJobs() {
    await moveOldData();
    const keys = await jobKeys();
    const r = keys.length ? await chrome.storage.local.get(keys) : {};
    const jobs = {};
    for (const k of keys) if (r[k]) jobs[k.slice(PREFIX.length)] = r[k];
    return jobs;
  }
  async function getJobs() {
    try { return await readJobs(); } catch { return {}; }
  }
  async function getPrefs() {
    try { const r = await chrome.storage.local.get(PREFS); return r[PREFS] || {}; } catch { return {}; }
  }
  async function setPrefs(p) {
    try { await chrome.storage.local.set({ [PREFS]: { ...(await getPrefs()), ...p } }); } catch { /* extension reloaded */ }
  }

  // Read, change, write. Always starts from what is stored right now, so the tracker, the page panel
  // and a LinkedIn tab don't overwrite each other's changes. Calls from one page run one at a time.
  let chain = Promise.resolve();
  function queue(fn) {
    const p = chain.then(fn);
    chain = p.catch(() => {});
    return p;
  }
  // Only the jobs that changed (or were deleted) are written.
  const mutate = (fn) => queue(async () => {
    const jobs = await readJobs(); // throws if the extension was reloaded, so nothing is half-written
    const before = new Map(Object.entries(jobs).map(([id, j]) => [id, JSON.stringify(j)]));
    const out = await fn(jobs);
    const put = {};
    for (const [id, j] of Object.entries(jobs)) if (j && before.get(id) !== JSON.stringify(j)) put[PREFIX + id] = j;
    const gone = [...before.keys()].filter((id) => !jobs[id]).map((id) => PREFIX + id);
    if (Object.keys(put).length) await chrome.storage.local.set(put);
    if (gone.length) await chrome.storage.local.remove(gone);
    return out;
  });
  function onChange(cb) {
    try {
      chrome.storage.onChanged.addListener((ch, area) => {
        if (area === 'local' && Object.keys(ch).some(isJobKey)) cb(ch);
      });
    } catch { /* extension reloaded */ }
  }

  // ---------- urls, sources, duplicates ----------
  function linkedInId(url) {
    let u;
    try { u = new URL(url); } catch { return null; }
    if (!/(^|\.)linkedin\.com$/i.test(u.hostname)) return null;
    const m = u.pathname.match(/\/jobs\/view\/(?:[^/]*?-)?(\d{6,})/);
    return m ? m[1] : u.searchParams.get('currentJobId') || null;
  }

  function sourceFromUrl(url) {
    let h = '';
    try { h = new URL(url).hostname.toLowerCase(); } catch { return ''; }
    if (!/^https?:/.test(url)) return '';
    for (const [re, name] of BOARDS) if (re.test(h)) return name;
    return 'Company site';
  }

  // Company careers pages hosted on a hiring system usually have the company in the address.
  function companyFromUrl(url) {
    let u;
    try { u = new URL(url); } catch { return ''; }
    const h = u.hostname.toLowerCase();
    const seg = u.pathname.split('/').filter(Boolean);
    let slug = '';
    if (/(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|smartrecruiters\.com)$/.test(h)) slug = seg[0] || '';
    else {
      const m = h.match(/^([a-z0-9-]+)\.(?:wd\d+\.myworkdayjobs\.com|bamboohr\.com|teamtailor\.com|recruitee\.com|jobs\.personio\.(?:com|de)|breezy\.hr|pinpointhq\.com|applytojob\.com|workable\.com)$/);
      if (m) slug = m[1];
    }
    if (!slug || /^(jobs|careers|apply|embed|j|o|v\d+|boards|job-boards)$/i.test(slug)) return '';
    return decodeURIComponent(slug).replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  const KEEP_QUERY = /^(jk|vjk|currentjobid|gh_jid|jobid|job_id|jid|id|reqid|requisitionid|postingid|job|jl)$/i;
  function normUrl(url) {
    const li = linkedInId(url);
    if (li) return 'linkedin:' + li;
    try {
      const u = new URL(url);
      const q = [...u.searchParams].filter(([k]) => KEEP_QUERY.test(k)).map(([k, v]) => `${k.toLowerCase()}=${v}`).sort().join('&');
      return (u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '')).toLowerCase() + (q ? '?' + q : '');
    } catch {
      return String(url || '').trim().toLowerCase();
    }
  }

  const normName = (s) => String(s || '').toLowerCase().replace(/&/g, ' and ')
    .replace(/\b(ltd|limited|plc|inc|llc|gmbh|corp|corporation|co|company|group|uk|the)\b\.?/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();

  // Same posting: same LinkedIn id or same link (ignoring tracking bits in the address).
  function findSame(jobs, url, id) {
    if (id && jobs[id]) return jobs[id];
    if (!url) return null;
    const n = normUrl(url);
    return Object.values(jobs).find((j) => [j.url, ...(j.links || [])].some((l) => l && normUrl(l) === n)) || null;
  }
  // Probably the same job found on another site: same title and company.
  function findSimilar(jobs, title, company, skipId) {
    const t = normName(title), c = normName(company);
    if (!t || !c) return [];
    return Object.values(jobs).filter((j) => j.id !== skipId && normName(j.title) === t && normName(j.company) === c);
  }

  // ---------- stages and dates ----------
  // LinkedIn's tab bar text, wrongly read as a job's status by older versions
  const isTabBarText = (t) => /\b(applied|interview|archived|saved)\s*·\s*\d+\s*·/i.test(t || '') || /\bdate posted\b/i.test(t || '');
  function linkedInStage(j) {
    if (isTabBarText(j.statusText)) j = { ...j, status: '' };
    switch (j.status) {
      case 'Interviewing': return 'Interviewing';
      case 'Offer': return 'Offer';
      case 'Not selected': return 'Rejected';
      // the posting closed, but you're still in the process for it
      case 'Closed': return j.tab === 'APPLIED' ? 'Applied' : j.tab === 'INTERVIEW' ? 'Interviewing' : 'Closed';
    }
    if (j.tab === 'SAVED') return 'Saved';
    if (j.tab === 'IN_PROGRESS') return 'In progress';
    if (j.tab === 'INTERVIEW') return 'Interviewing';
    if (j.tab === 'ARCHIVED') return 'Closed'; // archived on LinkedIn, even if its card still says "Applied 4mo ago"
    if (j.tab === 'APPLIED' || ['Applied', 'Application viewed', 'Resume downloaded'].includes(j.status)) return 'Applied';
    if (j.status === 'Saved') return 'Saved';
    return '';
  }
  const stageOf = (j) => j.mine || linkedInStage(j) || 'Saved';
  const sourceOf = (j) => j.source || (j.tab ? 'LinkedIn' : sourceFromUrl(j.url) || 'Other');
  const fromLinkedInScan = (j) => !!j.tab;

  // stage timeline; ignored for jobs whose status came from LinkedIn's tab bar (it was never real)
  const historyOf = (j) => (isTabBarText(j.statusText) && !j.mine ? [] : j.history || []);
  const everIn = (j, list) => list.includes(stageOf(j)) || historyOf(j).some((h) => list.includes(h.s));
  // Applied means the job is, or has been, in an applied stage. A date on its own doesn't count:
  // a job saved for later with a date filled in is not an application.
  // LinkedIn archives jobs you applied to once the posting closes ("Applied 4mo ago · No longer accepting
  // applications"). Those are still applications.
  const linkedInApplied = (j) => !!j.tab && !isTabBarText(j.statusText) && /\b(applied|application viewed|resume downloaded|not moving forward|not selected)\b/i.test(j.statusText || '');
  const wasApplied = (j) => j.tab === 'APPLIED' || linkedInApplied(j) || everIn(j, APPLIED_STAGES);
  // Once interviewed, always interviewed: a later rejection doesn't take it away.
  // "interviewed" is your own yes/no from the job's details; without one it comes from the stage history.
  const gotInterview = (j) => j.interviewed === true || (j.interviewed !== false && everIn(j, ['Interviewing', 'Offer']));
  const gotOffer = (j) => everIn(j, ['Offer']);
  const heardBack = (j) => gotInterview(j) || everIn(j, ['Rejected']);

  // Best date we have: for applications the date applied (exact, or LinkedIn's "2w ago" guess);
  // for everything else LinkedIn's guess or when it was added.
  const whenOf = (j) => (wasApplied(j) ? j.appliedAt : null) ?? j.dateEst ?? (fromLinkedInScan(j) ? null : j.firstSeen ?? null);
  const whenIsExact = (j) => j.appliedAt != null && wasApplied(j);
  // The date an application was sent, or null if it wasn't (used for the insights).
  // A LinkedIn job with no date stays undated: the day it was imported isn't the day you applied.
  const appliedOn = (j) => (wasApplied(j) ? j.appliedAt ?? j.dateEst ?? (fromLinkedInScan(j) ? null : historyOf(j).find((h) => APPLIED_STAGES.includes(h.s))?.t ?? null) : null);
  // How rough that date is, in days: 0 when you entered it, otherwise LinkedIn's unit ("3d" → 1, "2w" → 7, "4mo" → 30).
  const appliedPrecision = (j) => (j.appliedAt != null ? 0 : j.dateEst != null ? Math.max(1, Math.round((j.prec || DAY) / DAY)) : 1);
  // When the application could have been sent: [from, to]. LinkedIn's "3mo ago" means 3 to 4 months ago.
  function appliedRange(j) {
    const t = appliedOn(j);
    if (t == null) return null;
    if (j.appliedAt != null || j.dateEst == null || !j.prec || j.prec <= DAY) return [t, t];
    return [t - j.prec, t];
  }

  const followUpDue = (j) => !!j.followUp && ACTIVE_STAGES.includes(stageOf(j)) && j.followUp <= todayStr();

  function todayStr(t = Date.now()) {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  const dateToMs = (s) => {
    const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3], 12).getTime() : null;
  };
  function fmtDate(t) {
    if (t == null) return '';
    const d = new Date(typeof t === 'string' ? dateToMs(t) : t);
    const opts = { day: 'numeric', month: 'short' };
    if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
    return d.toLocaleDateString(undefined, opts);
  }
  function ago(t) {
    const d = Math.floor((Date.now() - t) / DAY);
    if (d < 1) return 'today';
    if (d === 1) return 'yesterday';
    if (d < 7) return `${d}d ago`;
    if (d < 60) return `${Math.round(d / 7)}w ago`;
    if (d < 730) return `${Math.round(d / 30)}mo ago`;
    return `${Math.round(d / 365)}y ago`;
  }
  // "in 3 days", "today", "2 days late" for a YYYY-MM-DD follow-up date
  function dueText(s) {
    const t = dateToMs(s), today = dateToMs(todayStr());
    if (t == null) return '';
    const d = Math.round((t - today) / DAY);
    if (d === 0) return 'today';
    if (d === 1) return 'tomorrow';
    if (d > 1) return d < 14 ? `in ${d} days` : fmtDate(s);
    return d === -1 ? '1 day late' : `${-d} days late`;
  }

  // ---------- edits ----------
  const EDIT_FIELDS = ['title', 'company', 'location', 'workMode', 'jobType', 'url', 'source', 'mine', 'appliedAt',
    'coverLetter', 'salary', 'contact', 'followUp', 'note', 'description', 'interviewed'];

  function applyEdits(j, d, now = Date.now()) {
    const isNew = !j.firstSeen;
    const before = isNew ? null : stageOf(j);
    for (const k of EDIT_FIELDS) {
      if (!(k in d)) continue;
      j[k] = typeof d[k] === 'string' ? d[k].trim() : d[k];
    }
    if (j.description) j.description = j.description.slice(0, MAX_DESC);
    const after = stageOf(j);
    j.history = j.history || [];
    // never applied: an application date makes no sense, so don't keep one
    if (!wasApplied(j)) j.appliedAt = null;
    if (isNew) j.history.push({ s: after, t: (APPLIED_STAGES.includes(after) && j.appliedAt) || now });
    else if (before !== after) j.history.push({ s: after, t: now });
    j.firstSeen = j.firstSeen || now;
    j.updatedAt = now;
    return j;
  }

  function setStage(j, stage, now = Date.now()) {
    const d = { mine: stage };
    // first move into an applied stage: that's the application date (a LinkedIn "Saved 3d ago" isn't)
    if (APPLIED_STAGES.includes(stage) && !wasApplied(j)) d.appliedAt = dateToMs(todayStr(now));
    return applyEdits(j, d, now);
  }

  // Fill only the blanks of an existing job from freshly read page data.
  function fillBlanks(j, d) {
    for (const k of ['title', 'company', 'location', 'workMode', 'jobType', 'salary', 'description']) if (!j[k] && d[k]) j[k] = d[k];
    return j;
  }

  const newId = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // Saves form data as a new job, or onto the job with this id. extraLink: another posting of the same job.
  function saveJob(d, { id, extraLink } = {}) {
    return mutate((jobs) => {
      const key = id || linkedInId(d.url) || newId();
      const j = jobs[key] || { id: key };
      applyEdits(j, d);
      if (extraLink && normUrl(extraLink) !== normUrl(j.url || '')) j.links = uniq([...(j.links || []), extraLink]);
      jobs[key] = j;
      return j;
    });
  }
  const deleteJob = (id) => mutate((jobs) => { const j = jobs[id]; delete jobs[id]; return j; });
  const putJob = (j) => mutate((jobs) => { jobs[j.id] = j; return j; });

  // ---------- files ----------
  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function csvCell(v) {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheet formula injection
    return `"${s.replace(/"/g, '""')}"`;
  }

  globalThis.JTP = {
    KEY, PREFIX, DAY, MAX_DESC, STAGES, APPLIED_STAGES, ACTIVE_STAGES, CLOSED_STAGES, WORK_MODES, JOB_TYPES, SOURCES, GROUPS,
    groupOf, tone, esc, uniq, safeUrl, getJobs, getPrefs, setPrefs, mutate, onChange,
    linkedInId, sourceFromUrl, companyFromUrl, normUrl, normName, findSame, findSimilar,
    linkedInStage, stageOf, sourceOf, fromLinkedInScan, wasApplied, gotInterview, gotOffer, heardBack,
    isTabBarText, whenOf, whenIsExact, appliedOn, appliedPrecision, appliedRange, followUpDue, todayStr, dateToMs, fmtDate, ago, dueText,
    applyEdits, setStage, fillBlanks, newId, saveJob, deleteJob, putJob, download, csvCell,
  };
})();
