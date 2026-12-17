// Job Tracker+ service worker.
// Toolbar button (or Alt+Shift+J): read the job on the current tab and open the "Add job" panel on the page.
// Nothing runs on a site until you click the button (activeTab). No network calls.
'use strict';

const TRACKER = chrome.runtime.getURL('dashboard.html');

function openTracker(hash = '') {
  chrome.tabs.create({ url: TRACKER + hash });
}

// Read the job in every frame we may enter. Company career sites often show the job inside an
// embedded hiring system (Greenhouse, Workday, Lever…), so the best answer from any frame wins.
async function readTab(tabId) {
  let results = [];
  try {
    results = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['reader.js'] });
  } catch {
    try {
      results = await chrome.scripting.executeScript({ target: { tabId }, files: ['reader.js'] });
    } catch {
      return null;
    }
  }
  const found = results
    .map((r) => r && r.result && { ...r.result, top: r.frameId === 0 })
    .filter((r) => r && r.title);
  if (!found.length) {
    const top = results.find((r) => r && r.frameId === 0);
    return top && top.result ? { ...top.result, top: true } : null;
  }
  found.sort((a, b) => b.score - a.score || b.top - a.top);
  const best = found[0];
  if (!best.top) {
    // keep the address of the page you were on; the frame's own address is usually an embed link
    const top = results.find((r) => r && r.frameId === 0);
    const t = top && top.result;
    best.embedUrl = best.url;
    best.url = (t && t.url) || best.url;
    best.siteCompany = best.siteCompany || (t && t.siteCompany) || '';
  }
  return best;
}

// Email, chat, documents and social sites: never read automatically. The panel opens with a
// "Scan this page" button instead, so nothing is read unless you ask.
const NO_AUTO_SCAN = /^(mail\.google\.com|inbox\.google\.com|calendar\.google\.com|docs\.google\.com|drive\.google\.com|sheets\.google\.com|meet\.google\.com|chat\.google\.com|keep\.google\.com|contacts\.google\.com|photos\.google\.com|outlook\.(live|office|office365)\.com|outlook\.cloud\.microsoft|mail\.yahoo\.com|mail\.proton\.me|mail\.aol\.com|icloud\.com|www\.icloud\.com|teams\.microsoft\.com|teams\.live\.com|([a-z0-9-]+\.)?slack\.com|discord\.com|web\.whatsapp\.com|web\.telegram\.org|messenger\.com|www\.messenger\.com|www\.facebook\.com|www\.instagram\.com|x\.com|twitter\.com|www\.youtube\.com|chatgpt\.com|claude\.ai|gemini\.google\.com|www\.notion\.so|([a-z0-9-]+\.)?sharepoint\.com|onedrive\.live\.com|www\.dropbox\.com|github\.com|www\.reddit\.com)$/i;
const autoScan = (url) => { try { return !NO_AUTO_SCAN.test(new URL(url).hostname); } catch { return false; } };

async function showPanel(tab) {
  if (!tab || !/^https?:/i.test(tab.url || '')) {
    openTracker('#add');
    return;
  }
  const data = autoScan(tab.url) ? await readTab(tab.id) : { blocked: true, url: tab.url };
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['shared.js', 'panel.js'] });
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (d) => globalThis.JTPPanel && globalThis.JTPPanel.open(d),
      args: [data],
    });
  } catch {
    // pages Chrome doesn't let extensions touch (Web Store, PDFs, some internal pages)
    openTracker('#add=' + encodeURIComponent(tab.url || ''));
  }
}

chrome.action.onClicked.addListener((tab) => { showPanel(tab); });

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'jtp-open', title: 'Open tracker', contexts: ['action'] });
    chrome.contextMenus.create({ id: 'jtp-add', title: 'Add a job by hand', contexts: ['action'] });
  });
});
chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === 'jtp-open') openTracker();
  if (info.menuItemId === 'jtp-add') openTracker('#add');
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg) return;
  if (msg.type === 'jtp-open-tracker') {
    openTracker(msg.id ? '#job=' + encodeURIComponent(msg.id) : '');
  } else if (msg.type === 'jtp-reread' && sender.tab) {
    readTab(sender.tab.id).then(reply, () => reply(null));
    return true; // async reply
  }
});
