// Builds the store images from the UI shots (run capture.js first).
// Each image is an HTML frame in ./frames, rendered at the exact size the Chrome Web Store asks for.
const { chromium } = require(process.env.PW || 'playwright-core');
const fs = require('fs'), path = require('path');
const FR = path.join(__dirname, 'frames');
const IMG = path.resolve(__dirname, '../images');
fs.mkdirSync(FR, { recursive: true });

const BASE = `
  *{box-sizing:border-box;margin:0}
  body{font-family:"Segoe UI",system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif;color:#fff;overflow:hidden;
    background:radial-gradient(1200px 700px at 85% 110%,#4a58c4 0%,transparent 60%),linear-gradient(135deg,#1c2455 0%,#26306b 55%,#2f3b8c 100%)}
  .brand{display:flex;align-items:center;gap:12px;font-weight:700;font-size:22px;letter-spacing:.01em}
  .brand img{width:40px;height:40px}
  h1{font-weight:700;letter-spacing:-.02em;line-height:1.08}
  h1 em{font-style:normal;color:#ffd166}
  p.sub{color:#c9cff0;line-height:1.45}
  .win{background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 30px 80px rgba(5,10,40,.55),0 0 0 1px rgba(255,255,255,.08)}
  .bar{height:34px;background:#eceef6;display:flex;align-items:center;gap:7px;padding:0 14px}
  .bar i{width:11px;height:11px;border-radius:50%;background:#d3d6e4;display:block}
  .bar .url{margin-left:14px;flex:1;height:20px;border-radius:10px;background:#fff;color:#6a7190;font-size:11px;line-height:20px;padding-left:12px}
  .shot{display:block;width:100%}
  ul.ticks{list-style:none;padding:0;display:grid;gap:16px}
  ul.ticks li{display:flex;gap:12px;align-items:flex-start;font-size:19px;line-height:1.35;color:#e8ebfa}
  ul.ticks li::before{content:"";flex:none;width:24px;height:24px;border-radius:7px;margin-top:1px;
    background:#ffd166 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M6.5 12.5l3.5 3.5 7.5-8' fill='none' stroke='%2326306b' stroke-width='2.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/contain no-repeat}
`;
const page = (w, h, css, body) => `<!doctype html><html><head><meta charset="utf-8"><style>${BASE}body{width:${w}px;height:${h}px}${css}</style></head><body>${body}</body></html>`;
const icon = '../icon.svg';
const browser = (url, img, extra = '') => `<div class="win"${extra}><div class="bar"><i></i><i></i><i></i><div class="url">${url}</div></div><img class="shot" src="../shots/${img}"></div>`;

const frames = {
  'screenshot-1-tracker': [1280, 800, `
      .top{position:absolute;left:64px;top:44px;right:64px;display:flex;justify-content:space-between;align-items:flex-start}
      h1{font-size:46px;max-width:760px}
      p.sub{font-size:19px;max-width:360px;text-align:right;margin-top:10px}
      .win{position:absolute;left:90px;right:90px;top:246px;height:640px}
      .win .shot{width:100%}`,
    `<div class="top"><div><div class="brand" style="margin-bottom:22px"><img src="${icon}">Job Tracker+</div>
      <h1>Every job you apply for.<br><em>One tracker.</em></h1></div>
      <p class="sub">LinkedIn, Indeed, Reed, company career pages. One board: drag jobs from Saved to Offer.</p></div>
      ${browser('Job Tracker+', 'dashboard.png')}`],

  'screenshot-2-add-from-any-site': [1280, 800, `
      .left{position:absolute;left:56px;top:64px;width:360px}
      h1{font-size:42px;margin:24px 0 20px}
      p.sub{font-size:18px;margin-bottom:28px}
      ul.ticks li{font-size:17.5px}
      .win{position:absolute;left:440px;top:118px;width:800px}`,
    `<div class="left"><div class="brand"><img src="${icon}">Job Tracker+</div>
      <h1>Save any job<br><em>in one click</em></h1>
      <p class="sub">On any job site or careers page, click the toolbar button. The details fill themselves in.</p>
      <ul class="ticks"><li>Title, company, salary, location and work mode</li><li>Keeps the full job description</li><li>Missed something? Point at it on the page</li><li>Warns you if you already saved it</li></ul></div>
      ${browser('careers.harborandfinch.example/roles/senior-product-designer', 'jobpage.png')}`],

  'screenshot-3-whats-working': [1280, 800, `
      .top{position:absolute;left:64px;top:44px;right:64px}
      h1{font-size:46px;margin:18px 0 10px}
      p.sub{font-size:19px;max-width:820px}
      .card{position:absolute;left:64px;right:64px;top:262px;border-radius:14px;overflow:hidden;box-shadow:0 30px 80px rgba(5,10,40,.55);background:#f6f7fb;padding:4px}
      .card img{display:block;width:100%}
      .callout{position:absolute;right:90px;top:236px;background:#ffd166;color:#26306b;font-weight:700;font-size:17px;padding:9px 16px;border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,.3)}`,
    `<div class="top"><div class="brand"><img src="${icon}">Job Tracker+</div>
      <h1>See what's <em>working</em></h1>
      <p class="sub">Applications per week, response and interview rates, and which job sites actually get you interviews.</p></div>
      <div class="card" style="top:236px"><img src="../shots/stats.png"></div>
      <div class="card" style="top:372px"><img src="../shots/charts.png"></div>`],

  'screenshot-4-every-detail': [1280, 800, `
      .left{position:absolute;left:64px;top:90px;width:470px}
      h1{font-size:44px;margin:24px 0 20px}
      p.sub{font-size:19px;margin-bottom:30px}
      .dlg{position:absolute;left:640px;top:28px;width:520px;border-radius:16px;overflow:hidden;box-shadow:0 30px 80px rgba(5,10,40,.6)}
      .dlg img{display:block;width:100%}`,
    `<div class="left"><div class="brand"><img src="${icon}">Job Tracker+</div>
      <h1>Every detail,<br><em>in one place</em></h1>
      <p class="sub">Know exactly where each application stands, and what to do next.</p>
      <ul class="ticks"><li>Stage, date applied and full history</li><li>Follow-up reminders and recruiter contact</li><li>Interviews still count after a rejection</li><li>The job description, even after the post is gone</li></ul></div>
      <div class="dlg"><img src="../shots/edit.png"></div>`],

  'screenshot-5-private': [1280, 800, `
      .wrap{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 80px}
      .wrap > img{width:112px;height:112px;margin-bottom:26px}
      h1{font-size:54px;margin-bottom:14px}
      p.sub{font-size:21px;max-width:760px;margin-bottom:44px}
      .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:18px;width:100%}
      .c{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);border-radius:16px;padding:24px 20px;text-align:left}
      .c b{display:block;font-size:19px;margin-bottom:8px;color:#ffd166}
      .c span{font-size:15.5px;line-height:1.45;color:#dfe3f7}`,
    `<div class="wrap"><img src="${icon}">
      <h1>Private <em>by design</em></h1>
      <p class="sub">Your job search is your business. Job Tracker+ keeps everything on your computer.</p>
      <div class="grid">
        <div class="c"><b>No account</b><span>Nothing to sign up for. Install it and start tracking.</span></div>
        <div class="c"><b>Stays in your browser</b><span>No servers, no analytics, no tracking. Data never leaves your device.</span></div>
        <div class="c"><b>Only when you ask</b><span>It reads a page only when you press its button, and never email or chat sites on its own.</span></div>
        <div class="c"><b>Yours to keep</b><span>Back up, restore or export to CSV whenever you like.</span></div>
      </div></div>`],

  'promo-small-440x280': [440, 280, `
      .wrap{position:absolute;inset:0;padding:34px 34px;display:flex;flex-direction:column;justify-content:center}
      .brand{font-size:30px;gap:14px}.brand img{width:64px;height:64px}
      p{font-size:19px;line-height:1.35;margin-top:20px;color:#e8ebfa;font-weight:600}
      p em{font-style:normal;color:#ffd166}`,
    `<div class="wrap"><div class="brand"><img src="${icon}">Job Tracker+</div>
      <p>Track every job you apply for,<br><em>on any site.</em></p></div>`],

  'promo-marquee-1400x560': [1400, 560, `
      .left{position:absolute;left:80px;top:0;bottom:0;width:520px;display:flex;flex-direction:column;justify-content:center}
      .brand{font-size:26px}.brand img{width:52px;height:52px}
      h1{font-size:50px;margin:24px 0 18px}
      p.sub{font-size:20px}
      .win{position:absolute;left:660px;top:70px;width:900px}`,
    `<div class="left"><div class="brand"><img src="${icon}">Job Tracker+</div>
      <h1>Every job you apply for. <em>One tracker.</em></h1>
      <p class="sub">LinkedIn, Indeed, Reed, company sites and more. Save any job in one click. Private: stays in your browser.</p></div>
      ${browser('Job Tracker+', 'dashboard.png')}`],

  'social-1200x630': [1200, 630, `
      .left{position:absolute;left:70px;top:0;bottom:0;width:470px;display:flex;flex-direction:column;justify-content:center}
      .brand{font-size:24px}.brand img{width:48px;height:48px}
      h1{font-size:48px;margin:24px 0 18px}
      p.sub{font-size:20px}
      .tag{margin-top:26px;display:inline-block;background:#ffd166;color:#26306b;font-weight:700;font-size:16px;padding:8px 16px;border-radius:999px;width:fit-content}
      .win{position:absolute;left:580px;top:80px;width:820px}`,
    `<div class="left"><div class="brand"><img src="${icon}">Job Tracker+</div>
      <h1>Stop losing track of <em>job applications</em></h1>
      <p class="sub">One list for every job you apply for, on any site. Free Chrome extension.</p>
      <div class="tag">Free · Private · No sign-up</div></div>
      ${browser('Job Tracker+', 'dashboard.png')}`],
};

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true });
  const p = await b.newPage();
  for (const [name, [w, h, css, body]] of Object.entries(frames)) {
    const file = path.join(FR, name + '.html');
    fs.writeFileSync(file, page(w, h, css, body));
    await p.setViewportSize({ width: w, height: h });
    await p.goto('file:///' + file.replace(/\\/g, '/'));
    await p.waitForLoadState('load');
    await p.screenshot({ path: path.join(IMG, name + '.png'), clip: { x: 0, y: 0, width: w, height: h } });
    console.log('rendered', name);
  }
  await b.close();
})();
