// Loads the real extension with demo data (fictional companies), checks that it works end to end,
// and captures the UI shots for the store images into ./shots. Then run compose.js.
//
// Needs a Chromium that still allows --load-extension (Playwright's Chromium, not branded Chrome):
//   set CHROME=%LOCALAPPDATA%\ms-playwright\chromium-XXXX\chrome-win64\chrome.exe
const { chromium } = require(process.env.PW || 'playwright-core');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(__dirname, 'shots');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// Test copy of the extension. The only change: it may script localhost without a toolbar click
// (activeTab can't be granted from a test), so the service worker's own showPanel() can be called.
const EXT = path.join(os.tmpdir(), 'jtp-capture-ext');
fs.rmSync(EXT, { recursive: true, force: true });
fs.cpSync(ROOT, EXT, { recursive: true, filter: (s) => !s.includes(`${path.sep}publish`) && !s.includes(`${path.sep}.`) });
const man = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json')));
man.host_permissions = ['http://localhost/*'];
fs.writeFileSync(path.join(EXT, 'manifest.json'), JSON.stringify(man));

const PAGES = {
  '/job': fs.readFileSync(path.join(__dirname, 'demo-job-page.html')),
  '/article': '<!doctype html><title>Ten tips for a tidy desk</title><h1>Ten tips for a tidy desk</h1><p>' + 'A short blog post about keeping your desk clear. '.repeat(40) + '</p>',
};
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(PAGES[q.url] || 'not found'); }).listen(8766);

const D = 864e5;
function demo(now) {
  const day = (n) => new Date(now - n * D).setHours(12, 0, 0, 0);
  const ymd = (n) => { const d = new Date(now + n * D); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const h = (...p) => p.map(([s, n]) => ({ s, t: day(n) }));
  const m = (id, o) => ({ id, firstSeen: o.appliedAt || day(1), updatedAt: day(0), note: '', ...o });
  const li = (id, o) => ({ id, source: 'LinkedIn', tab: 'APPLIED', firstSeen: day(0), lastSeen: day(0), mine: '', note: '', prec: 7 * D, url: `https://www.linkedin.com/jobs/view/${id}/`, ...o });
  const desc = 'Lead a team of four designers across our trading and research apps. You will shape the design system, run research with customers and work closely with product and engineering.\n\n• 7+ years in product design\n• Experience leading a small team\n• A portfolio showing end-to-end work';
  const list = [
    m('d1', { title: 'Design Lead', company: 'Marlow & Pike', location: 'London', workMode: 'Hybrid', salary: '£80,000 – £90,000', jobType: 'Full-time', source: 'Company site', mine: 'Interviewing', appliedAt: day(9), coverLetter: 'Tailored', contact: 'Priya S., Talent Partner', followUp: ymd(2), note: '2nd round Thursday 10am with the Head of Design. Bring the booking-flow case study.', url: 'https://careers.example.com/design-lead', history: h(['Saved', 12], ['Applied', 9], ['Interviewing', 3]), description: desc }),
    li('4011002001', { title: 'UX Designer', company: 'Northwind Labs', location: 'Manchester', workMode: 'Remote', status: 'Application viewed', statusText: 'Applied 1w ago · Application viewed', dateEst: day(9), history: h(['Applied', 9]) }),
    m('d3', { title: 'Product Designer', company: 'Brightwell Health', location: 'Remote (UK)', workMode: 'Remote', salary: '£58,000', source: 'Indeed', mine: 'Applied', appliedAt: day(12), followUp: ymd(0), note: 'Chase Sam if no reply', url: 'https://uk.indeed.com/viewjob?jk=demo3', history: h(['Applied', 12]) }),
    m('d4', { title: 'Lead Designer', company: 'Oakhaven Bank', location: 'Leeds', workMode: 'On-site', source: 'Reed', mine: 'Rejected', appliedAt: day(30), url: 'https://www.reed.co.uk/jobs/demo4', history: h(['Applied', 30], ['Interviewing', 22], ['Rejected', 11]) }),
    m('d5', { title: 'Design Systems Designer', company: 'Quantum Loop', location: 'Bristol', workMode: 'Hybrid', salary: '£62,000 – £70,000', source: 'Totaljobs', mine: 'Applied', appliedAt: day(2), url: 'https://www.totaljobs.com/job/demo5', history: h(['Applied', 2]) }),
    li('4011002006', { title: 'Senior UX Researcher', company: 'Kestrel Analytics', location: 'Remote', workMode: 'Remote', status: 'Applied', statusText: 'Applied 2w ago', dateEst: day(14), history: h(['Applied', 14]) }),
    m('d7', { title: 'Product Designer II', company: 'Fabrikam', location: 'London', workMode: 'Hybrid', salary: '£72,000', source: 'Referral', mine: 'Offer', appliedAt: day(40), contact: 'Referred by Tom (ex-colleague)', note: 'Offer until Friday', url: 'https://jobs.example.org/fabrikam/pd2', history: h(['Applied', 40], ['Interviewing', 26], ['Offer', 1]) }),
    m('d8', { title: 'Interaction Designer', company: 'Contoso Mobility', location: 'Remote', workMode: 'Remote', source: 'Company site', mine: 'Ghosted', appliedAt: day(55), url: 'https://careers.example.net/ixd', history: h(['Applied', 55], ['Ghosted', 20]) }),
    m('d9', { title: 'UI Designer', company: 'Lumen & Co', location: 'Cambridge', workMode: 'Hybrid', source: 'Indeed', mine: 'Saved', url: 'https://uk.indeed.com/viewjob?jk=demo9', history: h(['Saved', 1]) }),
    li('4011002010', { title: 'Senior Product Designer', company: 'Tailwind Traders', location: 'London', tab: 'SAVED', status: 'Saved', statusText: 'Saved 2d ago', dateEst: day(2), prec: D, history: h(['Saved', 2]) }),
    m('d11', { title: 'Product Designer', company: 'Wingtip Games', location: 'Remote', workMode: 'Remote', salary: '£55,000 – £65,000', source: 'Monster', mine: 'Interviewing', appliedAt: day(16), followUp: ymd(4), url: 'https://www.monster.co.uk/job/demo11', history: h(['Applied', 16], ['Interviewing', 5]) }),
    m('d12', { title: 'UX Designer', company: 'Alpine Studio', location: 'Edinburgh', workMode: 'Hybrid', source: 'Reed', mine: 'Applied', appliedAt: day(4), url: 'https://www.reed.co.uk/jobs/demo12', history: h(['Applied', 4]) }),
    m('d13', { title: 'Service Designer', company: 'Greenleaf Council', location: 'Glasgow', workMode: 'On-site', source: 'Company site', mine: 'Rejected', appliedAt: day(45), url: 'https://jobs.example.gov/sd', history: h(['Applied', 45], ['Rejected', 30]) }),
    li('4011002014', { title: 'Senior Designer', company: 'Skyward Air', location: 'Remote', workMode: 'Remote', tab: 'ARCHIVED', status: 'Not selected', statusText: 'Applied 3w ago · Not moving forward', dateEst: day(21), history: h(['Applied', 21], ['Rejected', 6]) }),
    m('d15', { title: 'Content Designer', company: 'Compass Charity', location: 'London', workMode: 'Hybrid', salary: '£36,500 – £44,000', source: 'CharityJob', mine: 'Applied', appliedAt: day(23), url: 'https://www.charityjob.co.uk/jobs/demo15', history: h(['Applied', 23]) }),
    m('d16', { title: 'UX Writer', company: 'Brightwell Health', location: 'Remote (UK)', workMode: 'Remote', source: 'Indeed', mine: 'Rejected', appliedAt: day(60), url: 'https://uk.indeed.com/viewjob?jk=demo16', history: h(['Applied', 60], ['Rejected', 48]) }),
    m('d17', { title: 'Design Ops Lead', company: 'Northwind Labs', location: 'Manchester', workMode: 'Hybrid', source: 'Company site', mine: 'In progress', url: 'https://careers.example.com/ops', history: h(['In progress', 1]) }),
    li('4011002018', { title: 'Product Designer, Growth', company: 'Litware', location: 'London', workMode: 'Hybrid', status: 'Applied', statusText: 'Applied 1mo ago', dateEst: day(35), prec: 30 * D, history: h(['Applied', 35]) }),
    m('d19', { title: 'Senior UX Designer', company: 'Coho Vineyard', location: 'Bath', workMode: 'Hybrid', source: 'Reed', mine: 'Applied', appliedAt: day(48), url: 'https://www.reed.co.uk/jobs/demo19', history: h(['Applied', 48]) }),
    m('d20', { title: 'Product Designer', company: 'Woodgrove Bank', location: 'London', workMode: 'On-site', source: 'Totaljobs', mine: 'Interviewing', appliedAt: day(19), url: 'https://www.totaljobs.com/job/demo20', history: h(['Applied', 19], ['Interviewing', 8]) }),
  ];
  return Object.fromEntries(list.map((j) => [j.id, j]));
}

const checks = [];
const check = (name, ok, extra = '') => { checks.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`); };

(async () => {
  const PROFILE = path.join(os.tmpdir(), 'jtp-capture-' + Date.now());
  const ctx = await chromium.launchPersistentContext(PROFILE, {
    executablePath: process.env.CHROME, headless: false, deviceScaleFactor: 2, viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--headless=new'],
  });
  let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const errors = [];
  const watch = (p) => { p.on('pageerror', (e) => errors.push(p.url().slice(0, 60) + ': ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(p.url().slice(0, 60) + ': ' + m.text()); }); };
  ctx.on('page', watch);
  const TRACKER = `chrome-extension://${id}/dashboard.html`;
  const openPanelOn = (match) => sw.evaluate(async (m) => { const [t] = (await chrome.tabs.query({})).filter((x) => (x.url || "").includes(m)); await showPanel(t); }, match);

  // ---- background rules ----
  const auto = await sw.evaluate(() => [autoScan('https://mail.google.com/mail/u/0/'), autoScan('https://outlook.office.com/mail'), autoScan('https://uk.indeed.com/viewjob?jk=1')]);
  check('Gmail and Outlook are never read automatically; job sites are', auto[0] === false && auto[1] === false && auto[2] === true, JSON.stringify(auto));

  // ---- empty tracker ----
  const dash = await ctx.newPage();
  await dash.goto(TRACKER);
  await dash.waitForSelector('.empty');
  check('Empty tracker shows the getting-started screen', true);

  // ---- panel on a job page: reads it, saves it ----
  const job = await ctx.newPage();
  watch(job);
  await job.goto('http://localhost:8766/job');
  await openPanelOn('localhost:8766/job');
  const panel = job.locator('#jtp-panel-host');
  await panel.locator('#f-title').waitFor();
  const filled = await job.evaluate(() => { const r = document.getElementById('jtp-panel-host').shadowRoot; const v = (k) => r.getElementById('f-' + k).value; return { title: v('title'), company: v('company'), location: v('location'), salary: v('salary'), desc: v('description').length, full: /What you'll do|booking flow end to end/.test(v('description')), sidebar: /Apply by|Closing date/i.test(v('description')), status: r.getElementById('status').textContent }; });
  check('Panel fills in the demo job', filled.title === 'Senior Product Designer' && filled.company === 'Harbor & Finch' && /London/.test(filled.location) && /65/.test(filled.salary) && filled.full && !filled.sidebar, JSON.stringify(filled));
  check('Status says it read the job page (nothing to check)', /Filled in from this job page/.test(filled.status), filled.status);
  await job.evaluate(() => { const r = document.getElementById('jtp-panel-host').shadowRoot; r.activeElement && r.activeElement.blur(); });
  await job.waitForTimeout(300);
  await job.screenshot({ path: path.join(OUT, 'jobpage.png') });
  await panel.locator('#save').click();
  await panel.locator('.done').waitFor();
  const saved = await sw.evaluate(async () => Object.entries(await chrome.storage.local.get(null)).filter(([k]) => k.startsWith('jtp_job:')).map(([, v]) => v));
  check('Save stores the job', saved.length === 1 && saved[0].company === 'Harbor & Finch' && saved[0].description.length > 100, `${saved.length} saved`);

  // same page again: recognised as saved
  await openPanelOn('localhost:8766/job');
  await panel.locator('#f-title').waitFor();
  const again = await job.evaluate(() => document.getElementById('jtp-panel-host').shadowRoot.getElementById('status').textContent);
  check('Opening it again says it is already saved', /Already in your tracker/.test(again), again);

  // ---- panel on a page that isn't a job ----
  const art = await ctx.newPage();
  await art.goto('http://localhost:8766/article');
  await openPanelOn('localhost:8766/article');
  await art.locator('#jtp-panel-host #scan').waitFor();
  check('A non-job page shows "Scan this page" and fills in nothing', true);
  await art.close();
  await job.close();

  // ---- tracker with demo data ----
  // seeded the way earlier builds stored jobs (one entry), so the move to one entry per job is tested too
  await dash.evaluate(async (jobs) => {
    await chrome.storage.local.clear();
    await chrome.storage.local.set({ jtp_jobs_v1: jobs, jtp_prefs_v1: { view: 'board' } });
  }, demo(Date.now()));
  await dash.reload();
  await dash.waitForSelector('.board .card');
  check('Board shows every job', (await dash.locator('.board .card').count()) === 20);
  const keys = await sw.evaluate(async () => Object.keys(await chrome.storage.local.get(null)));
  check('Old data moved to one entry per job', !keys.includes('jtp_jobs_v1') && keys.filter((k) => k.startsWith('jtp_job:')).length === 20);
  await dash.mouse.move(0, 0);
  await dash.screenshot({ path: path.join(OUT, 'dashboard.png') });

  await dash.keyboard.press('l');
  await dash.waitForSelector('tr[data-id]');
  check('List shows every job', (await dash.locator('tr[data-id]').count()) === 20);
  await dash.screenshot({ path: path.join(OUT, 'list.png') });

  await dash.keyboard.press('i');
  await dash.waitForSelector('.kpis');
  const kpi = await dash.locator('.kpis').innerText();
  check('Insights counts applications and interviews', /Applications sent\s*17/.test(kpi) && /5 interviews/.test(kpi), kpi.replace(/\s+/g, ' ').slice(0, 160));
  await dash.setViewportSize({ width: 1280, height: 1300 });
  await dash.waitForTimeout(200);
  await dash.locator('.kpis').screenshot({ path: path.join(OUT, 'stats.png') });
  await dash.locator('.two').screenshot({ path: path.join(OUT, 'charts.png') });
  await dash.locator('section.panel', { hasText: "What's working" }).screenshot({ path: path.join(OUT, 'perf.png') });
  await dash.setViewportSize({ width: 1280, height: 800 });

  // drawer
  await dash.keyboard.press('b');
  await dash.locator('.card[data-id="d1"]').click();
  await dash.waitForSelector('#drawer.open #d-interviewed');
  await dash.waitForTimeout(400);
  await dash.evaluate(() => document.activeElement && document.activeElement.blur());
  await dash.locator('#drawer').screenshot({ path: path.join(OUT, 'edit.png') });
  check('Drawer opens with the interview box ticked for an interviewing job', await dash.locator('#d-interviewed').isChecked());

  // stage change from the drawer, then undo
  await dash.locator('#d-stage button[data-s="Offer"]').click();
  await dash.waitForTimeout(400);
  let st = await sw.evaluate(async () => (await chrome.storage.local.get('jtp_job:d1'))['jtp_job:d1'].mine);
  check('Changing the stage saves it', st === 'Offer', st);
  await dash.locator('#toast button', { hasText: 'Undo' }).click();
  await dash.waitForTimeout(400);
  st = await sw.evaluate(async () => (await chrome.storage.local.get('jtp_job:d1'))['jtp_job:d1'].mine);
  check('Undo puts it back', st === 'Interviewing', st);

  // typing in the drawer autosaves
  await dash.locator('#d-note').fill('Autosave test');
  await dash.waitForTimeout(900);
  const note = await sw.evaluate(async () => (await chrome.storage.local.get('jtp_job:d1'))['jtp_job:d1'].note);
  check('Notes save as you type', note === 'Autosave test', note);
  await dash.keyboard.press('Escape');

  // search
  await dash.locator('#q').fill('Brightwell');
  await dash.waitForTimeout(400);
  check('Search finds jobs by company', (await dash.locator('.board .card').count()) === 2);

  console.log(checks.join('\n'));
  console.log(errors.length ? '\nPAGE ERRORS:\n' + errors.join('\n') : '\nno page errors');
  console.log('\nshots:', fs.readdirSync(OUT).join(', '));
  await ctx.close(); srv.close();
  fs.rmSync(EXT, { recursive: true, force: true });
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch { /* still locked on some systems */ }
  process.exit(checks.some((c) => c.startsWith('FAIL')) || errors.length ? 1 : 0);
})().catch((e) => { console.error(e); srv.close(); process.exit(1); });
