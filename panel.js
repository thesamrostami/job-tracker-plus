// Job Tracker+ "Add job" panel, shown on the page you're on when you click the toolbar button.
// Lives in a closed-off shadow DOM so the site's styles can't touch it (and it can't touch the site).
// Because it sits on the page, you can point at any part of the job to fill a field (🎯).
(() => {
  'use strict';
  if (globalThis.JTPPanel) return;
  const J = globalThis.JTP;
  const HOST_ID = 'jtp-panel-host';
  const FIELDS = { title: 'job title', company: 'company', location: 'location', salary: 'salary', description: 'job description' };
  const SHOWN_STAGES = ['Saved', 'Applied', 'Interviewing', 'Offer'];

  let host, root;
  let jobs = {};
  let data = null; // what the reader found
  let editingId = null, extraLink = '', savedId = null;
  let pageUrl = location.href;
  let minimized = false;

  // ---------- styles ----------
  const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; }
  .wrap {
    --bg: #fff; --bg2: #f6f7f9; --line: #e4e7ec; --field: #d0d5dd; --ink: #101828; --muted: #667085;
    --brand: #2b3a8c; --brand-h: #222e72; --brand-soft: #eef0fb; --brand-ink: #2b3a8c;
    --warn: #b54708; --warn-bg: #fffaeb; --warn-line: #fedf89; --ok: #067647; --ok-bg: #ecfdf3;
    --ring: 0 0 0 3px rgba(68, 90, 214, .25);
    font: 13px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: var(--ink);
    -webkit-font-smoothing: antialiased;
  }
  @media (prefers-color-scheme: dark) {
    .wrap { --bg: #17191e; --bg2: #1f2228; --line: #2e323b; --field: #3a3f4a; --ink: #eceef2; --muted: #9aa2b1;
      --brand: #5b6cf0; --brand-h: #6f7ef3; --brand-soft: #262b45; --brand-ink: #aab4ff;
      --warn: #fdb022; --warn-bg: #2b2112; --warn-line: #5c4512; --ok: #47cd89; --ok-bg: #12291e; }
  }
  .panel {
    position: fixed; top: 16px; right: 16px; width: 380px; max-height: calc(100vh - 32px);
    display: flex; flex-direction: column; background: var(--bg); border: 1px solid var(--line);
    border-radius: 14px; box-shadow: 0 24px 64px rgba(16, 24, 40, .22), 0 4px 12px rgba(16, 24, 40, .08);
    overflow: hidden; transition: opacity .15s;
  }
  .panel.picking { opacity: .18; pointer-events: none; }
  header { display: flex; align-items: center; gap: 10px; padding: 12px 12px 12px 14px; border-bottom: 1px solid var(--line); }
  header .t { flex: 1; min-width: 0; }
  header b { display: block; font-size: 14px; }
  .status { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); }
  .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--ok); flex: none; }
  .dot.warn { background: var(--warn); }
  .iconbtn { width: 30px; height: 30px; display: grid; place-items: center; border: 0; background: transparent; color: var(--muted); border-radius: 8px; cursor: pointer; font-size: 15px; }
  .iconbtn:hover { background: var(--bg2); color: var(--ink); }
  .body { padding: 12px 14px 14px; overflow: auto; display: grid; gap: 12px; }
  .note { padding: 10px 12px; border-radius: 10px; background: var(--brand-soft); color: var(--ink); font-size: 12.5px; }
  .note.warn { background: var(--warn-bg); border: 1px solid var(--warn-line); }
  .note .btns { display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .f { display: grid; gap: 4px; min-width: 0; }
  .f.full { grid-column: 1 / -1; }
  .lbl { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: var(--muted); }
  .guess { font-size: 11px; font-weight: 500; color: var(--warn); }
  .in { display: flex; gap: 4px; }
  input, textarea, select {
    width: 100%; font: inherit; color: var(--ink); background: var(--bg); border: 1px solid var(--field);
    border-radius: 8px; padding: 7px 9px; outline: none; min-width: 0;
  }
  input:focus, textarea:focus, select:focus { border-color: var(--brand); box-shadow: var(--ring); }
  input.bad { border-color: #d92d20; }
  input.isguess, textarea.isguess { border-color: var(--warn-line); background: var(--warn-bg); }
  input[type="date"] { padding: 6px 8px; }
  textarea { resize: vertical; min-height: 54px; }
  .pick { flex: none; width: 32px; border: 1px solid var(--field); background: var(--bg); border-radius: 8px; cursor: pointer; color: var(--muted); font-size: 14px; display: grid; place-items: center; }
  .pick:hover { border-color: var(--brand); color: var(--brand-ink); background: var(--brand-soft); }
  .seg { display: flex; flex-wrap: wrap; gap: 4px; }
  .seg button { font: inherit; font-size: 12px; padding: 5px 10px; border-radius: 999px; border: 1px solid var(--field); background: var(--bg); color: var(--ink); cursor: pointer; }
  .seg button:hover { border-color: var(--brand); }
  .seg button[aria-pressed="true"] { background: var(--brand); border-color: var(--brand); color: #fff; }
  .desc { border: 1px solid var(--line); border-radius: 10px; background: var(--bg2); }
  .desc .row { display: flex; align-items: center; gap: 8px; padding: 8px 10px; }
  .desc .row .t { flex: 1; min-width: 0; font-size: 12px; color: var(--muted); }
  .desc .row .t b { color: var(--ink); font-weight: 600; }
  .desc .prev { padding: 0 10px 10px; font-size: 12px; color: var(--muted); white-space: pre-line; max-height: 4.4em; overflow: hidden; }
  .desc textarea { border: 0; border-top: 1px solid var(--line); border-radius: 0 0 10px 10px; min-height: 180px; font-size: 12px; background: var(--bg); }
  .desc textarea:focus { box-shadow: none; }
  details.more summary { cursor: pointer; font-size: 12px; font-weight: 600; color: var(--muted); list-style: none; display: flex; align-items: center; gap: 6px; }
  details.more summary::-webkit-details-marker { display: none; }
  details.more summary::before { content: "▸"; transition: transform .15s; }
  details.more[open] summary::before { transform: rotate(90deg); }
  details.more .grid { margin-top: 10px; }
  button.btn { font: inherit; font-size: 13px; font-weight: 600; padding: 8px 14px; border-radius: 8px; border: 1px solid var(--field); background: var(--bg); color: var(--ink); cursor: pointer; }
  button.btn:hover { background: var(--bg2); }
  button.btn.primary { background: var(--brand); border-color: var(--brand); color: #fff; }
  button.btn.primary:hover { background: var(--brand-h); }
  button.btn.small { padding: 5px 10px; font-size: 12px; }
  button.btn:disabled { opacity: .6; cursor: default; }
  button.link { font: inherit; font-size: 12px; border: 0; background: none; color: var(--brand-ink); cursor: pointer; padding: 0; font-weight: 600; }
  button:focus-visible { outline: none; box-shadow: var(--ring); }
  footer { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-top: 1px solid var(--line); background: var(--bg2); }
  footer .sp { flex: 1; }
  footer .kbd { font-size: 11px; color: var(--muted); }
  .done { padding: 28px 18px 22px; text-align: center; display: grid; gap: 6px; justify-items: center; }
  .done .ok { width: 44px; height: 44px; border-radius: 50%; background: var(--ok-bg); color: var(--ok); display: grid; place-items: center; font-size: 22px; margin-bottom: 4px; }
  .done .h { font-size: 15px; font-weight: 700; }
  .done .s { color: var(--muted); }
  .done .btns { display: flex; gap: 8px; margin-top: 12px; }
  .mini { position: fixed; right: 16px; bottom: 16px; display: flex; align-items: center; gap: 8px; padding: 9px 14px 9px 10px; border-radius: 999px; border: 0;
    background: var(--brand); color: #fff; font: 600 13px system-ui, sans-serif; cursor: pointer; box-shadow: 0 10px 30px rgba(16, 24, 40, .3); }
  .hl { position: fixed; pointer-events: none; border: 2px solid #445ad6; background: rgba(68, 90, 214, .10); border-radius: 4px; transition: all .06s; z-index: 2; }
  .hl span { position: absolute; left: -2px; bottom: 100%; margin-bottom: 4px; max-width: 360px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    background: #445ad6; color: #fff; font: 600 11px system-ui, sans-serif; padding: 3px 7px; border-radius: 4px; }
  .hl.below span { bottom: auto; top: 100%; margin: 4px 0 0; }
  .bar { position: fixed; left: 50%; top: 16px; transform: translateX(-50%); display: flex; align-items: center; gap: 12px; padding: 10px 12px 10px 16px;
    background: #101828; color: #fff; border-radius: 12px; box-shadow: 0 12px 32px rgba(0, 0, 0, .35); font: 13px system-ui, sans-serif; z-index: 3; white-space: nowrap; }
  .bar kbd { font: 600 11px ui-monospace, Consolas, monospace; background: rgba(255, 255, 255, .14); border-radius: 4px; padding: 1px 5px; }
  .bar button { font: 600 12px system-ui, sans-serif; border: 0; border-radius: 7px; padding: 6px 10px; background: rgba(255, 255, 255, .14); color: #fff; cursor: pointer; }
  .start { padding: 22px 16px 10px; text-align: center; display: grid; gap: 8px; justify-items: center; }
  .start .ic { width: 48px; height: 48px; border-radius: 50%; background: var(--brand-soft); display: grid; place-items: center; font-size: 22px; }
  .start .h { font-size: 15px; font-weight: 700; }
  .start .s { color: var(--muted); max-width: 300px; }
  .start .btns { display: flex; gap: 8px; margin-top: 8px; }
  .start .tip { margin-top: 10px; font-size: 12px; color: var(--muted); max-width: 310px; }
  [hidden] { display: none !important; }
  `;

  const LOGO = `<svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#2b3a8c"/><rect x="8" y="6.5" width="13" height="17" rx="2" fill="#fff"/><path d="M10.5 11h8M10.5 14.5h8M10.5 18h5" stroke="#2b3a8c" stroke-width="1.6" stroke-linecap="round"/><circle cx="22.5" cy="22.5" r="6" fill="#ffc53d" stroke="#2b3a8c" stroke-width="1.5"/><path d="M22.5 19.8v5.4M19.8 22.5h5.4" stroke="#2b3a8c" stroke-width="1.8" stroke-linecap="round"/></svg>`;

  // ---------- small helpers ----------
  const esc = J.esc;
  const $ = (id) => root.getElementById(id);
  const clean = (s) => String(s || '').replace(/[\s ]+/g, ' ').trim();
  const send = (msg) => new Promise((res) => {
    try { chrome.runtime.sendMessage(msg, (r) => { void chrome.runtime.lastError; res(r); }); } catch { res(null); }
  });
  function richText(el) {
    const out = [];
    const walk = (n) => {
      if (n.nodeType === 3) { out.push(n.textContent.replace(/\s+/g, ' ')); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (/^(SCRIPT|STYLE|NOSCRIPT|SVG|BUTTON|SELECT|TEXTAREA|INPUT|IFRAME|TEMPLATE|IMG)$/.test(tag) || n.getAttribute('aria-hidden') === 'true') return;
      if (n.checkVisibility && !n.checkVisibility({ visibilityProperty: true })) return;
      if (tag === 'BR') { out.push('\n'); return; }
      const block = /^(P|DIV|SECTION|ARTICLE|UL|OL|H[1-6]|TR|TABLE|HEADER|FOOTER|DL|DT|DD|BLOCKQUOTE|PRE)$/.test(tag);
      if (tag === 'LI') out.push('\n• '); else if (block) out.push('\n');
      for (const c of n.childNodes) walk(c);
      if (block || tag === 'LI') out.push('\n');
    };
    walk(el);
    return out.join('').replace(/•\s*\n+\s*/g, '• ').split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim())
      .filter((l) => l !== '•').join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // ---------- building the panel ----------
  function ensureHost() {
    if (host && document.documentElement.contains(host)) return;
    host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;';
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<div class="wrap" id="wrap"></div>`;
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS); // constructed sheets aren't blocked by a site's style rules (CSP)
      root.adoptedStyleSheets = [sheet];
    } catch {
      const st = document.createElement('style');
      st.textContent = CSS;
      root.prepend(st);
    }
    document.documentElement.appendChild(host);
    // keep the site's keyboard shortcuts out of our inputs
    ['keydown', 'keyup', 'keypress'].forEach((t) => host.addEventListener(t, (e) => e.stopPropagation()));
    root.addEventListener('keydown', (e) => onKey({ key: e.key, ctrl: e.ctrlKey || e.metaKey }, e));
  }

  function shell(inner, footer = '', { rescan = false } = {}) {
    $('wrap').innerHTML = `
      <div class="panel" id="panel" role="dialog" aria-label="Job Tracker+">
        <header>
          ${LOGO}
          <div class="t"><b>Job Tracker+</b><div class="status" id="status"></div></div>
          ${rescan ? '<button class="iconbtn" id="rescan" title="Scan the page again" aria-label="Scan the page again">↻</button>' : ''}
          <button class="iconbtn" id="min" title="Minimise (Esc)" aria-label="Minimise">–</button>
          <button class="iconbtn" id="close" title="Close" aria-label="Close">✕</button>
        </header>
        <div class="body" id="body">${inner}</div>
        ${footer}
      </div>
      <button class="mini" id="mini" hidden>${LOGO.replace('width="28" height="28"', 'width="20" height="20"')}Job Tracker+</button>
      <div class="hl" id="hl" hidden><span id="hlText"></span></div>
      <div class="bar" id="bar" hidden></div>`;
    $('min').onclick = () => minimize(true);
    $('mini').onclick = () => minimize(false);
    $('close').onclick = close;
    if ($('rescan')) $('rescan').onclick = reread;
  }

  function status(text, warn = false) {
    $('status').innerHTML = `<span class="dot${warn ? ' warn' : ''}"></span><span>${esc(text)}</span>`;
  }

  function minimize(on) {
    minimized = on;
    $('panel').hidden = on;
    $('mini').hidden = !on;
  }
  function close() {
    stopPicking();
    if (host) host.remove();
    host = null;
  }

  // ---------- the form ----------
  const GUESS = (k) => data && data.from && /^(guess)$/.test(data.from[k]);
  const fieldRow = (k, label, full = true) => `
    <div class="f${full ? ' full' : ''}">
      <div class="lbl">${esc(label)}<span class="guess" id="g-${k}" hidden title="Worked out from the page layout, so it may be wrong">check this</span></div>
      <div class="in"><input id="f-${k}" autocomplete="off" spellcheck="false"><button class="pick" data-pick="${k}" title="Point at the ${esc(FIELDS[k])} on the page" aria-label="Pick ${esc(FIELDS[k])} from the page">🎯</button></div>
    </div>`;

  function renderForm(rec) {
    const stages = SHOWN_STAGES.includes(rec.mine || 'Saved') ? SHOWN_STAGES : [...SHOWN_STAGES, rec.mine];
    const sources = J.uniq([...J.SOURCES, ...Object.values(jobs).map((j) => j.source)]);
    shell(`
      <div id="note" hidden></div>
      <div class="grid">
        ${fieldRow('title', 'Job title')}
        ${fieldRow('company', 'Company')}
        ${fieldRow('location', 'Location', false)}
        ${fieldRow('salary', 'Salary', false)}
        <div class="f full">
          <div class="lbl">Work mode</div>
          <div class="seg" id="mode">${J.WORK_MODES.map((m) => `<button type="button" data-v="${m}">${m}</button>`).join('')}</div>
        </div>
        <div class="f full">
          <div class="lbl">Stage</div>
          <div class="seg" id="stage">${stages.map((s) => `<button type="button" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>
        </div>
        <div class="f"><div class="lbl">Date applied</div><input id="f-applied" type="date"></div>
        <div class="f"><div class="lbl">Follow up on</div><input id="f-follow" type="date"></div>
        <div class="f full"><div class="lbl">Notes</div><textarea id="f-note" rows="2" placeholder="Anything worth remembering"></textarea></div>
        <div class="f full">
          <div class="desc">
            <div class="row">
              <div class="t" id="descInfo"></div>
              <button class="pick" data-pick="description" title="Point at the job description on the page" aria-label="Pick the job description from the page">🎯</button>
              <button class="btn small" id="descToggle" type="button">Edit</button>
            </div>
            <div class="prev" id="descPrev"></div>
            <textarea id="f-description" hidden placeholder="Paste or pick the job description. Posts get taken down, so it's worth keeping a copy."></textarea>
          </div>
        </div>
      </div>
      <details class="more" id="more">
        <summary>More details</summary>
        <div class="grid">
          <div class="f"><div class="lbl">Job type</div><input id="f-jobType" list="jt" autocomplete="off" placeholder="Full-time, contract…"><datalist id="jt">${J.JOB_TYPES.map((t) => `<option value="${t}">`).join('')}</datalist></div>
          <div class="f"><div class="lbl">Where you found it</div><input id="f-source" list="src" autocomplete="off"><datalist id="src">${sources.map((s) => `<option value="${esc(s)}">`).join('')}</datalist></div>
          <div class="f full"><div class="lbl">Link</div><input id="f-url" type="url" autocomplete="off"></div>
          <div class="f"><div class="lbl">Contact</div><input id="f-contact" autocomplete="off" placeholder="Recruiter, email…"></div>
          <div class="f"><div class="lbl">Cover letter</div><input id="f-coverLetter" autocomplete="off" placeholder="None"></div>
        </div>
      </details>`,
    `<footer>
       <button class="btn" id="open" type="button">Open tracker</button>
       <span class="sp"></span><span class="kbd">Ctrl+Enter</span>
       <button class="btn primary" id="save" type="button">${editingId ? 'Update job' : 'Save job'}</button>
     </footer>`, { rescan: true });

    for (const k of ['title', 'company', 'location', 'salary', 'jobType', 'source', 'url', 'contact', 'coverLetter', 'description']) $('f-' + k).value = rec[k] || '';
    $('f-note').value = rec.note || '';
    $('f-applied').value = rec.appliedAt != null ? J.todayStr(rec.appliedAt) : '';
    $('f-follow').value = rec.followUp || '';
    segSet('mode', rec.workMode || '');
    segSet('stage', rec.mine || 'Saved');
    for (const k of ['title', 'company', 'location', 'salary']) markGuess(k, GUESS(k) && !!rec[k]);
    if (!rec.title) $('f-title').placeholder = 'Not found: type it, or 🎯 point at it';
    if (!rec.company) $('f-company').placeholder = 'Not found: type it, or 🎯 point at it';
    descRefresh();

    // events
    root.querySelectorAll('[data-pick]').forEach((b) => {
      let selAtPress = '';
      b.addEventListener('pointerdown', () => { selAtPress = pageSelection(); });
      b.addEventListener('click', () => {
        const k = b.dataset.pick;
        const sel = selAtPress || pageSelection();
        if (sel) { fill(k, k === 'description' ? sel : clean(sel)); return; }
        startPicking(k);
      });
    });
    $('mode').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-v]');
      if (b) segSet('mode', b.getAttribute('aria-pressed') === 'true' ? '' : b.dataset.v);
    });
    $('stage').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-v]');
      if (!b) return;
      segSet('stage', b.dataset.v);
      if (J.APPLIED_STAGES.includes(b.dataset.v)) { if (!$('f-applied').value) $('f-applied').value = J.todayStr(); }
      else $('f-applied').value = ''; // not applied yet, so no application date
    });
    $('descToggle').onclick = () => {
      const ta = $('f-description');
      ta.hidden = !ta.hidden;
      $('descPrev').hidden = !ta.hidden || !ta.value.trim();
      $('descToggle').textContent = ta.hidden ? 'Edit' : 'Done';
      if (!ta.hidden) ta.focus();
      descRefresh();
    };
    $('f-description').addEventListener('input', descRefresh);
    ['title', 'company', 'location', 'salary'].forEach((k) => $('f-' + k).addEventListener('input', () => markGuess(k, false)));
    $('save').onclick = save;
    $('open').onclick = () => send({ type: 'jtp-open-tracker', id: editingId });
  }

  function segSet(id, v) {
    root.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  }
  const segGet = (id) => { const b = root.querySelector(`#${id} button[aria-pressed="true"]`); return b ? b.dataset.v : ''; };

  function markGuess(k, on) {
    const g = $('g-' + k), f = $('f-' + k);
    if (g) g.hidden = !on;
    if (f) f.classList.toggle('isguess', on);
  }

  function descRefresh() {
    const v = $('f-description').value.trim();
    const n = v.length;
    $('descInfo').innerHTML = n ? `<b>Job description</b> · ${n.toLocaleString()} characters` : '<b>Job description</b> · not found. 🎯 point at it, or select it on the page first';
    $('descPrev').textContent = v.slice(0, 300);
    $('descPrev').hidden = !n || !$('f-description').hidden;
  }

  function fill(k, v) {
    if (!v) return;
    const el = $('f-' + k);
    if (!el) return;
    el.value = k === 'description' ? v.slice(0, J.MAX_DESC) : v.slice(0, 300);
    el.classList.remove('bad');
    markGuess(k, false);
    if (k === 'description') descRefresh();
    el.dispatchEvent(new Event('input'));
  }

  function read() {
    const title = $('f-title').value.trim();
    if (!title) {
      $('f-title').classList.add('bad');
      $('f-title').focus();
      return null;
    }
    const v = (k) => $('f-' + k).value;
    return {
      title, company: v('company'), location: v('location'), salary: v('salary'), workMode: segGet('mode'), mine: segGet('stage'),
      appliedAt: J.dateToMs(v('applied')), followUp: v('follow'), note: v('note'), description: v('description'),
      jobType: v('jobType'), source: v('source'), url: v('url'), contact: v('contact'), coverLetter: v('coverLetter'),
    };
  }

  function note(kind, html, buttons = []) {
    const el = $('note');
    if (!el) return;
    el.hidden = !html;
    el.className = 'note' + (kind ? ' ' + kind : '');
    el.innerHTML = html + (buttons.length ? `<div class="btns">${buttons.map((b, i) => `<button class="btn small${b.primary ? ' primary' : ''}" data-i="${i}" type="button">${esc(b.label)}</button>`).join('')}</div>` : '');
    el.querySelectorAll('button[data-i]').forEach((b) => { b.onclick = buttons[b.dataset.i].onClick; });
  }

  const describe = (j) => `<b>${esc(j.title)}</b>${j.company ? ' at ' + esc(j.company) : ''} <span style="opacity:.75">(${esc(J.stageOf(j))}${J.whenOf(j) ? ' · ' + esc(J.fmtDate(J.whenOf(j))) : ''})</span>`;

  // ---------- saving ----------
  async function save() {
    const d = read();
    if (!d) return;
    $('save').disabled = true;
    try {
      const j = await J.saveJob(d, { id: editingId, extraLink });
      J.setPrefs({ lastStage: d.mine });
      savedId = j.id;
      editingId = j.id;
      extraLink = '';
      showDone(j);
    } catch (e) {
      $('save').disabled = false;
      note('warn', 'Could not save: ' + esc(e.message || e) + '. If the extension was just updated, refresh this page and try again.');
    }
  }

  function showDone(j) {
    shell(`
      <div class="done">
        <div class="ok">✓</div>
        <div class="h">Saved to your tracker</div>
        <div class="s">${esc(j.title)}${j.company ? ' · ' + esc(j.company) : ''}</div>
        <div class="s">${esc(J.stageOf(j))}${j.followUp ? ' · follow up ' + esc(J.fmtDate(j.followUp)) : ''}</div>
        <div class="btns">
          <button class="btn" id="again" type="button">Edit</button>
          <button class="btn primary" id="view" type="button">View in tracker</button>
        </div>
      </div>`);
    status('Saved', false);
    $('again').onclick = async () => {
      jobs = await J.getJobs();
      renderForm(jobs[savedId] || j);
      status('Editing saved job');
    };
    $('view').onclick = () => { send({ type: 'jtp-open-tracker', id: savedId }); close(); };
  }

  // ---------- turning what the reader found into a form ----------
  async function load(page) {
    data = page;
    jobs = await J.getJobs();
    const prefs = await J.getPrefs();
    editingId = null; extraLink = ''; savedId = null;
    pageUrl = location.href;

    const url = page && page.blocked ? '' : (page && page.url) || location.href;
    const source = url ? J.sourceFromUrl(url) : '';
    const stage = prefs.lastStage && J.STAGES.includes(prefs.lastStage) ? prefs.lastStage : 'Applied';
    const draft = {
      title: (page && page.title) || '',
      company: (page && page.company) || J.companyFromUrl((page && page.embedUrl) || url) || (source === 'Company site' && page ? page.siteCompany : '') || '',
      location: (page && page.location) || '',
      workMode: (page && page.workMode) || '',
      jobType: (page && page.jobType) || '',
      salary: (page && page.salary) || '',
      description: (page && page.description) || '',
      url, source,
      mine: stage,
      appliedAt: J.APPLIED_STAGES.includes(stage) ? J.dateToMs(J.todayStr()) : null,
    };

    const same = J.findSame(jobs, url, J.linkedInId(url));
    if (same) {
      editingId = same.id;
      renderForm(J.fillBlanks({ ...same }, draft));
      status('Already in your tracker');
      note('', `You saved this job before: ${describe(same)}. Saving updates it.`, [{ label: 'Open in tracker', onClick: () => send({ type: 'jtp-open-tracker', id: same.id }) }]);
      return;
    }

    renderForm(draft);
    const found = page && page.title && page.how !== 'guess';
    // only the fields that show a "check this" marker count, or the status would point at nothing
    const guesses = page && page.from ? Object.keys(FIELDS).filter((k) => page.from[k] === 'guess' && page[k]).length : 0;
    if (!page || page.blocked) status('Fill in the details, or use 🎯 to pick them');
    else if (!page.title) status("Couldn't find a job here: fill it in or use 🎯", true);
    else if (!page.isJob) status("May not be a job posting: check every field", true);
    else if (!found || guesses) status('Filled in from the page: check the highlighted fields', true);
    else status('Filled in from this job page');

    const similar = J.findSimilar(jobs, draft.title, draft.company);
    if (similar.length) {
      const other = similar[0];
      note('warn', `Looks like one you already have: ${describe(other)}`, [
        {
          label: 'Merge into that one', primary: true,
          onClick: () => {
            const now = read() || draft;
            const merged = J.fillBlanks({ ...other }, now);
            for (const k of ['contact', 'followUp', 'note', 'coverLetter']) if (!merged[k] && now[k]) merged[k] = now[k];
            if (merged.appliedAt == null && merged.dateEst == null) merged.appliedAt = now.appliedAt;
            editingId = other.id;
            extraLink = url;
            renderForm(merged);
            status('Merging into a saved job');
            note('', `Merging into ${describe(other)}. This page's link is kept on it too.`);
          },
        },
        { label: 'Keep both', onClick: () => note('', '') },
      ]);
    }
  }

  // Shown on email/chat/document sites and on pages that don't look like a job posting:
  // nothing is filled in until you ask.
  function showStart(page) {
    const blocked = !page || page.blocked;
    shell(`
      <div class="start">
        <div class="ic" aria-hidden="true">🔍</div>
        <div class="h">${blocked ? 'Scan when you\'re ready' : 'This doesn\'t look like a job posting'}</div>
        <div class="s">${blocked
          ? 'Job Tracker+ doesn\'t read email, chat or document sites on its own. If this page has a job in it, scan it.'
          : 'So nothing was filled in. If there is a job here, scan the page or fill it in yourself.'}</div>
        <div class="btns">
          <button class="btn primary" id="scan" type="button">Scan this page</button>
          <button class="btn" id="byhand" type="button">Fill in by hand</button>
        </div>
        <div class="tip">Tip: select the job's text first and the scan uses just that for the description. In the form, 🎯 lets you point at any field on the page.</div>
      </div>`,
    `<footer><button class="btn" id="open" type="button">Open tracker</button><span class="sp"></span></footer>`);
    status(blocked ? 'Not scanned' : 'No job found', !blocked);
    $('scan').onclick = reread;
    $('byhand').onclick = () => load(page && !page.blocked ? { ...page, title: '', company: '', location: '', salary: '', description: '', workMode: '', jobType: '', from: {} } : { blocked: true });
    $('open').onclick = () => send({ type: 'jtp-open-tracker' });
    $('scan').focus();
  }

  async function reread() {
    if ($('status')) status('Reading the page…');
    let page = await send({ type: 'jtp-reread' });
    if (!page || !page.title) {
      try { page = globalThis.__jtpRead ? globalThis.__jtpRead() : page; } catch { /* ignore */ }
    }
    await load(page);
  }

  // ---------- pointing at the page (🎯) ----------
  let picking = null; // { field, el, stack }

  function pageSelection() {
    const s = window.getSelection();
    if (!s || s.isCollapsed) return '';
    const n = s.anchorNode;
    if (n && host && host.contains(n)) return '';
    const t = String(s).trim();
    return t.length > 1 ? t : '';
  }

  function textFor(el, field) {
    if (field === 'description') return richText(el);
    let t = clean(el.innerText || el.textContent);
    if (t.length > 160) t = clean(String(el.innerText || '').split('\n').find((l) => l.trim()) || t).slice(0, 160);
    return t;
  }

  function startPicking(field) {
    stopPicking();
    picking = { field, el: null, stack: [] };
    $('panel').classList.add('picking');
    $('bar').hidden = false;
    $('bar').innerHTML = `<span>Click the <b>${esc(FIELDS[field])}</b> on the page</span><span style="opacity:.7"><kbd>↑</kbd> bigger area · <kbd>↓</kbd> smaller · <kbd>Esc</kbd> cancel</span><button id="pcancel" type="button">Cancel</button>`;
    $('pcancel').onclick = stopPicking;
    window.addEventListener('mousemove', onMove, true);
    for (const t of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup']) window.addEventListener(t, onPickClick, true);
    window.addEventListener('keydown', onPickKey, true);
    window.addEventListener('scroll', drawHl, true);
  }

  function stopPicking() {
    if (!picking) return;
    picking = null;
    window.removeEventListener('mousemove', onMove, true);
    for (const t of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup']) window.removeEventListener(t, onPickClick, true);
    window.removeEventListener('keydown', onPickKey, true);
    window.removeEventListener('scroll', drawHl, true);
    if (!root) return;
    $('panel') && $('panel').classList.remove('picking');
    if ($('bar')) $('bar').hidden = true;
    if ($('hl')) $('hl').hidden = true;
  }

  const ours = (e) => e.composedPath().includes(host);

  // The topmost element under the pointer that has text of its own. Sites often lay invisible
  // layers over the page (cookie backdrops, click catchers); those are looked through.
  function textElAt(x, y) {
    const stack = document.elementsFromPoint(x, y).filter((el) => el !== host && el !== document.documentElement && el !== document.body);
    const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    return stack.find(ownText) || stack.find((el) => clean(el.innerText).length > 0) || null;
  }

  function onMove(e) {
    if (!picking || ours(e)) return;
    const el = textElAt(e.clientX, e.clientY);
    if (!el || el === picking.el) return;
    picking.el = el;
    picking.stack = [];
    drawHl();
  }

  function drawHl() {
    if (!picking || !picking.el) return;
    const r = picking.el.getBoundingClientRect();
    const hl = $('hl');
    hl.hidden = false;
    hl.style.left = r.left - 2 + 'px';
    hl.style.top = r.top - 2 + 'px';
    hl.style.width = r.width + 4 + 'px';
    hl.style.height = r.height + 4 + 'px';
    hl.classList.toggle('below', r.top < 30);
    const t = textFor(picking.el, picking.field);
    $('hlText').textContent = t ? (picking.field === 'description' ? `${t.length.toLocaleString()} characters: ` : '') + t.slice(0, 70) : '(no text here)';
  }

  function onPickClick(e) {
    if (!picking || ours(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (e.type !== 'click') return;
    if (!picking.el) picking.el = textElAt(e.clientX, e.clientY);
    takePick();
  }

  function takePick() {
    const { field, el } = picking;
    const t = el ? textFor(el, field) : '';
    stopPicking();
    if (t) fill(field, t);
    const f = $('f-' + field);
    if (f && field !== 'description') f.focus();
  }

  function pickKey(key) {
    if (!picking) return false;
    if (key === 'Escape') { stopPicking(); return true; }
    if (key === 'ArrowUp' && picking.el && picking.el.parentElement && picking.el.parentElement !== document.documentElement) {
      picking.stack.push(picking.el);
      picking.el = picking.el.parentElement;
      drawHl();
      return true;
    }
    if (key === 'ArrowDown' && picking.stack.length) {
      picking.el = picking.stack.pop();
      drawHl();
      return true;
    }
    if (key === 'Enter' && picking.el) { takePick(); return true; }
    return false;
  }
  function onPickKey(e) {
    if (ours(e)) return; // handled by the panel's own key handler
    if (pickKey(e.key)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); }
  }

  // keys pressed inside the panel (directly, or handed over by guard.js on LinkedIn)
  function onKey(k, e) {
    if (pickKey(k.key)) { if (e) e.preventDefault(); return; }
    if (k.key === 'Enter' && k.ctrl && $('save')) { if (e) e.preventDefault(); save(); return; }
    if (k.key === 'Escape') minimize(true);
  }
  window.addEventListener('jtp-key', (e) => { if (host) onKey(e.detail || {}); });

  // On sites that swap jobs without loading a new page, offer to read the new one.
  setInterval(() => {
    if (!host || location.href === pageUrl || savedId || !$('note')) return;
    pageUrl = location.href;
    if (!J.normUrl || J.normUrl(location.href) === J.normUrl((data && data.url) || '')) return;
    note('', 'The page changed. Is this a different job?', [{ label: 'Read this job', primary: true, onClick: reread }, { label: 'Keep what I have', onClick: () => note('', '') }]);
  }, 1000);

  globalThis.JTPPanel = {
    async open(page) {
      ensureHost();
      minimized = false;
      data = page;
      jobs = await J.getJobs();
      pageUrl = location.href;
      // fill in only on a real job posting (or one you've saved before); otherwise wait for "Scan this page"
      const known = page && !page.blocked && J.findSame(jobs, page.url || location.href, J.linkedInId(page.url || location.href));
      if (page && !page.blocked && (page.isJob || known)) await load(page);
      else { showStart(page); return; }
      const t = $('f-title');
      if (t && !t.value) t.focus();
    },
  };
})();
