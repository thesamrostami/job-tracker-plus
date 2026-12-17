// Job Tracker+ page reader. Reads the job you're looking at on the current page.
// Injected only when you click the toolbar button (chrome.scripting + activeTab), in every frame.
// Self-contained; the value of the last line is the result handed back to the extension.
//
// Each field is taken from the most reliable place that has it:
//   1. site rules for well-known job sites (they know where that site puts the open job)
//   2. schema.org JobPosting data (what most job boards and hiring systems publish for Google)
//   3. labelled fields on the page ("Location: London", "Salary  £40,000", <dt>/<dd>, tables)
//   4. the page itself: the job's heading, nearby company/location/salary, the main block of text
//   5. the tab title ("Product Designer - Acme | Site")
// out.from says where each field came from, so the panel can flag guesses for you to check.
globalThis.__jtpRead = function readJob() {
  'use strict';
  const MAX_DESC = 40000;
  const host = location.hostname.toLowerCase();

  // ---------- helpers ----------
  const clean = (s) => String(s || '').replace(/[​‌‍﻿]/g, '').replace(/[\s ]+/g, ' ').trim();
  const firstLine = (s) => clean(String(s || '').split('\n').map((l) => l.trim()).filter(Boolean)[0]);
  const norm = (s) => clean(s).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  const $$ = (sel, root = document) => { try { return [...root.querySelectorAll(sel)]; } catch { return []; } };
  const meta = (k) => clean((document.querySelector(`meta[property="${k}"], meta[name="${k}"]`) || {}).content);
  const visible = (el) => {
    if (!el || !el.getClientRects().length) return false;
    if (el.checkVisibility) return el.checkVisibility({ visibilityProperty: true, opacityProperty: false });
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  const textOf = (el) => (el ? (el.innerText || el.textContent || '') : '');
  const lines = (s) => String(s || '').split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();

  // Readable text of a block, with bullets for list items and blank lines between paragraphs.
  const SKIP_TAG = /^(SCRIPT|STYLE|NOSCRIPT|SVG|BUTTON|SELECT|TEXTAREA|INPUT|IFRAME|TEMPLATE|IMG|VIDEO|CANVAS|FORM)$/;
  const BLOCK_TAG = /^(P|DIV|SECTION|ARTICLE|UL|OL|H[1-6]|TR|TABLE|HR|HEADER|FOOTER|DL|DT|DD|BLOCKQUOTE|PRE|MAIN|ASIDE)$/;
  function richText(el, checkVis = true) {
    const out = [];
    const walk = (n) => {
      if (n.nodeType === 3) { out.push(n.textContent.replace(/\s+/g, ' ')); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (SKIP_TAG.test(tag) || n.hidden || n.getAttribute('aria-hidden') === 'true') return;
      if (checkVis && n.checkVisibility && !n.checkVisibility({ visibilityProperty: true })) return;
      if (tag === 'BR') { out.push('\n'); return; }
      const block = BLOCK_TAG.test(tag);
      if (tag === 'LI') out.push('\n• ');
      else if (block) out.push(/^(H\d|P|UL|OL)$/.test(tag) ? '\n\n' : '\n');
      for (const c of n.childNodes) walk(c);
      if (block || tag === 'LI') out.push(/^(H\d|P|UL|OL)$/.test(tag) ? '\n\n' : '\n');
    };
    walk(el);
    return lines(out.join('').replace(/•\s*\n+\s*/g, '• ')).split('\n').filter((l) => l !== '•').join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function htmlToText(html) {
    let s = String(html || '');
    if (!/<[a-z][\s\S]*>|&lt;[a-z]/i.test(s)) return lines(s);
    // stored escaped in some feeds: decode once, then parse (DOMParser never runs or loads anything)
    if (!/<[a-z]/i.test(s)) s = new DOMParser().parseFromString(s, 'text/html').body.textContent || '';
    return richText(new DOMParser().parseFromString(s, 'text/html').body, false);
  }

  // A job card in a results list, not the job that's open.
  const CARD = '[class*="JobCard" i],[class*="job-card" i],[class*="jobcard" i],[data-testid*="job-card" i],[data-testid*="jobcard" i],' +
    '[class*="job_seen_beacon"],[class*="jobs-search-results__list-item"],[class*="SearchResult" i],[class*="search-result" i],' +
    '[class*="similar-job" i],[class*="SimilarJob" i],[class*="related-job" i],[class*="recommended" i]';
  const inCard = (el, root) => {
    const c = el.closest(CARD);
    return !!c && (!root || root === document || (root.contains(c) && !c.contains(root)));
  };
  const CHROME = 'nav,footer,[role="navigation"],[role="contentinfo"],[role="banner"] nav,[class*="cookie" i],[id*="cookie" i],[class*="consent" i],[class*="breadcrumb" i]';
  const inChrome = (el) => !!el.closest(CHROME);
  const inForm = (el) => !!el.closest('form,[role="search"],[role="combobox"],[role="listbox"],select,button[aria-haspopup],[class*="filter" i]') || !!el.querySelector('input,select,textarea');

  // Headings that are page furniture, not a job title.
  const NOT_TITLE = /^\d[\d,.]*\+?\s.*\bjobs?\b|\bjobs?\s+(in|near|at|found|matching|for|like)\b|\bresults?\b|^(search|sign in|log in|login|register|sign up|cookies?|cookie settings|menu|filters?|job type|pay|salary|location|locations|employment type|full job description|job description|description|about( us| the (company|job|role))?|overview|benefits|similar jobs|recommended( jobs)?|jobs you may like|people also viewed|apply|apply now|share|save|saved|session expired|careers?|jobs|open positions|current (openings|vacancies)|job details|details|requirements|responsibilities|qualifications|summary|skills|company|meet the team|home|welcome)$/i;
  const okTitle = (t) => t.length >= 3 && t.length <= 150 && !NOT_TITLE.test(t) && /[a-z]/i.test(t);
  const JOB_WORDS = /\b(engineer|developer|manager|designer|analyst|scientist|officer|assistant|coordinator|co-ordinator|consultant|specialist|lead|head|director|architect|administrator|technician|executive|associate|intern|graduate|apprentice|nurse|teacher|lecturer|accountant|advis[oe]r|operative|driver|representative|agent|supervisor|researcher|writer|editor|marketing|sales|product|data|software|support|owner|partner|recruiter|chef|worker|clerk|planner|surveyor|controller|buyer|tester|qa|programmer|vp|president|intern|trainee|practitioner|therapist|pharmacist|doctor|solicitor|paralegal|receptionist|cleaner|carer|operator|mechanic|electrician)s?\b/i;

  const looksLikePay = (t) => /[£$€₹¥]\s?\d|\b(GBP|USD|EUR|CAD|AUD)\s?\d|\d\s?[kK]\b.*\b(year|annum|yr|pa)\b|\b\d{2,3}[,.]?\d{3}\b.*\b(year|annum|pa|p\.a\.|hour|day|month)\b|\bper (hour|day|annum|year|month|week)\b|^competitive|^negotiable|depending on experience|\bDOE\b|^band \d|\bnhs (afc )?band\b/i.test(t);
  const PAY_RE = /(?:(?:up to|from|starting at|salary:?)\s+)?(?:[£$€]|GBP\s?|USD\s?|EUR\s?)\d[\d,.]*\s?[kKmM]?(?:\s*(?:-|–|—|to)\s*(?:[£$€]|GBP\s?|USD\s?|EUR\s?)?\d[\d,.]*\s?[kKmM]?)?(?:\s*(?:per|a|an|\/|p\.?)\s*(?:year|annum|yr|hour|hr|day|month|week|a\.?)\b)?(?:\s*(?:\+|plus)\s*(?:benefits|bonus|equity|car)[a-z ]{0,20})?/i;
  // Pay that's really a company fact ("£2bn turnover") is skipped.
  const payIn = (s) => {
    const re = new RegExp(PAY_RE.source, 'gi');
    let m;
    while ((m = re.exec(s))) {
      const after = s.slice(m.index + m[0].length, m.index + m[0].length + 30).toLowerCase();
      if (/\d\s?[mb]n?\b/i.test(m[0]) || /^\s*(billion|million|bn|turnover|revenue|funding|investment|raised|series)/.test(after)) continue;
      if (/\d/.test(m[0])) return clean(m[0]);
    }
    return '';
  };

  function workModeFrom(s) {
    s = String(s || '').toLowerCase();
    if (/\bhybrid\b/.test(s)) return 'Hybrid';
    if (/\b(fully remote|remote[- ]first|100% remote|remote|work from home|wfh|telecommute)\b/.test(s)) return 'Remote';
    if (/\b(on-?site|in[- ]office|in[- ]person|office[- ]based)\b/.test(s)) return 'On-site';
    return '';
  }
  function jobTypeFrom(s) {
    s = String(s || '').toLowerCase();
    if (/\b(internship|intern|placement year|work placement)\b/.test(s)) return 'Internship';
    if (/\b(contract(or)?|fixed[- ]term|freelance|ftc|outside ir35|inside ir35|day rate)\b/.test(s)) return 'Contract';
    if (/\b(temporary|temp|seasonal)\b/.test(s)) return 'Temporary';
    if (/\bpart[- ]time\b/.test(s)) return 'Part-time';
    if (/\bpermanent\b/.test(s)) return 'Permanent';
    if (/\bfull[- ]time\b/.test(s)) return 'Full-time';
    return '';
  }

  // ---------- 1. structured data (JSON-LD and microdata) ----------
  const SYM = { GBP: '£', USD: '$', EUR: '€', AUD: 'A$', CAD: 'C$', INR: '₹', JPY: '¥', CHF: 'CHF ', NZD: 'NZ$', SGD: 'S$' };
  const UNIT = { HOUR: 'per hour', DAY: 'per day', WEEK: 'per week', MONTH: 'per month', YEAR: 'per year' };
  function salaryFrom(bs) {
    if (!bs) return '';
    bs = [].concat(bs)[0];
    if (typeof bs !== 'object') return clean(bs);
    const cur = bs.currency || (bs.value && bs.value.currency) || '';
    const pre = SYM[cur] || (cur ? cur + ' ' : '');
    const n = (x) => (isFinite(Number(x)) ? pre + Number(x).toLocaleString('en-GB') : clean(x));
    const v = bs.value ?? bs;
    let s = '';
    if (typeof v === 'object') {
      const lo = Number(v.minValue) || null, hi = Number(v.maxValue) || null;
      if (lo && hi && lo !== hi) s = `${n(lo)} – ${n(hi)}`;
      else if (v.value != null && Number(v.value)) s = n(v.value);
      else if (lo || hi) s = n(lo || hi);
    } else if (clean(v)) s = n(v);
    const unit = UNIT[String((typeof v === 'object' && v.unitText) || bs.unitText || '').toUpperCase()];
    return s && unit ? `${s} ${unit}` : s;
  }
  const TYPE_MAP = { FULL_TIME: 'Full-time', PART_TIME: 'Part-time', CONTRACTOR: 'Contract', TEMPORARY: 'Temporary', INTERN: 'Internship', PER_DIEM: 'Temporary', VOLUNTEER: '', OTHER: '' };
  function placeText(l) {
    const a = (l && l.address) || l;
    if (!a) return '';
    if (typeof a === 'string') return clean(a);
    const country = a.addressCountry && typeof a.addressCountry === 'object' ? a.addressCountry.name : a.addressCountry;
    return [a.addressLocality, a.addressRegion, country].filter((x) => typeof x === 'string' && x.trim()).map(clean)
      .filter((x, i, arr) => arr.indexOf(x) === i).join(', ');
  }
  function structured() {
    const found = [];
    const walk = (n, depth = 0) => {
      if (!n || typeof n !== 'object' || depth > 6) return;
      if (Array.isArray(n)) { n.forEach((x) => walk(x, depth + 1)); return; }
      if ([].concat(n['@type'] || []).some((t) => /JobPosting/i.test(t))) found.push(n);
      for (const k of ['@graph', 'mainEntity', 'itemListElement', 'item']) if (n[k]) walk(n[k], depth + 1);
    };
    $$('script[type="application/ld+json"]').forEach((s) => {
      try { walk(JSON.parse(s.textContent)); } catch {
        try { walk(JSON.parse(s.textContent.replace(/[\u0000-\u001f]+/g, ' '))); } catch { /* ignore */ }
      }
    });
    const out = found.map((jp) => {
      const org = jp.hiringOrganization;
      const locs = [].concat(jp.jobLocation || []).map(placeText).filter(Boolean);
      const remote = /TELECOMMUTE/i.test(JSON.stringify(jp.jobLocationType || '')) || /remote/i.test(JSON.stringify(jp.applicantLocationRequirements || ''));
      return {
        title: clean(jp.title || jp.name),
        company: clean(typeof org === 'string' ? org : org && org.name),
        location: [...new Set(locs)].slice(0, 3).join(' / ') + (locs.length > 3 ? ` +${locs.length - 3}` : ''),
        workMode: remote ? (locs.length ? '' : 'Remote') : '',
        remote,
        jobType: [].concat(jp.employmentType || []).map((t) => TYPE_MAP[String(t).toUpperCase().replace(/[- ]/g, '_')] ?? jobTypeFrom(t)).find(Boolean) || '',
        salary: salaryFrom(jp.baseSalary || jp.estimatedSalary),
        description: htmlToText(jp.description),
        url: typeof jp.url === 'string' ? jp.url : '',
      };
    });
    // microdata (itemprop) versions
    $$('[itemtype*="schema.org/JobPosting" i]').forEach((el) => {
      const ip = (p) => el.querySelector(`[itemprop="${p}"]`);
      const t = ip('title');
      if (!t) return;
      const org = el.querySelector('[itemprop="hiringOrganization"]');
      const orgName = org && (org.querySelector('[itemprop="name"]') || org);
      const loc = ip('jobLocation');
      const d = ip('description');
      out.push({
        title: clean(textOf(t) || t.getAttribute('content')),
        company: clean(orgName && (orgName.getAttribute('content') || textOf(orgName))),
        location: clean(loc && (loc.getAttribute('content') || textOf(loc))).slice(0, 120),
        workMode: '',
        jobType: jobTypeFrom(textOf(ip('employmentType'))),
        salary: clean(textOf(ip('baseSalary'))).slice(0, 120),
        description: d ? richText(d) : '',
        url: '',
      });
    });
    return out.filter((j) => j.title);
  }

  // ---------- 2. site rules ----------
  const param = (k) => new URLSearchParams(location.search).get(k);
  const SITES = [
    {
      name: 'LinkedIn', match: /(^|\.)linkedin\.com$/,
      root: '.jobs-search__job-details--container, .jobs-search__job-details, .jobs-details, .job-view-layout, .scaffold-layout__detail, .top-card-layout, main',
      title: ['.job-details-jobs-unified-top-card__job-title', '.jobs-unified-top-card__job-title', '.top-card-layout__title', '.t-24.t-bold', 'h1'],
      company: ['.job-details-jobs-unified-top-card__company-name', '.jobs-unified-top-card__company-name', '.topcard__org-name-link', '.top-card-layout__second-subline a', 'a[href*="/company/"]'],
      location: ['.job-details-jobs-unified-top-card__tertiary-description-container .tvm__text', '.job-details-jobs-unified-top-card__primary-description-container .tvm__text',
        '.jobs-unified-top-card__bullet', '.topcard__flavor--bullet'],
      salary: ['.job-details-fit-level-preferences', '.job-details-preferences-and-skills__pill', '.job-details-jobs-unified-top-card__job-insight', '.salary', '.compensation__salary'],
      header: ['.job-details-jobs-unified-top-card__container--two-pane', '.job-details-jobs-unified-top-card__container', '.job-details-fit-level-preferences', '.jobs-unified-top-card', '.top-card-layout'],
      description: ['#job-details', '.jobs-description__content', '.jobs-box__html-content', '.description__text', '.show-more-less-html__markup'],
      url: () => { const id = param('currentJobId') || (location.pathname.match(/\/jobs\/view\/(?:[^/]*?-)?(\d{6,})/) || [])[1]; return id ? `https://www.linkedin.com/jobs/view/${id}/` : ''; },
    },
    {
      name: 'Indeed', match: /(^|\.)indeed\./,
      root: '#jobsearch-ViewjobPaneWrapper, .jobsearch-RightPane, [class*="RightPane"], .jobsearch-ViewJobLayout, #viewJobSSRRoot, main',
      title: ['[data-testid="vj-job-title"]', '[data-testid="jobsearch-JobInfoHeader-title"]', 'h1.jobsearch-JobInfoHeader-title', '[data-testid="vj-job-title-compact"]', 'h2.jobsearch-JobInfoHeader-title'],
      company: ['[data-testid="inlineHeader-companyName"]', '[data-testid="company-info-metadata"] a', '[data-company-name]', 'a[href*="/cmp/"]'],
      location: ['[data-testid="inlineHeader-companyLocation"]', '[data-testid="job-location"]', '[data-testid="jobsearch-JobInfoHeader-companyLocation"]',
        () => {
          // "Company · 3.9" on the first row, "London EC1Y 8AF • Hybrid work" on the second
          let m = document.querySelector('[data-testid="company-info-metadata"]');
          while (m && m.children.length === 1) m = m.children[0];
          const rows = m ? [...m.children] : [];
          return rows[1] ? firstLine(textOf(rows[1].firstElementChild || rows[1])) : '';
        }],
      salary: ['#salaryInfoAndJobType', '[data-testid="jobsearch-OtherJobDetailsContainer"] [data-testid*="salary" i]', '[data-testid*="salary" i]', '[aria-label="Pay"]'],
      header: ['.jobsearch-JobInfoHeader-title-container', '[data-testid="jobsearch-JobInfoHeader-title"]', '#salaryInfoAndJobType', '[data-testid="jobsearch-OtherJobDetailsContainer"]', '#jobDetailsSection', '[aria-label="Job type"]'],
      description: ['#jobDescriptionText', '[data-testid="jobsearch-JobComponent-description"]'],
      url: (title) => {
        const jk = param('vjk') || param('jk');
        if (jk) return `${location.origin}/viewjob?jk=${encodeURIComponent(jk)}`;
        const card = $$('a[data-jk]').find((a) => clean(textOf(a)) === title);
        return card ? `${location.origin}/viewjob?jk=${encodeURIComponent(card.dataset.jk)}` : '';
      },
    },
    {
      name: 'Glassdoor', match: /(^|\.)glassdoor\./,
      root: '[class*="JobDetails_jobDetailsContainer"], [data-test="job-details"], [class*="TwoColumnLayout_columnRight"], main',
      title: ['[class*="JobDetails_jobDetailsHeader"] h1', '[class*="JobDetails"] h1', '[data-test="job-title"]', 'h1'],
      company: ['[class*="EmployerProfile_employerNameHeading"]', '[class*="EmployerProfile_employerName"]', '[class*="EmployerProfile_compactEmployerName"]', '[data-test="employer-name"]'],
      location: ['[data-test="location"]', '[class*="JobDetails_location"]'],
      salary: ['[class*="SalaryEstimate_salaryRange"]', '[data-test="detailSalary"]'],
      header: ['[class*="JobDetails_jobDetailsHeader"]'],
      description: ['[class*="JobDetails_jobDescription"]', '[class*="jobDescriptionContent"]'],
      url: () => { const jl = param('jl') || param('jobListingId'); return jl ? `${location.origin}/job-listing/j?jl=${encodeURIComponent(jl)}` : ''; },
    },
    {
      name: 'CV-Library', match: /(^|\.)cv-library\./,
      root: '[class*="JobDetailPane_detailPaneContainer"], [class*="JobView_"], main',
      title: ['[class*="JobView_jobTitle"]', 'h1.job__title', 'h1'],
      company: ['[class*="JobView_companyTitle"]', '[class*="job__company"]', 'a[href*="/list-jobs/"]'],
      location: ['[class*="JobView_location"]', '[class*="job__location"]', '[data-qa*="location"]'],
      salary: ['[class*="JobView_salary"]', '[class*="job__salary"]', '[data-qa*="salary"]'],
      description: ['[class*="JobView_jobDescription"]', '[class*="JobView_description"]', '.job__description'],
      url: () => { const id = param('jobId'); return id ? `${location.origin}/job/${encodeURIComponent(id)}` : ''; },
    },
    {
      // Totaljobs, StepStone, CWJobs, Jobsite, Milkround and other sites on the same platform
      name: 'StepStone', match: /(^|\.)(totaljobs|stepstone|cwjobs|jobsite|milkround|caterer|pnet)\./,
      root: '[data-at="content-container"], main',
      title: ['[data-at="header-job-title"]', 'h1'],
      company: ['[data-at="metadata-company-name"]', '[data-at="header-company-name"]'],
      location: ['[data-at="metadata-location"]'],
      salary: ['[data-at="metadata-salary"]'],
      header: ['[data-at="metadata-work-type"]', '[data-at="metadata-contract-type"]', '[data-at="metadata-work-from-home"]'],
      description: ['[data-at="job-ad-content"]', '[data-at="section-text-jobDescription-content"]'],
    },
    {
      name: 'Reed', match: /(^|\.)reed\.co\.uk$/,
      root: '[class*="job-details_jobDetails"], [data-qa="job-details"], main',
      title: ['[data-qa="job-title"]', 'h1'],
      company: ['[data-qa="recruiter-name"]', '[data-qa="job-posted-by"] a', '[itemprop="hiringOrganization"] [itemprop="name"]', '[data-qa="job-posted-by"]'],
      location: ['[data-qa="job-metadata-location"]', '[data-qa*="location"]', '[itemprop="jobLocation"]'],
      salary: ['[data-qa="job-metadata-salary"]', '[data-qa*="salary"]'],
      header: ['[data-qa="job-metadata-type"]', '[data-qa="job-type"]', '[data-qa*="remote"]'],
      description: ['[data-qa="job-description"]', '[itemprop="description"]', '.description'],
      url: () => (/\/jobs\/[^/]+\/\d{5,}/.test(location.pathname) ? location.origin + location.pathname : ''),
    },
    {
      name: 'Monster', match: /(^|\.)monster\./,
      root: '[class*="job-view" i], [class*="JobView" i], [data-testid*="jobview" i], [data-testid="svx-job-view"], main',
      title: ['[data-testid="jobTitle"]', '[class*="job-title" i]', 'h1', 'h2'],
      company: ['[data-testid="company"]', '[class*="company-name" i]', '[class*="companyName" i]'],
      location: ['[data-testid="jobDetailLocation"]', '[class*="location" i]'],
      salary: ['[data-testid="jobDetailSalary"]', '[class*="salary" i]'],
      description: ['[data-testid="svx-description-container-inner"]', '[class*="description" i]'],
    },
    {
      name: 'Workday', match: /\.myworkdayjobs\.com$|\.myworkdaysite\.com$/,
      root: '[data-automation-id="jobDetails"], [data-automation-id="jobPostingPage"]',
      title: ['[data-automation-id="jobPostingHeader"]'],
      company: [() => companyFromSiteName()],
      location: [() => {
        const dd = $$('[data-automation-id="locations"] dd').map((d) => clean(textOf(d))).filter(Boolean);
        return dd.length ? dd.slice(0, 3).join(' / ') + (dd.length > 3 ? ' +' + (dd.length - 3) : '') : '';
      }],
      header: ['[data-automation-id="time"]', '[data-automation-id="remoteType"]'],
      description: ['[data-automation-id="jobPostingDescription"]'],
    },
    {
      name: 'NHS Jobs', match: /(^|\.)jobs\.nhs\.uk$|(^|\.)trac\.jobs$/,
      title: ['#heading', 'h1'],
      company: ['#employer_name'],
      location: [() => [$$('#employer_town')[0], $$('#employer_postcode')[0]].map((e) => clean(textOf(e))).filter(Boolean).join(' ')],
      salary: ['#fixed_salary', '#range_salary', '#negotiable_salary', '[id*="salary"]'],
      header: ['#contract_type', '#working_pattern'],
      description: [() => { const t = richText(document.querySelector('main') || document.body); const i = t.search(/^job summary$/im); return i >= 0 ? t.slice(i) : ''; }],
    },
    {
      name: 'Greenhouse', match: /(^|\.)greenhouse\.io$/,
      title: ['.job__title h1', '.app-title', 'h1'],
      company: ['.company-name', () => (document.title.match(/\bat\s+(.+?)\s*$/i) || [])[1] || ''],
      location: ['.job__location', '.location'],
      description: ['.job__description', '#content'],
    },
    {
      name: 'Lever', match: /(^|\.)lever\.co$/,
      title: ['.posting-headline h2', 'h2'],
      location: ['.posting-categories .location', '.location'],
      header: ['.posting-categories'],
      description: ['.posting-page [data-qa="job-description"]', '.posting-page .section-wrapper', '.content'],
    },
    {
      name: 'SmartRecruiters', match: /(^|\.)smartrecruiters\.com$/,
      title: ['h1.job-title', 'h1'],
      company: ['[itemprop="hiringOrganization"] [itemprop="name"]', '.company-name'],
      location: ['[itemprop="jobLocation"]', '.job-location'],
      description: ['[itemprop="description"]', '.job-sections'],
    },
    {
      name: 'Workable', match: /(^|\.)workable\.com$/,
      title: ['[data-ui="job-title"]', 'h1'],
      location: ['[data-ui="job-location"]'],
      header: ['[data-ui="job-type"]', '[data-ui="job-workplace"]'],
      description: ['[data-ui="job-description"]', '[data-ui="job-requirements"]'],
    },
    {
      name: 'Ashby', match: /(^|\.)ashbyhq\.com$/,
      title: ['h1[class*="title" i]', 'h1'],
      location: [() => labelledIn(document).location || ''],
      description: ['[class*="descriptionText" i]', '[class*="description" i]'],
    },
  ];

  // "Careers at NVIDIA", "Acme Careers", "Jobs at Acme" -> the company
  function companyFromSiteName() {
    const og = meta('og:title');
    const s = meta('og:site_name') || meta('application-name') || (/^(careers?|jobs?)\s+(at|@|with)\s+|\s(careers?|jobs)$/i.test(og) ? og : '');
    const c = s.replace(/^(careers?|jobs?|vacancies|work|working)\s+(at|@|with|for)\s+/i, '').replace(/(?:\s*[-|:·–]\s*|\s+)(careers?|jobs?|vacancies|recruitment|hiring|job board)(\s+(site|page|portal))?\s*$/i, '').trim();
    if (!c || c.length > 60 || /^(careers?|jobs?|indeed|linkedin|glassdoor|reed|totaljobs|monster|workday|greenhouse|lever|workable)$/i.test(c)) return '';
    return c;
  }

  function fromList(list, root, { block = false, test = () => true, max = 200 } = {}) {
    for (const s of list || []) {
      if (typeof s === 'function') {
        let t = '';
        try { t = s(); } catch { /* ignore */ }
        t = block ? lines(t) : clean(t);
        if (t && test(t)) return t;
        continue;
      }
      for (const el of $$(s, root)) {
        if (!visible(el) || inCard(el, root) || el.matches('input,select,textarea,option')) continue;
        if (block) {
          const t = richText(el);
          if (t.length >= 150) return t;
        } else {
          const t = firstLine(textOf(el));
          if (t && t.length <= max && test(t, el)) return t;
        }
      }
    }
    return '';
  }

  // ---------- 3. labelled fields ----------
  const LABELS = {
    location: /^(job |work |office |primary )?locations?$|^based( in| at)?$|^city$|^place of work$|^where$|^region$|^work(ing)? location$/i,
    salary: /^(salary|pay|compensation|remuneration|rate|wage|wages|base (pay|salary)|day rate|hourly rate|(salary|pay|compensation) range|salary \/ rate|package|total compensation|grade|pay band)$/i,
    company: /^(company|employer|organi[sz]ation|hiring (company|organi[sz]ation)|advertiser|employer name|company name|department|agency)$/i,
    jobType: /^((job|contract|employment|position|role|work) ?type|contract|hours|employment|working (hours|pattern)|schedule|job category type)$/i,
    workMode: /^(work(place|ing)? (type|model|arrangement|pattern|mode|style|setup|policy)|remote( work| working| option)?s?|location type|remote status|on-?site\/remote)$/i,
  };
  const labelKey = (t) => {
    const s = clean(t).replace(/[:：\-–]\s*$/, '').trim();
    if (s.length > 40) return '';
    for (const [k, re] of Object.entries(LABELS)) if (re.test(s)) return k;
    return '';
  };
  const okValue = (v) => v && v.length <= 150 && !labelKey(v) && !/^(n\/a|none|not specified|-|—)$/i.test(v);

  function labelledIn(root) {
    const out = {};
    const put = (k, v) => { v = clean(v).replace(/^[:：\-–]\s*/, ''); if (k && !out[k] && okValue(v)) out[k] = v; };
    // <dt>Label</dt><dd>value</dd> and table rows
    $$('dt, th', root).slice(0, 200).forEach((el) => {
      const k = labelKey(textOf(el));
      if (!k || inCard(el, root)) return;
      const v = el.tagName === 'DT' ? el.nextElementSibling : el.parentElement && el.parentElement.querySelector('td');
      if (v) put(k, firstLine(textOf(v)));
    });
    // small elements whose text is a label, followed by the value
    const cands = $$('span, div, p, strong, b, label, h3, h4, h5, h6, li, [class*="label" i], [class*="title" i]', root).slice(0, 4000);
    for (const el of cands) {
      if (el.children.length > 2) continue;
      const own = clean(textOf(el));
      if (!own || own.length > 60) continue;
      // "Salary: £40,000" in one element
      const m = own.match(/^([A-Za-z][A-Za-z /&()-]{1,38}?)\s*[:：]\s*(.+)$/);
      if (m && labelKey(m[1])) { if (!inForm(el) && !inCard(el, root)) put(labelKey(m[1]), m[2]); continue; }
      const k = labelKey(own);
      if (!k || out[k] || inForm(el) || inCard(el, root) || !visible(el)) continue;
      // <b>Salary:</b> £40,000 (value is the rest of the parent's text)
      const p = el.parentElement;
      const pt = p ? clean(textOf(p)) : '';
      if (p && pt.length > own.length + 1 && pt.length < own.length + 160 && pt.startsWith(own)) { put(k, pt.slice(own.length)); continue; }
      // <span>Salary</span><span>£40,000</span>
      const sib = el.nextElementSibling || (p && p.children.length <= 3 && p.nextElementSibling);
      if (sib) put(k, firstLine(textOf(sib)));
    }
    // values marked with an icon instead of a word: <i class="icon-location"></i> London
    const ICONS = {
      location: /locat|map[-_ ]?(pin|marker)|\bmarker\b|\bgeo\b|\bplace\b|\bpin\b|address/i,
      salary: /salary|pound|\bmoney|\bpay\b|currency|dollar|\beuro|\bcash|\bwage|banknote|coins?\b/i,
      jobType: /contract|briefcase|job[-_ ]?type|employment|\bhours?\b|schedule/i,
    };
    for (const ic of $$('i, svg, img, [class*="icon" i]', root).slice(0, 500)) {
      if (ic.tagName !== 'IMG' && clean(textOf(ic)).length > 2) continue; // icons have no text of their own
      const use = ic.querySelector && ic.querySelector('use');
      const sig = [ic.getAttribute('class'), ic.getAttribute('aria-label'), ic.getAttribute('alt'), ic.getAttribute('title'), ic.getAttribute('data-icon'),
        ic.getAttribute('data-testid'), ic.getAttribute('name'), use && (use.getAttribute('href') || use.getAttribute('xlink:href'))].filter(Boolean).join(' ');
      if (!sig || inCard(ic, root) || inForm(ic)) continue;
      for (const [k, re] of Object.entries(ICONS)) {
        if (out[k] || !re.test(sig)) continue;
        const par = ic.parentElement;
        let v = par ? clean(textOf(par)) : '';
        if (!v || v.length > 120) v = ic.nextElementSibling ? clean(textOf(ic.nextElementSibling)) : '';
        if (k === 'location' && looksLikePay(v)) continue;
        if (k === 'jobType' && !jobTypeFrom(v)) continue;
        if (v && v.length <= 120) put(k, v);
        break;
      }
    }
    // plain text lines: "Location: London"
    const text = textOf(root).slice(0, 12000);
    for (const line of text.split('\n')) {
      const m = clean(line).match(/^([A-Za-z][A-Za-z /&()-]{1,38}?)\s*[:：]\s*(.{1,150})$/);
      if (m && labelKey(m[1])) put(labelKey(m[1]), m[2]);
    }
    if (out.salary && !looksLikePay(out.salary) && !/\d/.test(out.salary)) delete out.salary;
    return out;
  }

  // ---------- 4. the page itself ----------
  const PANE = ['[class*="JobDetail" i]', '[class*="job-detail" i]', '[class*="jobdetail" i]', '[class*="job_detail" i]', '[class*="DetailPane" i]',
    '[class*="details-pane" i]', '[class*="RightPane" i]', '[class*="right-pane" i]', '[class*="viewjob" i]', '[class*="JobView" i]', '[class*="job-view" i]',
    '[class*="job-preview" i]', '[class*="JobPreview" i]', '[id*="job-details" i]', '[id*="jobDetails" i]', '[data-testid*="job-detail" i]',
    '[data-test*="job-detail" i]', '[data-testid*="jobdetail" i]', '[class*="vacancy-detail" i]', '[class*="posting-page" i]'];

  const docTitle = clean(document.title);
  const ogTitle = meta('og:title') || meta('twitter:title');
  const titleHints = norm(docTitle + ' ' + ogTitle);

  function titleCandidates(root) {
    const sels = 'h1, h2, h3, [role="heading"], [class*="title" i], [data-testid*="title" i], [data-test*="title" i], [itemprop="title"], [class*="headline" i]';
    const out = [];
    const seen = new Set();
    for (const el of $$(sels, root).slice(0, 500)) {
      if (seen.has(el)) continue;
      seen.add(el);
      if (el.children.length > 4 || !visible(el) || inCard(el, root) || inChrome(el) || inForm(el)) continue;
      const t = firstLine(textOf(el));
      if (!okTitle(t)) continue;
      let s = 0;
      const tag = el.tagName;
      if (tag === 'H1') s += 6; else if (tag === 'H2') s += 3; else if (tag === 'H3') s += 1;
      const attrs = `${typeof el.className === 'string' ? el.className : ''} ${el.id} ${el.getAttribute('data-testid') || ''} ${el.getAttribute('data-test') || ''} ${el.getAttribute('data-automation-id') || ''}`;
      if (/job.?title|posting.?(title|headline)|position.?title|vacancy.?title|role.?title|jobtitle|job__title|job-header|top-card.*title|jobPostingHeader/i.test(attrs)) s += 7;
      else if (/title|headline/i.test(attrs)) s += 1;
      const fs = parseFloat(getComputedStyle(el).fontSize) || 14;
      s += Math.min(8, Math.max(0, (fs - 14) / 2));
      const n = norm(t);
      if (n.length >= 3 && titleHints.includes(n)) s += 6;
      if (JOB_WORDS.test(t)) s += 2;
      if (el.getBoundingClientRect().top + scrollY < 900) s += 1;
      if (t.length > 90) s -= 2;
      if (el.closest('a[href]')) s -= 1;
      out.push({ el, t, s });
    }
    return out.sort((a, b) => b.s - a.s);
  }

  // The part of the page that holds the open job (on a list + details page, the details panel).
  function findRoot(site) {
    // a job opened in a pop-up over the results (Reed, Totaljobs and others do this)
    const modal = $$('[role="dialog"], [aria-modal="true"], dialog[open]').find((el) => {
      const n = textOf(el).length;
      return n > 400 && visible(el) && !el.closest(CHROME) && $$('h1,h2,h3,[role="heading"]', el).length && $$(CARD, el).length < 3;
    });
    if (modal) return modal;
    if (site && site.root) {
      const r = $$(site.root).find((el) => visible(el) && textOf(el).length > 100);
      if (r) return r;
    }
    const bodyLen = textOf(document.body).length;
    const panes = PANE.flatMap((s) => $$(s)).filter((el) => {
      const n = textOf(el).length;
      return n > 300 && n < bodyLen * 0.95 && visible(el) && $$(CARD, el).length < 3 && $$('h1,h2,h3,[role="heading"]', el).length;
    });
    if (panes.length) return panes.sort((a, b) => textOf(b).length - textOf(a).length)[0];
    // climb from the job's heading to the block that also holds its description
    const best = titleCandidates(document)[0];
    if (best) {
      let el = best.el;
      for (let i = 0; el.parentElement && el.parentElement !== document.body && i < 14; i++) {
        const up = el.parentElement;
        if ($$(CARD, up).length >= 3) break;
        el = up;
        if (textOf(el).length > 1500) break;
      }
      if (textOf(el).length > 300) return el;
    }
    return document.querySelector('main, [role="main"], article') || document.body;
  }

  const COMPANY_SEL = ['[data-testid*="company-name" i]', '[data-testid*="companyName" i]', '[data-test*="employer-name" i]', '[data-at*="company-name"]',
    '[itemprop="hiringOrganization"] [itemprop="name"]', '[class*="companyName" i]', '[class*="company-name" i]', '[class*="company_name" i]',
    '[class*="employerName" i]', '[class*="employer-name" i]', '[class*="companyTitle" i]', '[class*="hiring-company" i]', '[class*="recruiter-name" i]',
    'a[href*="/cmp/"]', 'a[href*="/company/"]', 'a[href*="/companies/"]', 'a[href*="/employer/"]', 'a[href*="/employers/"]',
    '[data-qa*="posted-by" i]', '[class*="postedBy" i]', '[class*="posted-by" i]', '[class*="advertiser" i]'];
  const LOCATION_SEL = ['[data-testid*="location" i]', '[data-test*="location" i]', '[data-at*="location"]', '[data-automation-id="locations"] dd',
    '[itemprop="jobLocation"]', '[class*="job__location"]', '[class*="jobLocation" i]', '[class*="job-location" i]', '[class*="job_location" i]',
    '[class*="posting-location" i]', '[class*="location" i]:not([class*="locations-filter" i])'];
  const SALARY_SEL = ['[data-testid*="salary" i]', '[data-test*="salary" i]', '[data-at*="salary"]', '#salaryInfoAndJobType', '[itemprop="baseSalary"]',
    '[class*="salary" i]', '[class*="compensation" i]', '[class*="pay-range" i]', '[class*="payRange" i]'];
  const DESC_SEL = ['#jobDescriptionText', '[data-testid*="jobDescription" i]', '[data-testid*="job-description" i]', '[data-test*="jobDescription" i]',
    '[data-test*="job-description" i]', '[data-at="job-ad-content"]', '[data-automation-id="jobPostingDescription"]', '[data-qa="job-description"]',
    '[itemprop="description"]', '[class*="job__description"]', '[class*="jobDescription" i]', '[class*="job-description" i]', '[class*="job_description" i]',
    '[id*="job-description" i]', '[id*="jobDescription" i]', '[id*="job_description" i]', '[class*="posting-description" i]', '[class*="vacancy-description" i]',
    '[class*="job-body" i]', '[class*="jobBody" i]', '[class*="description" i]', '[id*="description" i]'];
  const DESC_HEAD = /^(full )?job description$|^(about|the) (the |this )?(role|job|position|opportunity|vacancy)$|^(role|position|job) (description|overview|summary|purpose)$|^description$|^job details$|^what you('| wi)ll (do|be doing)$|^(key )?responsibilities$|^overview$|^summary$|^the opportunity$|^your role$|^job summary$/i;

  function pickText(sels, root, test) {
    for (const sel of sels) {
      for (const el of $$(sel, root)) {
        if (!visible(el) || inCard(el, root) || inChrome(el) || inForm(el)) continue;
        let t = firstLine(textOf(el));
        const k = labelKey(t);
        if (k) continue;
        t = t.replace(/^(location|salary|pay|company|employer)\s*[:：]\s*/i, '');
        if (t && test(t, el)) return t;
      }
    }
    return '';
  }

  function descBySelectors(root) {
    for (const sel of DESC_SEL) {
      for (const el of $$(sel, root)) {
        if (!visible(el) || inCard(el, root) || inChrome(el) || el.matches('meta, input, textarea')) continue;
        const t = richText(el);
        if (t.length >= 200) return t;
      }
    }
    return '';
  }

  // Text under a heading like "Job description" (for layouts without names on their parts).
  function sectionAfterHeading(re, root, min = 200) {
    for (const h of $$('h1,h2,h3,h4,h5,h6,strong,b,[role="heading"]', root)) {
      if (!re.test(clean(textOf(h)).replace(/[:：]$/, '')) || !visible(h) || inCard(h, root)) continue;
      // the heading's block, minus the heading itself, climbing until there's enough text
      let c = h;
      for (let i = 0; c.parentElement && i < 5; i++) {
        c = c.parentElement;
        const t = richText(c);
        if (t.length >= min) return t.replace(clean(textOf(h)), '').trim();
        if (c === root) break;
      }
    }
    return '';
  }

  // The block with the most paragraph / list text (the job ad, not menus or related links).
  function densest(root) {
    const score = new Map();
    for (const p of $$('p, li, div, span, td', root).slice(0, 6000)) {
      // only elements that have real text of their own
      let own = 0;
      for (const c of p.childNodes) if (c.nodeType === 3) own += c.textContent.trim().length;
      if (own < 25 || inChrome(p) || inCard(p, root) || p.closest('a')) continue;
      const add = (el, w) => { if (el && el !== document.body) score.set(el, (score.get(el) || 0) + own * w); };
      add(p.parentElement, 1);
      add(p.parentElement && p.parentElement.parentElement, 0.6);
      add(p.parentElement && p.parentElement.parentElement && p.parentElement.parentElement.parentElement, 0.3);
    }
    let best = null, bestS = 0;
    for (const [el, s] of score) {
      if (s <= bestS || !visible(el)) continue;
      const links = $$('a', el).reduce((n, a) => n + clean(textOf(a)).length, 0);
      const len = textOf(el).length || 1;
      const adj = s * (1 - Math.min(0.9, links / len));
      if (adj > bestS) { best = el; bestS = adj; }
    }
    return best && bestS > 250 ? richText(best) : '';
  }

  // Company from the tab title, given the job title: "Product Designer - Acme | Indeed" -> Acme
  function companyFromDocTitle(title) {
    const siteWords = new Set(host.split('.').filter((p) => !/^(www|com|co|uk|org|net|io|jobs|careers|apply|boards|job-boards|de|fr|ca|au)$/.test(p)));
    for (const dt of [docTitle, ogTitle]) {
      if (!dt) continue;
      const at = dt.match(/^(?:job application for\s+)?(.+?)\s+(?:at|@)\s+(.+?)(?:\s+[|–—-]\s+.*)?$/i);
      if (at && (!title || norm(at[1]).includes(norm(title)) || norm(title).includes(norm(at[1])))) return { v: clean(at[2]), sure: true };
      const parts = dt.split(/\s+[|–—•·-]\s+|\s*\|\s*/).map(clean).filter(Boolean);
      const rest = parts.filter((p) => {
        const n = norm(p);
        if (!n || (title && (n === norm(title) || norm(title).includes(n) || n.includes(norm(title))))) return false;
        if ([...siteWords].some((w) => n.replace(/\s/g, '').includes(w.replace(/-/g, '')))) return false;
        return !/^(jobs?|careers?|job details|job description|apply|hiring|now hiring|vacancy|vacancies|linkedin|indeed( com)?|glassdoor|job|home|search)$|\bjobs? in\b|\b(job|vacancy) (in|at)\b|^\d/.test(n) && p.length <= 60;
      });
      if (rest.length) return { v: rest[0], sure: false };
    }
    return { v: '', sure: false };
  }

  // ---------- put it together ----------
  const site = SITES.find((s) => s.match.test(host));
  const root = findRoot(site);
  const from = {};
  const out = { title: '', company: '', location: '', workMode: '', jobType: '', salary: '', description: '', url: '' };
  const set = (k, v, src) => { v = typeof v === 'string' ? (k === 'description' ? v : clean(v)) : v; if (!out[k] && v) { out[k] = v; from[k] = src; } };

  // site rules
  const s = {};
  if (site) {
    const t1 = (t) => t.length <= 100 && !labelKey(t);
    s.title = fromList(site.title, root, { test: okTitle }) || fromList(site.title, document, { test: okTitle });
    s.company = fromList(site.company, root, { test: t1 }) || fromList(site.company, document, { test: t1 });
    s.location = fromList(site.location, root, { test: (t) => t.length <= 120 && !labelKey(t) });
    s.salary = fromList(site.salary, root, { test: (t) => t.length <= 120 && looksLikePay(t) });
    if (s.salary && !/^(competitive|negotiable)/i.test(s.salary)) s.salary = payIn(s.salary) || s.salary;
    s.description = fromList(site.description, root, { block: true }) || fromList(site.description, document, { block: true });
    s.header = (site.header || []).flatMap((sel) => $$(sel)).filter(visible).map((el) => clean(textOf(el))).join(' · ').slice(0, 1500);
    s.url = site.url ? site.url(s.title) || '' : '';
  }

  // the job's heading on the page (to match structured data and find the description)
  const titleCands = titleCandidates(root);
  const pageTitle = (titleCands[0] && titleCands[0].t) || '';
  const titleNow = s.title || pageTitle;

  // structured data describes the open job unless it's clearly about another one (e.g. a results page)
  const all = structured();
  const same = (a, b) => !!a && !!b && (norm(a).includes(norm(b)) || norm(b).includes(norm(a)));
  const jp = all.find((j) => same(j.title, titleNow)) ||
    (all.length === 1 && (!titleNow || same(all[0].title, docTitle) || !(site && site.root)) ? all[0] : null);

  const lab = labelledIn(root);

  // title
  set('title', s.title, 'site');
  set('title', jp && jp.title, 'data');
  set('title', titleCands[0] && titleCands[0].s >= 8 ? pageTitle : '', 'page');
  set('title', pageTitle, 'guess');
  if (!out.title) {
    const t = (ogTitle || docTitle).split(/\s+[|–—-]\s+/)[0].replace(/^job application for\s+/i, '').replace(/\s+(?:at|@)\s+.+$/, '');
    set('title', t, 'guess');
  }

  // company
  set('company', s.company, 'site');
  set('company', jp && jp.company, 'data');
  set('company', lab.company, 'label');
  const dtc = companyFromDocTitle(out.title);
  if (dtc.sure) set('company', dtc.v, 'page');
  set('company', pickText(COMPANY_SEL, root, (t) => t.length >= 2 && t.length <= 80 && !/^(company|about|reviews?|jobs|follow|view all jobs)$/i.test(t) && !same(t, out.title)), 'page');
  set('company', dtc.v, 'guess');

  // location
  set('location', s.location, 'site');
  set('location', jp && jp.location, 'data');
  set('location', lab.location, 'label');
  set('location', pickText(LOCATION_SEL, root, (t) => t.length >= 2 && t.length <= 100 && t.split(' ').length <= 14 && !/^(search|near|any|all locations?|location)$/i.test(t) && !looksLikePay(t)), 'page');

  // description
  const sel = String(window.getSelection() || '').trim();
  if (sel.length > 80) set('description', lines(sel), 'selection');
  set('description', s.description, 'site');
  set('description', jp && jp.description, 'data');
  set('description', descBySelectors(root), 'page');
  set('description', sectionAfterHeading(DESC_HEAD, root), 'page');
  set('description', densest(root), 'guess');
  if (!out.description && root !== document.body) set('description', descBySelectors(document) || densest(document.body), 'guess');
  // structured data sometimes carries only a summary: prefer the page's text when it's clearly fuller
  if (from.description === 'data') {
    const onPage = descBySelectors(root);
    if (onPage.length > out.description.length * 1.5 + 200) { out.description = onPage; from.description = 'page'; }
    else {
      // a block on the page that starts the same way but says more is the full version of the same text
      const norm = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const head = norm(out.description).slice(0, 80);
      const fuller = [onPage, sectionAfterHeading(DESC_HEAD, root), densest(root)]
        .filter((t) => t && t.length > out.description.length + 150 && t.length < 30000 && head.length > 30 && norm(t).includes(head))
        .sort((x, y) => y.length - x.length)[0];
      if (fuller) { out.description = fuller; from.description = 'page'; }
    }
  }
  out.description = out.description.replace(/^(full )?(job )?description:?\s*\n+/i, '').slice(0, MAX_DESC);

  // the job's header: the text between its title and its description (salary, type and work mode live here)
  const rootText = textOf(root);
  const ti = out.title ? rootText.indexOf(out.title) : -1;
  const firstDescLine = (out.description.split('\n').map((l) => l.replace(/^•\s*/, '').trim()).find((l) => l.length > 30) || '').slice(0, 40);
  const di = firstDescLine ? rootText.indexOf(firstDescLine, Math.max(0, ti)) : -1;
  const headText = clean(rootText.slice(Math.max(0, ti), di > ti ? Math.min(di, ti + 3000) : Math.max(0, ti) + 1200));
  const header = [s.header || '', headText].join(' · ');

  // salary
  set('salary', s.salary, 'site');
  set('salary', jp && jp.salary, 'data');
  set('salary', lab.salary, 'label');
  set('salary', pickText(SALARY_SEL, root, (t) => t.length <= 120 && looksLikePay(t)), 'page');
  set('salary', payIn(header), 'page');
  const descPay = out.description.slice(0, 6000).match(/^(?:salary|pay|compensation|remuneration|base salary|salary range|rate)\s*[:：-]\s*(.{3,120})$/im);
  set('salary', descPay && looksLikePay(descPay[1]) ? descPay[1] : '', 'label');

  // job type and work mode
  set('jobType', jobTypeFrom(lab.jobType), 'label');
  set('jobType', jp && jp.jobType, 'data');
  set('jobType', jobTypeFrom(header), 'page');
  set('workMode', workModeFrom(lab.workMode), 'label');
  set('workMode', workModeFrom([out.location, header].join(' ')), 'page');
  set('workMode', jp && jp.workMode, 'data');
  if (!out.workMode) {
    // the description only counts when it says so plainly
    const d = out.description.slice(0, 4000).toLowerCase();
    if (/\bhybrid (working|role|position|model|pattern|basis|work|arrangement)\b|\bhybrid\s*[,:–(-]|\(hybrid\)/.test(d)) set('workMode', 'Hybrid', 'guess');
    else if (/\b(fully remote|remote[- ]first|100% remote|remote role|remote position|work from home|remote working|this is a remote)\b/.test(d)) set('workMode', 'Remote', 'guess');
    else if (/\b(fully on-?site|office[- ]based|this role is on-?site|5 days (a week )?in the office)\b/.test(d)) set('workMode', 'On-site', 'guess');
  }

  // link: the job's own page, not a search results address
  out.url = s.url || '';
  if (!out.url && jp && jp.url && /^https?:/.test(jp.url)) {
    try { if (new URL(jp.url).hostname.replace(/^www\./, '') === host.replace(/^www\./, '')) out.url = jp.url; } catch { /* ignore */ }
  }
  if (!out.url && root !== document.body) {
    // the open job's own page, linked from its pop-up or panel ("/jobs/product-designer/57690355", "/job/123", "/viewjob?jk=…")
    const own = $$('a[href]', root).find((a) => {
      if (!/^https?:/.test(a.href) || a.href.split('#')[0] === location.href.split('#')[0] || inCard(a, root)) return false;
      let u;
      try { u = new URL(a.href); } catch { return false; }
      return u.hostname === location.hostname && /\/(jobs?|vacanc(y|ies)|positions?|careers?|roles?|openings?|postings?)\/([^/]+\/)*[^/]*\d{5,}|\/(job|vacancy|viewjob|job-listing|posting)s?(\/|$|\?)/i.test(u.pathname + '?');
    });
    if (own) out.url = own.href;
  }
  if (!out.url && root !== document.body && !jp) {
    const t = titleCands[0];
    const a = t && t.el.closest('a[href]');
    if (a && /^https?:/.test(a.href) && a.href !== location.href) out.url = a.href;
    if (!out.url && out.title) {
      const link = $$('a[href]').find((x) => clean(textOf(x)) === out.title && /^https?:/.test(x.href) && x.href !== location.href && x.closest(CARD));
      if (link) out.url = link.href;
    }
  }
  out.url = out.url || location.href;

  // tidy up
  out.title = out.title.replace(/\s*-\s*job post$/i, '').replace(/\s*\((m|f|w|d|x)\/(m|f|w|d|x)(\/(m|f|w|d|x))?\)\s*$/i, '').replace(/^(job|vacancy|position)\s*:\s*/i, '').trim();
  out.company = out.company.replace(/^.*?\b(?:ago|posted|today|yesterday|\d{4}|on)\b.*?\bby\s+/i, '').replace(/^(posted|listed|advertised) by\s+/i, '')
    .replace(/\s*[·•|]?\s*\d(\.\d)?\s*★?\s*$/, '').replace(/\s*\d+(\.\d)?\s*out of 5.*$/i, '').replace(/\s*\(?\d[\d,.]*k? reviews?\)?$/i, '').replace(/^(company|employer)\s*:\s*/i, '').trim();
  out.location = out.location.replace(/\s*[•·]\s*(hybrid|remote|on-?site|in[- ]person)( work)?\s*$/i, '').replace(/\s*\(\d+(\.\d+)?\s*miles? away\)\s*$/i, '')
    .replace(/\s*\((hybrid|remote|on-?site)\)\s*$/i, '').replace(/^(location|based in)\s*[:：]\s*/i, '').trim();
  if (/^remote$/i.test(out.location) && !out.workMode) set('workMode', 'Remote', from.location);
  out.salary = out.salary.replace(/^(salary|pay)\s*[:：]\s*/i, '').trim();
  if (out.company && out.company === out.location) { out.company = ''; delete from.company; }

  out.siteName = meta('og:site_name');
  out.siteCompany = companyFromSiteName();
  out.site = site ? site.name : '';
  out.from = from;
  // Is this really a job posting? Only then does the panel fill itself in; otherwise it waits for "Scan this page".
  const vocab = (out.description.slice(0, 8000).match(/\b(responsibilit|requirement|qualification|experience|salary|benefits|candidate|the role|this role|the position|vacanc|we are looking|you will|about you|about the (role|job)|apply|hiring)/gi) || []).length;
  const pathJob = /\/(jobs?|careers?|vacanc(y|ies)|positions?|openings?|roles?|postings?|viewjob|job-listing|apply)(\/|$|\?|-)/i.test(location.pathname + '/');
  const applyBtn = $$('a, button, [role="button"]').slice(0, 1500).some((el) =>
    /^(easy |quick |1-click )?apply( now| online| here| for (this|the) (job|role|position))?$|^apply on (the )?company('s)? (site|website)$|^(i'?m interested|submit (your )?application|start (your )?application|how to apply|redirect to recruiter)$/i.test(clean(textOf(el))) && visible(el));
  const signals = [JOB_WORDS.test(out.title), out.description.length > 500, vocab >= 4, !!out.salary, !!out.location, pathJob, applyBtn].filter(Boolean).length;
  out.isJob = !!jp || !!(site && s.title && s.description) || signals >= 4;
  out.signals = signals;

  out.how = jp ? 'structured' : site && s.title ? 'site' : out.title && from.title !== 'guess' ? 'page' : 'guess';
  // how much we found, so the extension can pick the best frame on pages with embedded job boards
  out.score = (out.isJob ? 3 : 0) + (out.how === 'structured' ? 4 : out.how === 'site' ? 3 : out.how === 'page' ? 1 : 0) +
    (out.title ? 2 : 0) + (out.company ? 1 : 0) + (out.description.length > 300 ? 2 : 0) + (out.location ? 0.5 : 0) + (out.salary ? 0.5 : 0);
  return out;
};
globalThis.__jtpRead();
