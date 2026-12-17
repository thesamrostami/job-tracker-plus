# Design sources

- `icon.svg`: main icon (48 and 128 px, store icon)
- `icon-small.svg`: simplified icon for 16 and 32 px
- `demo-job-page.html`: fictional job posting used in screenshot 2
- `capture.js`: loads the extension with demo data, runs an end-to-end check (15 tests: reading a job page, saving, the "Scan this page" screen, board, list, insights, drawer, undo, autosave, search) and captures the UI into `shots/`. It exits with an error if any check fails.
- `compose.js`: builds the store images in `../images` from `frames/*.html` and `shots/`
- `render-icons.js`: renders `../../icons/*.png` and `../images/store-icon-128.png`

To rebuild, you need Node.js, `npm i playwright-core`, and Playwright's Chromium (`npx playwright install chromium`). Branded Google Chrome no longer loads unpacked extensions from the command line, so point `CHROME` at Playwright's Chromium (for example `%LOCALAPPDATA%\ms-playwright\chromium-1255\chrome-win64\chrome.exe`):

```
set CHROME=path\to\chrome.exe
node render-icons.js
node capture.js
node compose.js
```

Then flatten the images to 24-bit PNG (no transparency) before uploading. For example, with Python and Pillow:
`python -c "from PIL import Image;import glob;[Image.open(f).convert('RGB').save(f) for f in glob.glob('../images/*.png') if 'icon' not in f]"`
