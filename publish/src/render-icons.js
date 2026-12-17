// Renders the extension icons and the store icon from the SVGs in this folder.
// Run: node render-icons.js  (needs playwright-core and a Chromium; see PUBLISHING.md)
const { chromium } = require(process.env.PW || 'playwright-core');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const svg = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true });
  const page = await browser.newPage();
  async function shot(markup, size, out, pad = 0) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:transparent">
      <div style="width:${size}px;height:${size}px;padding:${pad}px;box-sizing:border-box">
      ${markup.replace('<svg ', `<svg width="${size - 2 * pad}" height="${size - 2 * pad}" `)}</div></body></html>`);
    await page.screenshot({ path: out, omitBackground: true });
  }
  // toolbar / extensions page icons: full bleed
  await shot(svg('icon-small.svg'), 16, path.join(ROOT, 'icons/icon16.png'));
  await shot(svg('icon-small.svg'), 32, path.join(ROOT, 'icons/icon32.png'));
  await shot(svg('icon.svg'), 48, path.join(ROOT, 'icons/icon48.png'), 2);
  // 128: Chrome Web Store guidance is 96x96 artwork with 16px transparent padding
  await shot(svg('icon.svg'), 128, path.join(ROOT, 'icons/icon128.png'), 16);
  await shot(svg('icon.svg'), 128, path.join(ROOT, 'publish/images/store-icon-128.png'), 16);
  // preview sheet
  await page.setViewportSize({ width: 560, height: 200 });
  await page.setContent(`<html><body style="margin:0;display:flex;gap:28px;align-items:center;padding:24px;font:12px system-ui">
    ${[16, 32, 48, 128].map((s) => `<div style="text-align:center"><img src="data:image/png;base64,${fs.readFileSync(path.join(ROOT, `icons/icon${s}.png`)).toString('base64')}"><div>${s}</div></div>`).join('')}
    <div style="background:#202124;padding:12px;border-radius:8px">${[16, 32].map((s) => `<img style="margin:4px" src="data:image/png;base64,${fs.readFileSync(path.join(ROOT, `icons/icon${s}.png`)).toString('base64')}">`).join('')}</div>
    </body></html>`);
  await page.screenshot({ path: path.join(__dirname, 'icon-preview.png') });
  await browser.close();
})();
