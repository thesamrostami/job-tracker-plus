# Job Tracker+ 1.0.0: publishing kit (Chrome Web Store)

Everything you need to submit, in the order the Chrome Web Store developer dashboard asks for it. Copy and paste each block into the matching field.

**Contents of this folder**

| File | What it's for |
|---|---|
| `job-tracker-plus-1.0.0.zip` | The package you upload |
| `images/store-icon-128.png` | Store icon |
| `images/screenshot-1…5-*.png` | Screenshots (1280×800) |
| `images/promo-small-440x280.png` | Small promo tile |
| `images/promo-marquee-1400x560.png` | Marquee promo tile (optional, used if Google features you) |
| `images/social-1200x630.png` | For social posts and link previews (not uploaded to the store) |
| `privacy-policy.html` | Privacy policy to host online (see step 5) |
| `MARKETING.md` | Launch posts, taglines, keywords |
| `src/` | Sources for the icon and images, plus the scripts that rebuild them |

---

## 1. Before you start

- [ ] A Chrome Web Store developer account: https://chrome.google.com/webstore/devconsole (one-time US$5 fee).
- [ ] 2-Step Verification turned on for that Google account (required to publish).
- [ ] A contact email verified in the dashboard's **Account** tab. Google uses it only to reach you; as a non-trader it isn't shown on the listing.
- [ ] **Trader / non-trader** declaration (Account tab, needed for the EU). If you publish it free, as an individual, with no business behind it, "non-trader" is usually right. If you plan to earn money from it, choose "trader" (this shows your contact details publicly in the EU).
- [ ] Host `privacy-policy.html` (step 5). It sends questions to the listing's Support tab, so there's no email to fill in.

---

## 2. Package

Upload `job-tracker-plus-1.0.0.zip`. It contains only the extension files (manifest at the top level), with no store images and no dev files.

Future updates: raise `"version"` in `manifest.json` (e.g. `1.0.1`), zip the same files again, and upload the new zip on the **Package** tab.

---

## 3. Store listing tab

**Name** (from the manifest)
```
Job Tracker+
```

**Summary** (from the manifest, 127 of 132 characters)
```
Save any job from LinkedIn, Indeed, Reed or any site in one click. Track stages and follow-ups. Private: stays in your browser.
```

**Description**
```
Applying for jobs on five different sites? Job Tracker+ keeps every application in one private list, so you always know where you applied, where each one stands, and what to do next.

ADD A JOB FROM ANY SITE, IN ONE CLICK
On any job posting, whether it's Indeed, Reed, Totaljobs, Monster, Glassdoor, CharityJob or a company's own careers page, click the Job Tracker+ button (or press Alt+Shift+J). A panel opens on the page with the title, company, location, salary, work mode and the full job description filled in. It works on search pages and job pop-ups too, where it reads the job you have open. If anything is missing, click 🎯 and point at it on the page. Check the details and save.

BRING IN YOUR LINKEDIN JOBS
Open LinkedIn's Job tracker (My Jobs) and click "Read all pages". Your saved, applied, interview and archived jobs are added to the tracker with LinkedIn's status (Applied, Application viewed, Not moving forward…). Pages you browse normally are picked up too, and changes you make on LinkedIn update the tracker.

ONE TRACKER FOR EVERYTHING
• A board with Saved, Applied, Interviewing, Offer and Closed columns: drag a job to move it on.
• A list view with stage tabs. Filter by site and date. Sort any way you like.
• Search everything, including the job descriptions you saved.
• Set each job's stage: Saved, Applied, Interviewing, Offer, Rejected, Ghosted and more.
• Keep the recruiter's name, your notes, the salary and the cover letter you sent.
• Set a follow-up date. Jobs to chase are flagged when the day comes.
• Keep a copy of the job description, so you still have it after the post is taken down.
• Duplicate check: it tells you when you've already saved a job, even from another site, and offers to merge them.

SEE WHAT'S WORKING
Insights show applications per week, your response and interview rates, the path from application to offer, and which job sites actually get you interviews. Interviews keep counting even if the job later ends in a rejection.

PRIVATE BY DESIGN
• No account, no sign-up.
• Everything is stored in your own browser. No servers, no analytics, no tracking. The extension makes no network requests at all.
• It reads a job page only when you click its button. It never reads email, chat or document sites (Gmail, Outlook, Slack, Google Docs…) on its own; there you get a "Scan this page" button instead. On LinkedIn, it reads only your own My Jobs pages.
• Back up to a file, restore, or export to CSV (Excel, Google Sheets) whenever you like.

Job Tracker+ is an independent tool and is not affiliated with or endorsed by LinkedIn, Indeed, Reed, Totaljobs, Monster or any other job site.
```

**Category**: `Workflow & Planning` (under Productivity). Alternative: `Tools`.

**Language**: English (United Kingdom). The copy uses UK spelling; if you target the US too, English (United States) also works.

**Graphic assets**
- Store icon: `images/store-icon-128.png`
- Screenshots, in this order:
  1. `screenshot-1-tracker.png`
  2. `screenshot-2-add-from-any-site.png`
  3. `screenshot-3-whats-working.png`
  4. `screenshot-4-every-detail.png`
  5. `screenshot-5-private.png`
- Small promo tile: `images/promo-small-440x280.png`
- Marquee promo tile: `images/promo-marquee-1400x560.png`
- Promo video: none (optional)

**Additional fields**
- Official URL: leave empty unless you have a verified website.
- Homepage URL: https://github.com/thesamrostami/job-tracker-plus
- Support URL: leave empty. Users then ask questions on the listing's built-in **Support** tab, which you answer from the developer dashboard; no email is shown.
- Mature content: No.

All companies, people and numbers in the screenshots are fictional demo data. The screenshots show the real extension UI.

---

## 4. Privacy practices tab

### Single purpose
```
Job Tracker+ lets job seekers keep a private list of the jobs they apply for, on any job site, and track each application's progress (stage, dates, contacts, follow-ups and notes).
```

### Permission justifications

**storage**
```
Saves the user's tracked jobs and notes in chrome.storage.local on their own device. This is the extension's only data store; nothing is sent anywhere.
```

**unlimitedStorage**
```
Users can save a copy of each job description so they still have it after the posting is removed. With hundreds of applications this can exceed the default 10 MB local storage limit. The data stays on the user's device.
```

**activeTab**
```
When the user clicks the toolbar button (or presses the keyboard shortcut) on a job posting, the extension reads that one tab to pre-fill the job's title, company, location, salary and description. It has no access to any tab the user hasn't clicked on, and needs no broad host permissions.
```

**scripting**
```
Used together with activeTab: after the user clicks the toolbar button, chrome.scripting.executeScript runs files bundled in the extension in the current tab. reader.js reads the job details (schema.org JobPosting data, the job's heading, company, salary and description, or text the user selected), in the tab's frames the extension may access, because career sites often embed the job from a hiring system. panel.js (with shared.js) shows the "Add job" form on the page, in its own shadow DOM, so the user can check the details and point at the page to fix a field. Nothing on the site itself is changed. On email, chat and document sites the reader doesn't run until the user clicks "Scan this page". No remote code is used.
```

**contextMenus**
```
Adds two items to the right-click menu of the extension's own toolbar button: "Open tracker" and "Add a job by hand". The toolbar button's left click is used for adding the job on the current page, so these menu items are how users open the tracker page or add a job without a page. No menu items are added to web pages.
```

**Host permission** (from the content script on `https://www.linkedin.com/*`)
```
The content script runs only on linkedin.com. On the user's own "My Jobs" / "Job tracker" pages (saved, applied, interview and archived jobs) it reads the job list the user is viewing, so the user can import their LinkedIn jobs into the tracker. It adds a small button and panel to the page. It sends nothing off the device.
```

### Remote code
```
No, I am not using remote code.
```
(Justification if asked: all JavaScript is included in the package. The extension-page Content Security Policy sets `connect-src 'none'`, so the extension's pages can't make network requests at all.)

### Data usage: what user data do you plan to collect?

**Tick none of the boxes.** The developer collects nothing: there are no servers, no accounts and no network requests (the extension pages' Content Security Policy is `connect-src 'none'`). What a user saves, they keep for themselves in their own browser.

Google's [User Data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq) still asks extensions to *disclose* how they handle data even when it stays on the device. That's what the privacy policy does: it lists exactly what is stored locally and when pages are read.

If a reviewer disagrees, they'll say so in the review email. The fallback is to tick **Personally identifiable information** (contact names a user may type in) and **Website content** (the job postings it reads), and resubmit.

### Certifications (tick all three)
- [x] I do not sell or transfer user data to third parties, outside of the approved use cases.
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes.

All three are true: the data never leaves the user's computer.

### Privacy policy URL
https://thesamrostami.github.io/job-tracker-plus/publish/privacy-policy.html (GitHub Pages, see step 5)

---

## 5. Hosting the privacy policy

The store needs a public web address for it. Free options:
- **GitHub Pages**: create a public repo, add `privacy-policy.html`, and turn on Pages under Settings > Pages. The URL looks like `https://<username>.github.io/<repo>/privacy-policy.html`.
- **Google Sites** or a public **Google Doc** (File > Share > Publish to web): paste the text in.

---

## 6. Distribution tab
- Visibility: **Public**. Or **Unlisted** if you want to share it with a few people first; only people with the link can install it.
- Regions: all regions.
- Pricing: free.

---

## 7. Test instructions for the reviewer (Distribution / "Test instructions" field)
```
No account or login is needed for the main features.
1. Open any public job posting, for example a job on boards.greenhouse.io, jobs.lever.co, uk.indeed.com or reed.co.uk.
2. Click the Job Tracker+ toolbar button (or press Alt+Shift+J). A panel opens on the page, pre-filled from the job. Click "Save job".
3. Click "View in tracker" (or right-click the toolbar button > "Open tracker") to see the tracker page: Board, List and Insights views; click a job to open its details. Backup, Restore and CSV export are in the ⋯ menu.
4. On a page that isn't a job posting (for example a news article or Gmail), the panel shows a "Scan this page" button and reads nothing until it's clicked.
5. Optional (needs a LinkedIn account): open https://www.linkedin.com/jobs-tracker/, click the "Job Tracker+" button at the bottom right, then "Read all pages".
The extension makes no network requests; all data is stored in chrome.storage.local.
```

---

## 8. After you submit

- Reviews usually take a few days. Extensions with host permissions (here, linkedin.com) can take longer.
- If it's rejected, the email names the policy. The usual causes are a permission justification the reviewer didn't find convincing (make it more specific) or an undeclared data type.
- Once it's live, copy the store link into the posts in `MARKETING.md`.

---

## Things to be aware of

- **LinkedIn's terms.** LinkedIn's User Agreement prohibits scraping and automated access. Job Tracker+ reads only the user's own My Jobs pages, and "Read all pages" clicks through them slowly, like a person would. Even so, it's automation on LinkedIn, and there's a small risk: LinkedIn could restrict an account that uses it heavily, or send a takedown request to the Chrome Web Store. Keeping the LinkedIn import as a secondary feature, as the listing does now, and never implying LinkedIn endorses it lowers that risk. The rest of the extension (adding jobs from any site) doesn't depend on LinkedIn at all.
- **Trademarks.** Naming job sites in the description to say it works with them is fine. Don't use their logos in the icon or images. "LinkedIn" has also been removed from the extension's name, which Google would have flagged.
- **Name clash.** There may already be store items called "Job Tracker" or similar. If the dashboard warns you about a duplicate name, you can use something like "Job Tracker+ – Application Tracker". To keep the same name everywhere, change `"name"` in `manifest.json`.

---

## Privacy: questions and answers

Use these for the store's FAQ, a support page, or replies to users and reviewers.

**What data does Job Tracker+ store?**
Only what you save in it: job titles, companies, locations, job links, salaries, work mode, job type, the stage of each application and its history, dates, whether you had an interview, the cover letter you used, contact names you type in, follow-up dates, notes and saved job descriptions. For LinkedIn jobs it also stores LinkedIn's status text (e.g. "Applied 2w ago · Application viewed"). It also remembers a few settings, such as which view you last used.

**Where is it stored?**
In your own Chrome profile on your computer (`chrome.storage.local`). It doesn't sync to other devices or your Google account.

**Is any data sent to you (the developer) or anyone else?**
No. The extension makes no network requests at all: no servers, no analytics, no crash reporting, no ads, no tracking pixels. Its security policy (`connect-src 'none'`) blocks its pages from contacting the internet at all. The developer never sees your data.

**Does it read the websites I visit?**
No. It reads a web page only when you click its toolbar button (or press the shortcut) on that page, and only that page, at that moment. Chrome enforces this through the `activeTab` permission. On email, chat and document sites (Gmail, Outlook, Slack, Google Docs and similar) it doesn't read even then until you click "Scan this page". The one exception is LinkedIn: on linkedin.com it reads the job list on your own My Jobs pages so it can import your saved and applied jobs. It doesn't read your messages, feed, profile or connections.

**Does it need my LinkedIn (or any other) password?**
No. It never sees or stores passwords or login details. It works with the pages you already have open.

**Does it act on LinkedIn for me?**
Only when you click "Read all pages": it clicks LinkedIn's "Next" button on your My Jobs list, slowly, to read each page. You can stop it any time. It never applies to jobs, sends messages or changes anything on your account.

**Why does it ask for "unlimited storage"?**
Saved job descriptions can add up. With many applications they can go past Chrome's default 10 MB limit. The data still stays on your computer.

**How do I delete my data?**
In the tracker, open the ⋯ menu and choose **Delete all data…** to delete everything, or open a job and click **Delete** to remove one. Uninstalling the extension also deletes all its data. Tip: click **Backup** first if you might want it back.

**Can I get my data out?**
Yes. In the tracker's ⋯ menu, **Export shown jobs (CSV)** gives you a spreadsheet (Excel, Google Sheets), and **Back up everything** saves everything to a file you can restore later, including on another computer.

**What happens to backup and CSV files?**
They're normal downloads saved on your computer, where you decide. The extension doesn't upload them anywhere. They contain your job data, so keep them somewhere private.

**Is my data encrypted?**
It's stored like other Chrome extension data in your Chrome profile, protected by your computer account. It isn't separately encrypted. Anyone with access to your unlocked computer and Chrome profile could see it, just like your browsing history.

**Is it safe to use at work?**
It stores only what you enter, on the computer you use it on. If you use a shared or work-managed computer, your employer's IT may be able to access browser data, as with anything else in Chrome.

**Does it use cookies or track me across sites?**
No.

**Is it for children?**
No. It's a tool for job seekers and isn't directed at children under 13.

**Does it comply with GDPR / UK GDPR?**
The developer doesn't collect, receive or process any of your personal data. Everything stays on your device, under your control. If you type other people's details (e.g. a recruiter's email), that stays on your device too.

**Will this ever change?**
If a future version needed to send data anywhere (for example, optional sync), it would be opt-in, explained first, and this policy would be updated before release. Chrome would also ask you to approve any new permissions.

**Who do I contact with questions?**
Use the Support tab on the Job Tracker+ page in the Chrome Web Store.
