# Job Tracker+

A free, open-source Chrome extension to keep track of every job you apply for, wherever you apply: LinkedIn, Indeed, Reed, Totaljobs, CharityJob, company career pages, recruiters and referrals.

Save any job in one click, move it along a board from Saved to Offer, and see which job sites actually get you interviews. Everything stays in your browser: no account, no servers, no tracking.

![The tracker board](publish/images/screenshot-1-tracker.png)

| Save any job in one click | See what's working |
|---|---|
| ![The Add job panel on a job page](publish/images/screenshot-2-add-from-any-site.png) | ![Insights](publish/images/screenshot-3-whats-working.png) |
| **Every detail in one place** | **Private by design** |
| ![The job details drawer](publish/images/screenshot-4-every-detail.png) | ![Privacy](publish/images/screenshot-5-private.png) |

[Privacy policy](https://thesamrostami.github.io/job-tracker-plus/publish/privacy-policy.html) · MIT licence

## Privacy
- `storage` / `unlimitedStorage`: your data, kept in Chrome's local storage on your computer. "Unlimited" only so saved job descriptions don't hit the 10 MB cap.
- `activeTab` + `scripting`: when **you click** the toolbar button, it reads the job on the tab you're looking at and shows the panel there. It can't see any other site, or that site at any other time.
- `contextMenus`: the "Open tracker" item when you right-click the toolbar button.
- On LinkedIn it reads the My Jobs pages you open.
- No network calls in the code. No servers, no analytics. CSV export and backups are normal downloads.

## Install from source
1. Download this repository (Code > Download ZIP) and unzip it.
2. Open `chrome://extensions` and turn on Developer mode.
3. Click "Load unpacked" and pick the unzipped folder (the one with `manifest.json`).
   Updating an earlier copy? Click its reload icon instead. Your jobs, stages and notes carry over.
4. Pin it: puzzle icon in Chrome's toolbar, then the pin next to Job Tracker+.

## Add a job from any site
1. Open the job posting (or the "thanks for applying" page).
2. Click the **Job Tracker+** toolbar button, or press **Alt+Shift+J**. A panel opens on the right of the page.
3. Check the details. Fields marked **check this** were worked out from the page layout.
4. Something wrong or missing? Click **🎯** next to the field, then click the right text on the page.
   **↑** grabs a bigger area (handy for the whole description), **↓** a smaller one, **Esc** cancels.
   Or select text on the page first and click 🎯 to use exactly that.
5. **Save job** (Ctrl+Enter).

- It fills in by itself only when the page looks like a job posting. Elsewhere you get a **Scan this page** button.
- Email, chat, document and social sites (Gmail, Outlook, Google Docs, Slack, Teams, WhatsApp…) are never read unless you click **Scan this page**. The list is `NO_AUTO_SCAN` in background.js.
- **↻** in the panel scans the page again.
- Works on job pages, on search pages with a list and the open job beside it, and on job pop-ups (Reed, Indeed, Glassdoor, CV-Library, LinkedIn, CharityJob…).
- On sites that change job without reloading, the panel notices and offers to read the new one.
- Already in your tracker? It says so and saving updates it. Looks like one you have from another site (same title and company)? You can merge them.

## LinkedIn import
1. Go to LinkedIn > My Jobs. Click the **Job Tracker+** button at the bottom right.
2. Go to page 1 of a tab (Saved, Applied, In progress, Archived) and click **Read all pages**.
3. Pages you open normally are saved in the background too.
4. Changes on LinkedIn reach the tracker when you open the tab the job is now in. When you open a tab that fits on one page (such as Interview), or read every page of a tab, jobs that are no longer there get a **Moved on LinkedIn** label until you open the tab they moved to (usually Archived).
5. If you set a stage in the tracker and LinkedIn later changes it, the newer change wins.
6. Interviews count for good: a job that was ever at Interviewing still counts as an interview after a rejection. In a job's details, **I had an interview for this job** lets you add or remove one by hand.

## The tracker
Right-click the toolbar button > **Open tracker**, or use "Open tracker" in the panel.
- **Board**: drag jobs between Saved, Applied, Interviewing, Offer and Closed.
- **List**: sortable table with stage tabs; click a stage pill to change it.
- **Insights**: applications per week, response and interview rates, the path from application to offer, and what's working per site.
- Click any job for its drawer: every field, the saved description and the stage history. Edits save as you type.
- Deleting a job or changing its stage can be undone from the message at the bottom.
- Filters: site, date range, follow-ups due. Search also looks inside saved descriptions.
- Shortcuts: `/` search, `n` new job, `b` / `l` / `i` switch view, `Esc` close.
- **⋯ menu**: export the shown jobs as CSV, back up everything, restore a backup, delete all data.

## How the reader works (reader.js)
Each field comes from the most reliable place that has it:
1. Site rules for well-known job sites (LinkedIn, Indeed, Glassdoor, Reed, Totaljobs/StepStone, CV-Library, Monster, Workday, NHS Jobs, Greenhouse, Lever, SmartRecruiters, Workable, Ashby).
2. The schema.org JobPosting data most sites publish for Google.
3. Labelled fields on the page: "Location: London", `<dt>/<dd>`, tables, and values marked with an icon (📍 location, £ salary).
4. The page itself: the job's heading (scored by size, position and match with the tab title), nearby company/location/salary, and the main block of text.
5. The tab title ("Product Designer - Acme | Site").

If a site keeps coming out wrong, add a rule for it to `SITES` in reader.js.

## Files
- `manifest.json`: v1.0.0, Manifest V3
- `background.js`: toolbar button, reads the page, opens the panel or tracker
- `reader.js`: reads the job from the page
- `panel.js`: the on-page "Add job" panel and 🎯 picker
- `shared.js`: data, storage and helpers used everywhere
- `dashboard.html`, `dashboard.js`, `tracker.css`: the tracker
- `linkedin.js`, `guard.js`: LinkedIn My Jobs importer and its keyboard guard
- `publish/`: Chrome Web Store kit: store images, privacy policy, listing text (`PUBLISHING.md`), and in `publish/src/` the end-to-end test and screenshot scripts

## Licence
MIT. See [LICENSE](LICENSE).
