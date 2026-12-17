// Job Tracker+ tracker page: Board, List and Insights views, and a side drawer for each job.
(() => {
  'use strict';
  const { esc, DAY, STAGES, GROUPS } = JTP;
  const $ = (id) => document.getElementById(id);
  const qsa = (sel, el = document) => [...el.querySelectorAll(sel)];

  let jobs = {};
  const S = { view: 'board', q: '', source: 'ALL', range: 'ALL', due: false, group: 'all', sort: 'date_desc', limit: {} };

  // ---------- data ----------
  async function reload() { jobs = await JTP.getJobs(); }

  function matches(j, now) {
    if (S.source !== 'ALL' && JTP.sourceOf(j) !== S.source) return false;
    if (S.due && !JTP.followUpDue(j)) return false;
    if (S.range !== 'ALL') {
      const w = JTP.whenOf(j);
      if (S.range === 'NODATE') { if (w != null) return false; } else if (w == null || now - w > Number(S.range) * DAY) return false;
    }
    const q = S.q.trim().toLowerCase();
    if (q && ![j.title, j.company, j.location, j.note, j.statusText, j.contact, j.salary, j.jobType, JTP.sourceOf(j), JTP.stageOf(j), j.description]
      .join(' ').toLowerCase().includes(q)) return false;
    return true;
  }
  const filtered = () => { const now = Date.now(); return Object.values(jobs).filter((j) => matches(j, now)); };

  const SORTS = {
    date_desc: ['Newest first'], date_asc: ['Oldest first'], updated: ['Recently updated'], company: ['Company A–Z'],
    title: ['Job title A–Z'], stage: ['Stage'], follow: ['Follow-up date'],
  };
  function sortList(list, key = S.sort) {
    const ord = (a, b) => (a.ord ?? 9e9) - (b.ord ?? 9e9); // LinkedIn's own order (newest first)
    const date = (dir) => (a, b) => {
      const x = JTP.whenOf(a), y = JTP.whenOf(b);
      if ((x == null) !== (y == null)) return x == null ? 1 : -1;
      return dir * ((y || 0) - (x || 0)) || ord(a, b);
    };
    const text = (get) => (a, b) => {
      const x = get(a) || '', y = get(b) || '';
      if (!x !== !y) return x ? -1 : 1; // blanks last
      return x.localeCompare(y, undefined, { sensitivity: 'base', numeric: true });
    };
    const then = (...fns) => (a, b) => { for (const f of fns) { const r = f(a, b); if (r) return r; } return 0; };
    const fn = {
      date_desc: date(1), date_asc: date(-1),
      updated: (a, b) => Math.max(b.updatedAt || 0, b.lastSeen || 0) - Math.max(a.updatedAt || 0, a.lastSeen || 0) || ord(a, b),
      company: then(text((j) => j.company), date(1)), title: then(text((j) => j.title), date(1)),
      stage: then((a, b) => STAGES.indexOf(JTP.stageOf(a)) - STAGES.indexOf(JTP.stageOf(b)), date(1)),
      follow: then(text((j) => j.followUp), date(1)),
    }[key] || date(1);
    return list.sort(fn);
  }

  // ---------- little pieces ----------
  const stagePill = (stage, asButton = false, attrs = '') =>
    `<${asButton ? 'button type="button"' : 'span'} class="pill t-${JTP.tone(stage)}" ${attrs}>${esc(stage)}</${asButton ? 'button' : 'span'}>`;

  function whenText(j) {
    const w = JTP.whenOf(j);
    if (w == null) return '';
    if (!JTP.whenIsExact(j) && j.dateEst != null) return '~' + JTP.ago(w);
    return JTP.ago(w);
  }
  function whenTitle(j) {
    const w = JTP.whenOf(j);
    if (w == null) return '';
    const full = new Date(w).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
    if (JTP.whenIsExact(j)) return `Applied ${full}`;
    if (j.dateEst != null) return `About ${full}, worked out from LinkedIn's "${j.statusText || ''}"`;
    return `Added ${full}`;
  }
  const metaLine = (j) => JTP.uniq([j.location, j.workMode, j.salary]).join(' · ');

  // ---------- header bits ----------
  function setOptions(el, pairs, value) {
    const html = pairs.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
    el.value = pairs.some(([v]) => v === value) ? value : pairs[0][0];
    return el.value;
  }
  function countBy(list, get) {
    const m = new Map();
    list.forEach((j) => { const k = get(j) || ''; m.set(k, (m.get(k) || 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }

  function renderChrome(all) {
    qsa('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === S.view)));
    S.source = setOptions($('fSource'), [['ALL', 'All sites'], ...countBy(all, JTP.sourceOf).map(([k, n]) => [k, `${k} (${n})`])], S.source);
    S.range = setOptions($('fRange'), [['ALL', 'Any time'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 3 months'], ['NODATE', 'No date']], S.range);
    $('fDue').setAttribute('aria-pressed', String(S.due));
    $('fDue').hidden = S.view === 'insights';
    $('fClear').hidden = S.source === 'ALL' && S.range === 'ALL' && !S.due && !S.q;
    $('filters').hidden = !all.length;
    const due = all.filter(JTP.followUpDue);
    $('due').hidden = !due.length || S.due;
    if (due.length) {
      $('due').innerHTML = `<span aria-hidden="true">🔔</span><span><b>${due.length} follow-up${due.length > 1 ? 's' : ''} due</b> · ${due.slice(0, 3).map((j) => esc(j.company || j.title)).join(', ')}${due.length > 3 ? '…' : ''}</span><button class="link" id="showDue">Show ${due.length > 1 ? 'them' : 'it'}</button>`;
      $('showDue').onclick = () => { S.due = true; S.view = S.view === 'insights' ? 'list' : S.view; render(); };
    }
  }

  function render() {
    const all = Object.values(jobs);
    renderChrome(all);
    if (!all.length) { renderEmpty(); return; }
    const list = filtered();
    if (S.view === 'list') renderList(list, all);
    else if (S.view === 'insights') {
      // insights follow the site and date filters, not the search text or "follow-ups due"
      const { q, due } = S;
      Object.assign(S, { q: '', due: false });
      const l = filtered();
      Object.assign(S, { q, due });
      renderInsights(l);
    }
    else renderBoard(list);
  }

  function renderEmpty() {
    $('view').innerHTML = `
      <div class="empty">
        <h2>Start tracking your job hunt</h2>
        <p>Everything stays in this browser. Nothing is sent anywhere.</p>
        <div class="steps">
          <div class="step"><span class="num">1</span><div><b>Open any job posting</b> (Indeed, Reed, a company careers page…) and click the <b>Job Tracker+</b> button in Chrome's toolbar, or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>J</kbd>.</div></div>
          <div class="step"><span class="num">2</span><div><b>Check the details</b> it filled in. If something's wrong, click <b>🎯</b> next to it and point at the right text on the page.</div></div>
          <div class="step"><span class="num">3</span><div><b>On LinkedIn</b>, open My Jobs and use <b>Read all pages</b> on the Job Tracker+ button to bring everything in at once.</div></div>
        </div>
        <button class="btn primary" id="emptyAdd">＋ Add a job by hand</button>
      </div>`;
    $('emptyAdd').onclick = () => openDrawer(null);
  }

  // ---------- board ----------
  const BOARD_LIMIT = 60;
  const LEFT = { SAVED: 'Saved', IN_PROGRESS: 'In progress', APPLIED: 'Applied', INTERVIEW: 'Interview', ARCHIVED: 'Archived' };
  function card(j) {
    const stage = JTP.stageOf(j);
    const due = JTP.followUpDue(j);
    const meta = metaLine(j);
    const closed = JTP.CLOSED_STAGES.includes(stage) || stage === 'In progress';
    return `
      <div class="card" draggable="true" data-id="${esc(j.id)}" tabindex="0" role="button" aria-label="${esc(j.title)}${j.company ? ', ' + esc(j.company) : ''}">
        <div class="ct">${esc(j.title)}</div>
        ${j.company ? `<div class="cc">${esc(j.company)}</div>` : ''}
        ${meta ? `<div class="cm">${esc(meta)}</div>` : ''}
        <div class="cf">
          ${closed ? stagePill(stage) : ''}
          <span class="src">${esc(JTP.sourceOf(j))}</span>
          ${due ? `<span class="duebadge" title="Follow-up due">Follow up</span>` : ''}
          ${closed && JTP.gotInterview(j) ? `<span class="ivbadge" title="You had an interview for this one">Interviewed</span>` : ''}
          ${j.leftTab ? `<span class="duebadge" title="No longer under ${esc(LEFT[j.leftTab] || j.leftTab)} on LinkedIn. Open the LinkedIn tab it moved to (usually Archived) to update it.">Moved on LinkedIn</span>` : ''}
          <span class="sp"></span>
          <span class="when" title="${esc(whenTitle(j))}">${esc(whenText(j))}</span>
        </div>
      </div>`;
  }

  function renderBoard(list) {
    sortList(list, S.sort === 'date_asc' ? 'date_asc' : S.sort === 'updated' ? 'updated' : 'date_desc');
    $('view').innerHTML = `<div class="board">${GROUPS.map((g) => {
      const items = list.filter((j) => g.stages.includes(JTP.stageOf(j)));
      const lim = S.limit[g.id] || BOARD_LIMIT;
      return `
        <section class="col" data-group="${g.id}">
          <div class="col-h"><span class="dot c-${JTP.tone(g.stages[0])}"></span>${esc(g.label)}<span class="n">${items.length}</span><span class="sp"></span>
            <button data-addto="${esc(g.stages[0])}" title="Add a job to ${esc(g.label)}" aria-label="Add a job to ${esc(g.label)}">＋</button></div>
          <div class="cards">${items.slice(0, lim).map(card).join('')}</div>
          ${items.length > lim ? `<button class="btn small showmore" data-more="${g.id}">Show ${Math.min(items.length - lim, 200)} more</button>` : ''}
          ${!items.length ? `<div class="col-empty">${S.q || S.source !== 'ALL' || S.range !== 'ALL' || S.due ? 'No matches' : 'Drag jobs here'}</div>` : ''}
        </section>`;
    }).join('')}</div>`;
  }

  // drag and drop between columns
  let dragId = null;
  $('view').addEventListener('dragstart', (e) => {
    const c = e.target.closest('.card');
    if (!c) return;
    dragId = c.dataset.id;
    c.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
  });
  $('view').addEventListener('dragend', () => { dragId = null; qsa('.card.dragging, .col.drop').forEach((el) => el.classList.remove('dragging', 'drop')); });
  $('view').addEventListener('dragover', (e) => {
    const col = e.target.closest('.col');
    if (!col || !dragId) return;
    e.preventDefault();
    qsa('.col.drop').forEach((c) => c !== col && c.classList.remove('drop'));
    col.classList.add('drop');
  });
  $('view').addEventListener('dragleave', (e) => {
    const col = e.target.closest('.col');
    if (col && !col.contains(e.relatedTarget)) col.classList.remove('drop');
  });
  $('view').addEventListener('drop', (e) => {
    const col = e.target.closest('.col');
    if (!col || !dragId) return;
    e.preventDefault();
    col.classList.remove('drop');
    const g = GROUPS.find((x) => x.id === col.dataset.group);
    const j = jobs[dragId];
    if (!g || !j || g.stages.includes(JTP.stageOf(j))) return;
    if (g.stages.length > 1) {
      stageMenu(e.clientX, e.clientY, j, g.stages);
    } else moveStage(j.id, g.stages[0]);
  });

  async function moveStage(id, stage) {
    const before = jobs[id] && structuredClone(jobs[id]);
    if (!before || JTP.stageOf(before) === stage) return;
    await JTP.mutate((js) => { if (js[id]) JTP.setStage(js[id], stage); });
    await reload();
    render();
    if (drawerId === id) refreshDrawerStage();
    toast(`Moved to ${stage || JTP.stageOf(jobs[id] || before)}`, async () => { await JTP.putJob(before); await reload(); render(); if (drawerId === id) refreshDrawerStage(); });
  }

  // ---------- list ----------
  const LIST_LIMIT = 200;
  function renderList(list, all) {
    const inGroup = (j, g) => g === 'all' || (GROUPS.find((x) => x.id === g) || { stages: [] }).stages.includes(JTP.stageOf(j));
    const counts = Object.fromEntries([['all', list.length], ...GROUPS.map((g) => [g.id, list.filter((j) => inGroup(j, g.id)).length])]);
    const rows = sortList(list.filter((j) => inGroup(j, S.group)));
    const lim = S.limit.list || LIST_LIMIT;
    $('view').innerHTML = `
      <div class="stagetabs" role="tablist">
        <button role="tab" data-group="all" aria-selected="${S.group === 'all'}">All <span class="n">${counts.all}</span></button>
        ${GROUPS.map((g) => `<button role="tab" data-group="${g.id}" aria-selected="${S.group === g.id}"><span class="dot c-${JTP.tone(g.stages[0])}"></span>${esc(g.label)} <span class="n">${counts[g.id]}</span></button>`).join('')}
      </div>
      ${rows.length ? `
      <div class="tablecard"><table class="jobs">
        <thead><tr><th>Job</th><th>Stage</th><th class="hide-sm">Where</th><th>Date</th><th class="hide-sm">Follow up</th><th></th></tr></thead>
        <tbody>${rows.slice(0, lim).map((j) => {
          const stage = JTP.stageOf(j);
          const url = JTP.safeUrl(j.url);
          const due = JTP.followUpDue(j);
          const sub = JTP.uniq([j.company, j.location, j.workMode]).join(' · ');
          return `<tr data-id="${esc(j.id)}" tabindex="0">
            <td><div class="jt">${esc(j.title)}</div>${sub ? `<div class="js">${esc(sub)}</div>` : ''}</td>
            <td>${stagePill(stage, true, `data-stage-of="${esc(j.id)}" title="Change stage"`)}</td>
            <td class="hide-sm"><span class="src">${esc(JTP.sourceOf(j))}</span></td>
            <td class="date" title="${esc(whenTitle(j))}">${JTP.whenOf(j) == null ? '<span class="est">–</span>' : JTP.whenIsExact(j) ? esc(JTP.fmtDate(JTP.whenOf(j))) : `<span class="est">${esc(whenText(j))}</span>`}</td>
            <td class="date hide-sm">${j.followUp ? (due ? `<span class="duebadge">${esc(JTP.dueText(j.followUp))}</span>` : esc(JTP.fmtDate(j.followUp))) : '<span class="est">–</span>'}</td>
            <td class="go">${url ? `<a class="golink" href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="Open the job posting" aria-label="Open the job posting">↗</a>` : ''}</td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>` : `<div class="empty"><p>No jobs here${S.q || S.source !== 'ALL' || S.range !== 'ALL' || S.due ? ' with these filters' : ''}.</p></div>`}
      <div class="listfoot">
        <span>${rows.length === all.length ? `${rows.length} jobs` : `${rows.length} of ${all.length} jobs`}${rows.length > lim ? ` · showing ${lim}` : ''}</span>
        <span style="display:flex;gap:8px;align-items:center">
          ${rows.length > lim ? `<button class="btn small" data-more="list">Show more</button>` : ''}
          <label class="muted" for="sortSel">Sort</label>
          <select id="sortSel" class="sortsel">${Object.entries(SORTS).map(([k, [l]]) => `<option value="${k}"${k === S.sort ? ' selected' : ''}>${l}</option>`).join('')}</select>
        </span>
      </div>`;
  }

  // ---------- insights ----------
  const FEW = 5; // fewer applications than this from one site: show "1 of 2", not a percentage
  function renderInsights(list) {
    const applied = list.filter(JTP.wasApplied);
    const heard = applied.filter(JTP.heardBack).length;
    const iv = applied.filter(JTP.gotInterview).length;
    const ivNow = applied.filter((j) => ['Interviewing', 'Offer'].includes(JTP.stageOf(j))).length;
    const offers = applied.filter(JTP.gotOffer).length;
    const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
    const now = Date.now();
    // Rough dates ("Applied 3mo ago") count as a share of every day they could fall on.
    const share = (j, from, to) => {
      const r = JTP.appliedRange(j);
      if (!r) return 0;
      const [a, b] = r;
      if (a === b) return a >= from && a < to ? 1 : 0;
      return Math.max(0, Math.min(b, to) - Math.max(a, from)) / (b - a);
    };
    const last30 = Math.round(applied.reduce((n, j) => n + share(j, now - 30 * DAY, now + 1), 0));
    const rough = applied.filter((j) => JTP.appliedOn(j) != null && JTP.appliedPrecision(j) > 1).length;
    const undated = applied.filter((j) => JTP.appliedOn(j) == null).length;

    // applications per week, last 12 weeks (weeks start on Monday)
    const monday = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
    const thisWeek = monday(now);
    const weeks = Array.from({ length: 12 }, (_, i) => { const d = new Date(thisWeek); d.setDate(d.getDate() - (11 - i) * 7); return { start: d.getTime(), n: 0, exact: 0, est: 0 }; });
    weeks.forEach((w, i) => { w.end = weeks[i + 1] ? weeks[i + 1].start : w.start + 7 * DAY + 3600000; });
    applied.forEach((j) => {
      const r = JTP.appliedRange(j);
      if (!r) return;
      weeks.forEach((w) => {
        const s = share(j, w.start, w.end);
        if (!s) return;
        if (r[0] === r[1]) w.exact += s; else w.est += s;
      });
    });
    weeks.forEach((w) => { w.n = Math.round(w.exact + w.est); });
    const maxW = Math.max(1, ...weeks.map((w) => w.n));
    const wkLabel = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

    // by source
    const groups = new Map();
    applied.forEach((j) => {
      const k = JTP.sourceOf(j);
      const g = groups.get(k) || { n: 0, heard: 0, iv: 0, offer: 0 };
      g.n++;
      if (JTP.heardBack(j)) g.heard++;
      if (JTP.gotInterview(j)) g.iv++;
      if (JTP.gotOffer(j)) g.offer++;
      groups.set(k, g);
    });
    const bySource = [...groups.entries()].sort((a, b) => b[1].n - a[1].n);

    const funnel = [['Applied', applied.length], ['Heard back', heard], ['Interviewed', iv], ['Offer', offers]];

    const filterBits = [S.source !== 'ALL' ? S.source : '', { 7: 'Last 7 days', 30: 'Last 30 days', 90: 'Last 3 months', NODATE: 'No date' }[S.range] || ''].filter(Boolean);
    const pipeline = GROUPS.map((g) => [g, list.filter((j) => g.stages.includes(JTP.stageOf(j))).length]);
    $('view').innerHTML = `
      <div class="ins">
        ${filterBits.length ? `<div class="insnote">Showing insights for <b>${esc(filterBits.join(' · '))}</b> only. <button class="link" id="insClear">Show everything</button></div>` : ''}
        <section class="panel">
          <h3>Right now</h3>
          <p class="sub">Where your ${list.length} job${list.length === 1 ? '' : 's'} are today. Click to see them.</p>
          <div class="pipe">${pipeline.map(([g, n]) => `
            <button class="pipe-i" data-group="${g.id}"><span class="dot c-${JTP.tone(g.stages[0])}"></span><span class="pl">${esc(g.label)}</span><b>${n}</b></button>`).join('')}</div>
        </section>
        ${applied.length ? '' : `<div class="insnote">No applications yet. Move a job to <b>Applied</b> (drag it on the Board, or change its stage) and the numbers below fill in.</div>`}
        <div class="kpis">
          <div class="kpi"><div class="k">Jobs tracked</div><div class="v">${list.length}</div><div class="d">${list.filter((j) => JTP.ACTIVE_STAGES.includes(JTP.stageOf(j))).length} still active</div></div>
          <div class="kpi"><div class="k">Applications sent</div><div class="v">${applied.length}</div><div class="d">${last30} in the last 30 days</div></div>
          <div class="kpi"><div class="k">Response rate</div><div class="v">${pct(heard, applied.length)}%</div><div class="d">${heard} heard back (interview or rejection)</div></div>
          <div class="kpi"><div class="k">Interview rate</div><div class="v">${pct(iv, applied.length)}%</div><div class="d">${iv} interview${iv === 1 ? '' : 's'}${ivNow ? `, ${ivNow} still going` : ''}${iv - ivNow > 0 ? `, ${iv - ivNow} finished` : ''}</div></div>
          <div class="kpi"><div class="k">Offers</div><div class="v">${offers}</div><div class="d">${pct(offers, applied.length)}% of applications</div></div>
        </div>
        <div class="two">
          <section class="panel">
            <h3>Applications per week</h3>
            <p class="sub">Last 12 weeks, by date applied${rough ? `. ${rough} LinkedIn dates are rough ("3mo ago"), so those are spread over the weeks they could fall in.` : ''}${undated ? ` ${undated} with no date ${undated === 1 ? 'isn\'t' : 'aren\'t'} shown.` : ''}</p>
            <div class="weeks">${weeks.map((w) => `
              <div class="wk" data-tip="Week of ${esc(wkLabel(w.start))}: ${w.est >= 0.5 ? 'about ' : ''}${w.n} application${w.n === 1 ? '' : 's'}${w.est >= 0.5 ? ` (${Math.round(w.exact)} with a known date, about ${Math.round(w.est)} from rough LinkedIn dates)` : ''}">
                <span class="val">${w.n || ''}</span>
                <div class="b${w.n ? '' : ' zero'}" style="height:${(w.n / maxW) * 130}px"></div>
              </div>`).join('')}</div>
            <div class="wkaxis">${weeks.map((w, i) => `<span>${i % 2 === 1 || i === 11 ? esc(i === 11 ? 'This wk' : wkLabel(w.start)) : ''}</span>`).join('')}</div>
          </section>
          <section class="panel">
            <h3>From application to offer</h3>
            <p class="sub">Of the jobs you applied to, how many got this far</p>
            <div class="funnel">${funnel.map(([l, n]) => `
              <div class="fr" data-tip="${esc(l)}: ${n} (${pct(n, applied.length)}% of applications)">
                <span>${esc(l)}</span>
                <div class="track"><div class="fill" style="width:${applied.length ? Math.max(0.5, pct(n, applied.length)) : 0}%"></div></div>
                <span class="num"><b>${n}</b> · ${pct(n, applied.length)}%</span>
              </div>`).join('')}</div>
          </section>
        </div>
        <section class="panel">
          <h3>What's working, by site</h3>
          <p class="sub">Click a row to see those jobs</p>
          ${bySource.length ? `<table class="perf">
            <thead><tr><th>Where you applied</th><th>Applied</th><th>Heard back</th><th>Interviews</th><th>Offers</th><th>Interview rate</th></tr></thead>
            <tbody>${bySource.map(([k, g]) => `
              <tr data-source="${esc(k)}">
                <td>${esc(k)}</td><td>${g.n}</td><td>${g.heard}</td><td>${g.iv}</td><td>${g.offer}</td>
                <td>${g.n < FEW
                  ? `<span class="rate few" data-tip="Only ${g.n} application${g.n === 1 ? '' : 's'} here, so this rate can swing a lot"><span class="track"><span class="fill" style="width:${pct(g.iv, g.n)}%"></span></span>${g.iv} of ${g.n}</span>`
                  : `<span class="rate"><span class="track"><span class="fill" style="width:${pct(g.iv, g.n)}%"></span></span>${pct(g.iv, g.n)}%</span>`}</td>
              </tr>`).join('')}</tbody>
          </table>${bySource.some(([, g]) => g.n < FEW) ? `<p class="tnote">Faded: fewer than ${FEW} applications, too few for a reliable rate, so the count is shown instead.</p>` : ''}` : '<p class="muted">Nothing applied for yet with these filters.</p>'}
        </section>
      </div>`;
  }

  // tooltips for charts
  document.addEventListener('mousemove', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    const tip = $('tip');
    if (!t) { tip.hidden = true; return; }
    tip.textContent = t.dataset.tip;
    tip.hidden = false;
    const x = Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8);
    tip.style.left = x + 'px';
    tip.style.top = e.clientY - tip.offsetHeight - 10 + 'px';
  });

  // ---------- menus, toasts, dialogs ----------
  function closeMenus() { $('pop').hidden = true; $('moreMenu').hidden = true; $('more').setAttribute('aria-expanded', 'false'); }

  function stageMenu(x, y, j, stages = STAGES) {
    const cur = JTP.stageOf(j);
    const pop = $('pop');
    const auto = JTP.linkedInStage(j);
    pop.innerHTML = `<div class="head">Move to</div>` + stages.map((s) => `
      <button role="menuitemradio" aria-checked="${s === cur}" data-s="${esc(s)}"><span class="dot c-${JTP.tone(s)}"></span>${esc(s)}${s === cur ? ' ✓' : ''}</button>`).join('') +
      (j.mine && auto && stages === STAGES ? `<hr><button data-s="" title="Use the stage LinkedIn shows">Follow LinkedIn (${esc(auto)})</button>` : '');
    pop.hidden = false;
    const w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px';
    pop.style.top = (y + h + 8 > innerHeight ? Math.max(8, y - h) : y) + 'px';
    pop.onclick = (e) => {
      const b = e.target.closest('button[data-s]');
      if (!b) return;
      closeMenus();
      moveStage(j.id, b.dataset.s);
    };
    const first = pop.querySelector('button[aria-checked="true"]') || pop.querySelector('button');
    if (first) first.focus();
  }

  let toastT;
  function toast(text, undo) {
    const t = $('toast');
    t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button id="undo">Undo</button>' : ''}`;
    t.hidden = false;
    if (undo) $('undo').onclick = () => { t.hidden = true; undo(); };
    clearTimeout(toastT);
    toastT = setTimeout(() => { t.hidden = true; }, undo ? 8000 : 3000);
  }

  // Our own confirm box: returns the value of the button clicked (or '' if dismissed).
  function ask(title, bodyHtml, buttons) {
    return new Promise((res) => {
      const d = $('dlg');
      $('dlgTitle').textContent = title;
      $('dlgBody').innerHTML = bodyHtml;
      $('dlgBtns').innerHTML = buttons.map((b, i) => `<button class="btn ${b.cls || ''}" value="${i}">${esc(b.label)}</button>`).join('');
      d.returnValue = '';
      d.onclose = () => { const b = buttons[Number(d.returnValue)]; res(b ? b.value : ''); };
      d.showModal();
      const p = d.querySelector('.btn.primary, .btn.danger');
      if (p) p.focus();
    });
  }

  // ---------- drawer ----------
  let drawerId = null, drawerNew = false, drawerTab = 'details', saveT = null, pending = null, dupOk = false;

  function fieldsHtml(r) {
    const all = Object.values(jobs);
    const sources = JTP.uniq([...JTP.SOURCES, ...all.map((j) => j.source)]);
    const covers = JTP.uniq(['Generic', 'Tailored', ...all.map((j) => j.coverLetter)]);
    return `
      <div class="fgrid">
        <div class="f full"><span class="fl">Stage</span><div class="stagepick" id="d-stage">${STAGES.map((s) =>
          `<button type="button" data-s="${esc(s)}" class="c-${JTP.tone(s)}" aria-pressed="${s === (r.mine || JTP.stageOf(r))}"><span class="dot"></span><span style="color:var(--ink2)">${esc(s)}</span></button>`).join('')}</div>
          <label class="ivchk"><input type="checkbox" id="d-interviewed"> I had an interview for this job <span class="hint">(counts in Insights, even if it ends in a rejection)</span></label></div>
        <div class="f"><label for="d-location">Location</label><input id="d-location" autocomplete="off"></div>
        <div class="f"><label for="d-salary">Salary / rate</label><input id="d-salary" autocomplete="off"></div>
        <div class="f full"><span class="fl">Work mode</span><div class="seg" id="d-mode">${JTP.WORK_MODES.map((m) => `<button type="button" data-v="${m}" aria-pressed="${r.workMode === m}">${m}</button>`).join('')}</div></div>
        <div class="f"><label for="d-applied">Date applied</label><input id="d-applied" type="date"></div>
        <div class="f"><label for="d-followUp">Follow up on</label><input id="d-followUp" type="date"></div>
        <div class="f"><label for="d-jobType">Job type</label><input id="d-jobType" list="d-types" autocomplete="off" placeholder="Full-time, contract…"><datalist id="d-types">${JTP.JOB_TYPES.map((t) => `<option value="${t}">`).join('')}</datalist></div>
        <div class="f"><label for="d-source">Where you found it</label><input id="d-source" list="d-sources" autocomplete="off"><datalist id="d-sources">${sources.map((s) => `<option value="${esc(s)}">`).join('')}</datalist></div>
        <div class="f full"><label for="d-url">Link to the posting</label><input id="d-url" type="url" autocomplete="off" placeholder="https://…"></div>
        <div class="f"><label for="d-contact">Contact / recruiter</label><input id="d-contact" autocomplete="off" placeholder="Name, email or phone"></div>
        <div class="f"><label for="d-coverLetter">Cover letter</label><input id="d-coverLetter" list="d-covers" autocomplete="off" placeholder="None"><datalist id="d-covers">${covers.map((s) => `<option value="${esc(s)}">`).join('')}</datalist></div>
        <div class="f full"><label for="d-note">Notes</label><textarea id="d-note" rows="5" placeholder="Interview prep, who you spoke to, what's next…"></textarea></div>
      </div>`;
  }

  function activityHtml(j) {
    const hist = (j.history || []).slice().reverse();
    const links = (j.links || []).map(JTP.safeUrl).filter(Boolean);
    return `
      ${hist.length ? `<ul class="timeline">${hist.map((h) => `<li><span class="dot c-${JTP.tone(h.s)}"></span><span>${esc(h.s)}</span><span class="when" title="${esc(new Date(h.t).toLocaleString())}">${esc(JTP.fmtDate(h.t))}</span></li>`).join('')}</ul>` : '<p class="muted">No stage changes yet.</p>'}
      <div class="facts">
        ${j.statusText ? `<div><span class="fl">LinkedIn says</span>${esc(j.statusText)}</div>` : ''}
        ${links.length ? `<div><span class="fl">Also posted at</span>${links.map((l) => `<div><a href="${esc(l)}" target="_blank" rel="noopener noreferrer">${esc(l)}</a></div>`).join('')}</div>` : ''}
        <div><span class="fl">Added</span>${esc(new Date(j.firstSeen || Date.now()).toLocaleString())}</div>
        ${j.updatedAt ? `<div><span class="fl">Last edited</span>${esc(new Date(j.updatedAt).toLocaleString())}</div>` : ''}
      </div>`;
  }

  function openDrawer(id, preset = {}) {
    closeMenus();
    flushSave();
    const j = id && jobs[id];
    drawerId = j ? id : null;
    drawerNew = !j;
    drawerTab = preset.tab || 'details';
    dupOk = false;
    const r = j ? { ...j } : { mine: 'Applied', appliedAt: JTP.dateToMs(JTP.todayStr()), ...preset };
    const url = JTP.safeUrl(r.url);
    const d = $('drawer');
    d.innerHTML = `
      <div class="dh">
        ${j ? stagePill(JTP.stageOf(j), true, 'id="d-stagebtn" title="Change stage"') : '<b>New job</b>'}
        <span class="saved-ind" id="d-saved"></span>
        <span class="sp"></span>
        ${url ? `<a class="btn small" id="d-open" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open posting ↗</a>` : ''}
        <button class="btn icon small" id="d-close" aria-label="Close" title="Close (Esc)">✕</button>
      </div>
      <div class="dtitle">
        <input id="d-title" placeholder="Job title" autocomplete="off" aria-label="Job title">
        <input id="d-company" placeholder="Company" autocomplete="off" aria-label="Company">
      </div>
      <div class="dtabs" role="tablist">
        <button role="tab" data-tab="details">Details</button>
        <button role="tab" data-tab="description">Description</button>
        ${j ? '<button role="tab" data-tab="activity">Activity</button>' : ''}
      </div>
      <div class="db" id="d-body">
        <div id="d-dup"></div>
        <div data-pane="details">${fieldsHtml(r)}</div>
        <div data-pane="description" hidden>
          <div class="dmeta"><span id="d-desclen"></span><button class="link" id="d-copy" type="button">Copy</button></div>
          <textarea id="d-description" class="desc-ta" placeholder="Paste the job description here. Postings get taken down, so it's worth keeping a copy."></textarea>
        </div>
        ${j ? `<div data-pane="activity" hidden>${activityHtml(j)}</div>` : ''}
      </div>
      <div class="df">
        ${j ? `<button class="btn danger small" id="d-del" type="button">Delete</button><span class="sp"></span><span class="muted" style="font-size:12.5px">Changes save automatically</span>`
          : `<span class="sp"></span><button class="btn" id="d-cancel" type="button">Cancel</button><button class="btn primary" id="d-create" type="button">Save job</button>`}
      </div>`;

    const v = (k, val) => { const el = $('d-' + k); if (el) el.value = val || ''; };
    ['title', 'company', 'location', 'salary', 'followUp', 'jobType', 'url', 'contact', 'coverLetter', 'note', 'description'].forEach((k) => v(k, r[k]));
    v('source', r.source || (r.url ? JTP.sourceFromUrl(r.url) : ''));
    v('applied', r.appliedAt != null ? JTP.todayStr(r.appliedAt) : '');
    setInterviewBox(r);
    descLen();
    showTab(drawerTab);

    d.classList.add('open');
    d.setAttribute('aria-hidden', 'false');
    $('scrim').hidden = false;
    if (drawerNew) $('d-title').focus();
    else $('d-close').focus({ preventScroll: true });
  }

  function showTab(t) {
    drawerTab = t;
    qsa('.dtabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    qsa('[data-pane]', $('drawer')).forEach((p) => { p.hidden = p.dataset.pane !== t; });
  }
  function descLen() {
    const n = ($('d-description').value || '').trim().length;
    $('d-desclen').textContent = n ? `${n.toLocaleString()} characters` : 'No description saved';
  }

  function readDrawer() {
    const g = (k) => ($('d-' + k) ? $('d-' + k).value : '');
    const mode = $('drawer').querySelector('#d-mode button[aria-pressed="true"]');
    const stage = $('drawer').querySelector('#d-stage button[aria-pressed="true"]');
    return {
      title: g('title'), company: g('company'), location: g('location'), salary: g('salary'), workMode: mode ? mode.dataset.v : '',
      appliedAt: JTP.dateToMs(g('applied')), followUp: g('followUp'), jobType: g('jobType'), source: g('source'), url: g('url'),
      contact: g('contact'), coverLetter: g('coverLetter'), note: g('note'), description: g('description'), mine: stage ? stage.dataset.s : '',
      ...($('d-interviewed') && $('d-interviewed').dataset.touched ? { interviewed: $('d-interviewed').checked } : {}),
    };
  }

  // existing job: save a moment after you stop typing
  function queueSave() {
    if (drawerNew || !drawerId) return;
    $('d-saved').textContent = 'Saving…';
    pending = drawerId;
    clearTimeout(saveT);
    saveT = setTimeout(flushSave, 450);
  }
  function flushSave() {
    clearTimeout(saveT);
    if (!pending) return Promise.resolve();
    const id = pending;
    pending = null;
    const d = readDrawer();
    delete d.mine; // stage changes go through setStage
    if (!d.title.trim()) delete d.title;
    return JTP.mutate((js) => { if (js[id]) JTP.applyEdits(js[id], d); }).then(() => {
      if ($('d-saved') && drawerId === id) $('d-saved').textContent = 'Saved ✓';
    });
  }

  // Ticked when the job was ever at Interviewing or Offer; you can tick it for one the tracker never saw there.
  function setInterviewBox(j) {
    const box = $('d-interviewed');
    if (!box) return;
    const now = ['Interviewing', 'Offer'].includes(JTP.stageOf(j));
    box.checked = now || JTP.gotInterview(j);
    box.disabled = now;
    box.parentElement.title = now ? 'This job is at the interview stage now' : '';
  }

  function refreshDrawerStage() {
    const j = jobs[drawerId];
    if (!j) return;
    const stage = JTP.stageOf(j);
    const btn = $('d-stagebtn');
    if (btn) { btn.className = `pill t-${JTP.tone(stage)}`; btn.textContent = stage; }
    qsa('#d-stage button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.s === stage)));
    if (j.appliedAt != null && !$('d-applied').value) $('d-applied').value = JTP.todayStr(j.appliedAt);
    setInterviewBox(j);
    const act = $('drawer').querySelector('[data-pane="activity"]');
    if (act) act.innerHTML = activityHtml(j);
  }

  async function closeDrawer() {
    await flushSave();
    const d = $('drawer');
    d.classList.remove('open');
    d.setAttribute('aria-hidden', 'true');
    $('scrim').hidden = true;
    drawerId = null;
    drawerNew = false;
  }

  async function createFromDrawer() {
    const d = readDrawer();
    if (!d.title.trim()) { $('d-title').classList.add('bad'); $('d-title').focus(); showTab('details'); return; }
    if (!dupOk) {
      const same = JTP.findSame(jobs, d.url, JTP.linkedInId(d.url));
      const similar = same ? [same] : JTP.findSimilar(jobs, d.title, d.company);
      if (similar.length) {
        const o = similar[0];
        $('d-dup').innerHTML = `<div class="dnote">You may already have this one: <b>${esc(o.title)}</b>${o.company ? ' at ' + esc(o.company) : ''} (${esc(JTP.stageOf(o))}). <button class="link" id="d-seeDup" type="button">Open it</button> or click <b>Save anyway</b>.</div>`;
        $('d-seeDup').onclick = () => openDrawer(o.id);
        $('d-create').textContent = 'Save anyway';
        dupOk = true;
        return;
      }
    }
    const j = await JTP.saveJob(d);
    await reload();
    render();
    await closeDrawer();
    toast(`Added "${j.title}"`);
  }

  async function deleteJob(id) {
    const j = jobs[id];
    if (!j) return;
    if (drawerId === id) { pending = null; await closeDrawer(); }
    const gone = await JTP.deleteJob(id);
    await reload();
    render();
    toast(`Deleted "${j.title}"`, async () => { await JTP.putJob(gone); await reload(); render(); });
  }

  // drawer events (delegated, since its content is rebuilt each time)
  const drawer = $('drawer');
  drawer.addEventListener('input', (e) => {
    if (e.target.id === 'd-description') descLen();
    if (e.target.id === 'd-title') e.target.classList.remove('bad');
    queueSave();
  });
  drawer.addEventListener('change', (e) => { if (e.target.matches('input[type="date"]')) queueSave(); });
  drawer.addEventListener('click', async (e) => {
    const t = e.target;
    const tab = t.closest('.dtabs button');
    if (tab) { showTab(tab.dataset.tab); return; }
    const mode = t.closest('#d-mode button');
    if (mode) {
      const on = mode.getAttribute('aria-pressed') === 'true';
      qsa('#d-mode button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      mode.setAttribute('aria-pressed', String(!on));
      queueSave();
      return;
    }
    if (t.id === 'd-interviewed') { t.dataset.touched = '1'; queueSave(); return; }
    const st = t.closest('#d-stage button');
    if (st) {
      if (drawerNew) {
        qsa('#d-stage button').forEach((b) => b.setAttribute('aria-pressed', String(b === st)));
        if (JTP.APPLIED_STAGES.includes(st.dataset.s)) { if (!$('d-applied').value) $('d-applied').value = JTP.todayStr(); }
        else $('d-applied').value = ''; // not applied yet, so no application date
      } else {
        await flushSave();
        moveStage(drawerId, st.dataset.s);
      }
      return;
    }
    if (t.closest('#d-stagebtn')) {
      const r = t.closest('#d-stagebtn').getBoundingClientRect();
      stageMenu(r.left, r.bottom + 6, jobs[drawerId]);
      e.stopPropagation();
      return;
    }
    if (t.closest('#d-close') || t.closest('#d-cancel')) { closeDrawer(); return; }
    if (t.closest('#d-create')) { createFromDrawer(); return; }
    if (t.closest('#d-del')) { deleteJob(drawerId); return; }
    if (t.closest('#d-copy')) {
      try { await navigator.clipboard.writeText($('d-description').value); toast('Description copied'); } catch { /* ignore */ }
    }
  });
  $('scrim').onclick = closeDrawer;

  // ---------- files ----------
  function exportCSV() {
    const cols = [
      ['title', 'Title'], ['company', 'Company'], ['location', 'Location'], ['workMode', 'Work mode'], ['jobType', 'Job type'], ['source', 'Where'],
      ['stage', 'Stage'], ['statusText', 'LinkedIn status'], ['date', 'Date'], ['dateExact', 'Date is exact'], ['salary', 'Salary'],
      ['contact', 'Contact'], ['followUp', 'Follow up'], ['coverLetter', 'Cover letter'], ['note', 'Note'], ['url', 'Link'],
    ];
    const val = (j, c) => {
      if (c === 'stage') return JTP.stageOf(j);
      if (c === 'source') return JTP.sourceOf(j);
      if (c === 'date') { const w = JTP.whenOf(j); return w != null ? JTP.todayStr(w) : ''; }
      if (c === 'dateExact') return JTP.whenIsExact(j) ? 'yes' : 'no';
      return j[c];
    };
    let list = sortList(filtered());
    if (S.view === 'list' && S.group !== 'all') list = list.filter((j) => (GROUPS.find((g) => g.id === S.group) || { stages: [] }).stages.includes(JTP.stageOf(j)));
    const csv = [cols.map((c) => c[1]), ...list.map((j) => cols.map(([c]) => val(j, c)))].map((r) => r.map(JTP.csvCell).join(',')).join('\n');
    JTP.download(`job-tracker-${JTP.todayStr()}.csv`, '﻿' + csv, 'text/csv');
    toast(`Exported ${list.length} job${list.length === 1 ? '' : 's'}`);
  }

  function backup() {
    let version = '';
    try { version = chrome.runtime.getManifest().version; } catch { /* ignore */ }
    const data = { app: 'job-tracker-plus', version, exportedAt: new Date().toISOString(), jobs };
    JTP.download(`job-tracker-backup-${JTP.todayStr()}.json`, JSON.stringify(data, null, 1), 'application/json');
    JTP.setPrefs({ lastBackup: Date.now() });
    toast('Backup downloaded');
  }

  async function restore(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch { await ask("That isn't a backup file", '<p>It isn\'t valid JSON. Pick a file made with "Back up everything".</p>', [{ label: 'OK', value: 'ok', cls: 'primary' }]); return; }
    const src = data && typeof data.jobs === 'object' && data.jobs ? data.jobs : null;
    if (!src) { await ask("That isn't a backup file", '<p>There are no jobs in it.</p>', [{ label: 'OK', value: 'ok', cls: 'primary' }]); return; }
    const incoming = Object.entries(src).filter(([k, j]) => /^[\w-]{1,64}$/.test(k) && k !== '__proto__' && j && typeof j === 'object' && !Array.isArray(j) && typeof j.title === 'string');
    const clash = incoming.filter(([k]) => jobs[k]).length;
    const ok = await ask(`Restore ${incoming.length} jobs?`,
      `<p>Jobs in the backup are added back.${clash ? ` ${clash} of them are already here and will be replaced by the backup's version.` : ''}</p><p>Jobs that aren't in the backup are kept.</p>`,
      [{ label: 'Cancel', value: '' }, { label: 'Restore', value: 'yes', cls: 'primary' }]);
    if (ok !== 'yes') return;
    await JTP.mutate((js) => { incoming.forEach(([k, j]) => { js[k] = { ...j, id: k }; }); });
    await reload();
    render();
    toast(`Restored ${incoming.length} jobs`);
  }

  async function clearAll() {
    const n = Object.keys(jobs).length;
    const ok = await ask('Delete all data?', `<p>This deletes all <b>${n}</b> jobs, with their stages, notes and descriptions, from this browser. It can't be undone.</p><p>Tip: back up first if you might want them back.</p>`,
      [{ label: 'Back up first', value: 'backup' }, { label: 'Cancel', value: '' }, { label: 'Delete everything', value: 'yes', cls: 'danger' }]);
    if (ok === 'backup') { backup(); return; }
    if (ok !== 'yes') return;
    await JTP.mutate((js) => { Object.keys(js).forEach((k) => delete js[k]); });
    await reload();
    render();
    toast('All data deleted');
  }

  function help() {
    ask('Adding jobs', `
      <ol>
        <li>Open a job posting on any site and click the <b>Job Tracker+</b> button in Chrome's toolbar (or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>J</kbd>). A panel opens on the page with the details filled in.</li>
        <li>Fields marked <b>check this</b> were worked out from the page layout. If one's wrong, click <b>🎯</b> next to it and click the right text on the page. Use <kbd>↑</kbd> to grab a bigger area (handy for the description).</li>
        <li>Or select text on the page first, then click 🎯 to use exactly that text.</li>
        <li>On LinkedIn, open <b>My Jobs</b>, click the Job Tracker+ button at the bottom right and use <b>Read all pages</b> to import everything.</li>
      </ol>
      <p class="muted">Pin the extension so the button is always visible: click the puzzle icon in Chrome's toolbar, then the pin.</p>`,
    [{ label: 'Got it', value: 'ok', cls: 'primary' }]);
  }

  // ---------- events ----------
  $('add').onclick = () => openDrawer(null);
  $('more').onclick = (e) => {
    e.stopPropagation();
    const open = $('moreMenu').hidden;
    closeMenus();
    $('moreMenu').hidden = !open;
    $('more').setAttribute('aria-expanded', String(open));
  };
  $('moreMenu').onclick = (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    closeMenus();
    ({ csv: exportCSV, backup, restore: () => $('restoreFile').click(), clear: clearAll, help })[b.dataset.act]();
  };
  $('restoreFile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f); };
  document.addEventListener('click', (e) => { if (!e.target.closest('.menu') && !e.target.closest('#more')) closeMenus(); });

  qsa('.tabs button').forEach((b) => { b.onclick = () => { S.view = b.dataset.view; JTP.setPrefs({ view: S.view }); render(); }; });
  $('fSource').onchange = () => { S.source = $('fSource').value; render(); };
  $('fRange').onchange = () => { S.range = $('fRange').value; render(); };
  $('fDue').onclick = () => { S.due = !S.due; render(); };
  $('fClear').onclick = () => { Object.assign(S, { source: 'ALL', range: 'ALL', due: false, q: '' }); $('q').value = ''; render(); };
  let qT;
  $('q').addEventListener('input', () => {
    clearTimeout(qT);
    qT = setTimeout(() => {
      S.q = $('q').value;
      S.limit = {};
      if (S.q && S.view === 'insights') S.view = 'list'; // search finds jobs; insights stay about everything
      render();
    }, 120);
  });

  const view = $('view');
  view.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('a')) return;
    const pill = t.closest('[data-stage-of]');
    if (pill) {
      e.stopPropagation();
      const r = pill.getBoundingClientRect();
      stageMenu(r.left, r.bottom + 6, jobs[pill.dataset.stageOf]);
      return;
    }
    const more = t.closest('[data-more]');
    if (more) { const k = more.dataset.more; S.limit[k] = (S.limit[k] || (k === 'list' ? LIST_LIMIT : BOARD_LIMIT)) + 200; render(); return; }
    const addto = t.closest('[data-addto]');
    if (addto) {
      const stage = addto.dataset.addto;
      openDrawer(null, { mine: stage, appliedAt: JTP.APPLIED_STAGES.includes(stage) ? JTP.dateToMs(JTP.todayStr()) : null });
      return;
    }
    const grp = t.closest('.stagetabs button');
    if (grp) { S.group = grp.dataset.group; S.limit = {}; render(); return; }
    const pipe = t.closest('.pipe-i');
    if (pipe) { S.group = pipe.dataset.group; S.view = 'list'; S.limit = {}; render(); return; }
    if (t.closest('#insClear')) { Object.assign(S, { source: 'ALL', range: 'ALL', due: false }); render(); return; }
    const src = t.closest('tr[data-source]');
    if (src) { S.source = src.dataset.source; S.view = 'list'; S.group = 'all'; render(); return; }
    const item = t.closest('.card, tr[data-id]');
    if (item) openDrawer(item.dataset.id);
  });
  view.addEventListener('change', (e) => {
    if (e.target.id === 'sortSel') { S.sort = e.target.value; JTP.setPrefs({ sort: S.sort }); render(); }
  });
  view.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const item = e.target.closest('.card, tr[data-id]');
    if (item && e.target === item) { e.preventDefault(); openDrawer(item.dataset.id); }
  });

  const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('pop').hidden || !$('moreMenu').hidden) { closeMenus(); return; }
      if ($('dlg').open) return;
      if (drawer.classList.contains('open')) { closeDrawer(); return; }
    }
    if (typing() || e.ctrlKey || e.metaKey || e.altKey || drawer.classList.contains('open')) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && drawerNew) createFromDrawer();
      return;
    }
    if (e.key === '/') { e.preventDefault(); $('q').focus(); }
    else if (e.key === 'n') { e.preventDefault(); openDrawer(null); }
    else if (e.key === 'b') { S.view = 'board'; render(); }
    else if (e.key === 'l') { S.view = 'list'; render(); }
    else if (e.key === 'i') { S.view = 'insights'; render(); }
  });

  // Changes from the page panel or a LinkedIn tab show up here straight away.
  JTP.onChange(async () => { await reload(); renderKeepScroll(); });
  document.addEventListener('visibilitychange', async () => { if (!document.hidden) { await reload(); renderKeepScroll(); } });
  function renderKeepScroll() { const y = scrollY; render(); scrollTo(0, y); }

  function fromHash() {
    const h = location.hash;
    if (!h) return;
    history.replaceState(null, '', location.pathname);
    let m = h.match(/^#job=(.+)$/);
    if (m) { const id = decodeURIComponent(m[1]); if (jobs[id]) openDrawer(id); return; }
    m = h.match(/^#add(?:=(.+))?$/);
    if (m) {
      const url = m[1] ? decodeURIComponent(m[1]) : '';
      openDrawer(null, JTP.safeUrl(url) ? { url, source: JTP.sourceFromUrl(url) } : {});
    }
  }
  window.addEventListener('hashchange', fromHash);

  (async () => {
    try { $('local').textContent = `v${chrome.runtime.getManifest().version} · saved in this browser only`; } catch { /* ignore */ }
    const prefs = await JTP.getPrefs();
    if (['board', 'list', 'insights'].includes(prefs.view)) S.view = prefs.view;
    if (prefs.sort && SORTS[prefs.sort]) S.sort = prefs.sort;
    await reload();
    render();
    fromHash();
  })();
})();
