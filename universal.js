/**
 * ============================================================
 * universal.js — Universal ATS AutoFill
 * Handles: iCIMS, SmartRecruiters, Taleo, BambooHR,
 *          JazzHR, AshbyHQ, SuccessFactors, Recruitee,
 *          Paylocity, Rippling, and any unknown ATS
 *
 * Strategy:
 *   1. Detect which ATS we are on by hostname / DOM signals
 *   2. Run the platform-specific filler
 *   3. Fall back to the generic filler for anything unknown
 * ============================================================
 */

(async function UNIVERSAL_AUTOFILL() {

  const {
    delay, fillField, findByLabel, setNativeValue,
    setSelectValue, clickRadio, attachResume,
    answerQABank, handleCheckboxes, showToast
  } = window.AUTOFILL_CORE;
  const P = window.__AUTOFILL_PROFILE__;

  const HOST = window.location.hostname.toLowerCase();
  const URL  = window.location.href.toLowerCase();

  // ════════════════════════════════════════════════════════════
  // SECTION 1 — ATS DETECTION
  // ════════════════════════════════════════════════════════════

  const ATS = {
    icims:          HOST.includes("icims.com"),
    smartrecruiters:HOST.includes("smartrecruiters.com") ||
                    HOST.includes("jobs.smartrecruiters"),
    taleo:          HOST.includes("taleo.net") ||
                    HOST.includes("tbe.taleo"),
    bamboohr:       HOST.includes("bamboohr.com"),
    jazzhr:         HOST.includes("jazz.co") ||
                    HOST.includes("resumatorjobs.com") ||
                    HOST.includes("applytojob.com"),
    ashby:          HOST.includes("ashbyhq.com") ||
                    HOST.includes("jobs.ashbyhq"),
    successfactors: HOST.includes("successfactors") ||
                    HOST.includes("sapsf.com"),
    recruitee:      HOST.includes("recruitee.com"),
    paylocity:      HOST.includes("paylocity.com"),
    rippling:       HOST.includes("rippling.com"),
    jobvite:        HOST.includes("jobvite.com"),
    breezy:         HOST.includes("breezy.hr"),
    dover:          HOST.includes("dover.com"),
    applytojob:     HOST.includes("applytojob.com"),
    generic:        true, // always fallback
  };

  const detected = Object.entries(ATS).find(([k, v]) => v && k !== "generic")?.[0] || "generic";
  console.log(`🚀 Universal AutoFill — detected ATS: ${detected}`);

  // ════════════════════════════════════════════════════════════
  // SECTION 2 — SHARED FIELD MAP
  // All platforms share these common fields — mapped by
  // the most common selectors for each ATS.
  // ════════════════════════════════════════════════════════════

  const FIELD_MAP = [
    // ── Name variants ──────────────────────────────────────
    {
      selectors: [
        'input[name*="firstName" i]', 'input[id*="firstName" i]',
        'input[placeholder*="first name" i]', 'input[autocomplete="given-name"]',
        '#first-name', '#fname', 'input[name="first_name"]',
      ],
      value: P.firstName,
    },
    {
      selectors: [
        'input[name*="lastName" i]', 'input[id*="lastName" i]',
        'input[placeholder*="last name" i]', 'input[autocomplete="family-name"]',
        '#last-name', '#lname', 'input[name="last_name"]',
      ],
      value: P.lastName,
    },
    {
      selectors: [
        'input[name="name"]', 'input[id="name"]',
        'input[placeholder*="full name" i]', 'input[autocomplete="name"]',
        '#applicant-name', 'input[name="full_name"]',
      ],
      value: P.fullName,
    },
    // ── Email ───────────────────────────────────────────────
    {
      selectors: [
        'input[type="email"]', 'input[name*="email" i]',
        'input[id*="email" i]', 'input[placeholder*="email" i]',
        '#email', 'input[autocomplete="email"]',
      ],
      value: P.email,
    },
    // ── Phone ───────────────────────────────────────────────
    {
      selectors: [
        'input[type="tel"]', 'input[name*="phone" i]',
        'input[id*="phone" i]', 'input[placeholder*="phone" i]',
        '#phone', 'input[autocomplete="tel"]',
      ],
      value: P.phone,
    },
    // ── Location ────────────────────────────────────────────
    {
      selectors: [
        'input[name*="location" i]', 'input[id*="location" i]',
        'input[placeholder*="city, state" i]', 'input[placeholder*="location" i]',
        '#location', 'input[name="city"]', 'input[autocomplete="address-level2"]',
      ],
      value: P.location,
    },
    // ── City ────────────────────────────────────────────────
    {
      selectors: [
        'input[name="city" i]', 'input[id="city" i]',
        'input[placeholder="City"]', 'input[autocomplete="address-level2"]',
      ],
      value: P.city,
    },
    // ── State ───────────────────────────────────────────────
    {
      selectors: [
        'select[name*="state" i]', 'select[id*="state" i]',
        'input[name*="state" i]', 'input[placeholder*="state" i]',
      ],
      value: P.stateFullName || P.state,
    },
    // ── Zip ─────────────────────────────────────────────────
    {
      selectors: [
        'input[name*="zip" i]', 'input[id*="zip" i]',
        'input[placeholder*="zip" i]', 'input[autocomplete="postal-code"]',
        'input[name*="postal" i]',
      ],
      value: P.zipCode,
    },
    // ── Company ─────────────────────────────────────────────
    {
      selectors: [
        'input[name*="company" i]', 'input[id*="company" i]',
        'input[placeholder*="company" i]', 'input[name*="employer" i]',
        'input[name*="organization" i]', 'input[name="org"]',
      ],
      value: P.company,
    },
    // ── Job Title ───────────────────────────────────────────
    {
      selectors: [
        'input[name*="title" i]', 'input[id*="title" i]',
        'input[placeholder*="job title" i]', 'input[name*="position" i]',
      ],
      value: P.title,
    },
    // ── LinkedIn ────────────────────────────────────────────
    {
      selectors: [
        'input[name*="linkedin" i]', 'input[id*="linkedin" i]',
        'input[placeholder*="linkedin" i]',
      ],
      value: P.linkedin,
    },
    // ── GitHub ──────────────────────────────────────────────
    {
      selectors: [
        'input[name*="github" i]', 'input[id*="github" i]',
        'input[placeholder*="github" i]',
      ],
      value: P.github,
    },
    // ── Website / Portfolio ─────────────────────────────────
    {
      selectors: [
        'input[name*="website" i]', 'input[id*="website" i]',
        'input[name*="portfolio" i]', 'input[placeholder*="website" i]',
        'input[type="url"]',
      ],
      value: P.website || P.linkedin,
    },
    // ── Cover Letter / Additional Info ──────────────────────
    {
      selectors: [
        'textarea[name*="cover" i]', 'textarea[id*="cover" i]',
        'textarea[placeholder*="cover letter" i]',
        'textarea[name*="additional" i]',
        'textarea[id*="additional" i]',
        'textarea[placeholder*="additional" i]',
        'textarea[name*="message" i]',
        'textarea[id*="message" i]',
        '#cover-letter', '#additional-information',
        'textarea',
      ],
      value: P.coverLetter,
    },
    // ── Salary ──────────────────────────────────────────────
    {
      selectors: [
        'input[name*="salary" i]', 'input[id*="salary" i]',
        'input[placeholder*="salary" i]', 'input[placeholder*="compensation" i]',
        'input[name*="compensation" i]',
      ],
      value: P.salary,
    },
    // ── University ──────────────────────────────────────────
    {
      selectors: [
        'input[name*="university" i]', 'input[id*="university" i]',
        'input[name*="school" i]', 'input[placeholder*="university" i]',
        'input[placeholder*="school" i]',
      ],
      value: P.university,
    },
    // ── Degree ──────────────────────────────────────────────
    {
      selectors: [
        'select[name*="degree" i]', 'input[name*="degree" i]',
        'input[placeholder*="degree" i]',
      ],
      value: P.degree,
    },
    // ── GPA ─────────────────────────────────────────────────
    {
      selectors: [
        'input[name*="gpa" i]', 'input[id*="gpa" i]',
        'input[placeholder*="gpa" i]',
      ],
      value: P.gpa,
    },
  ];

  // ════════════════════════════════════════════════════════════
  // SECTION 3 — PLATFORM-SPECIFIC FILLERS
  // ════════════════════════════════════════════════════════════

  // ── iCIMS ────────────────────────────────────────────────────
  async function fill_iCIMS() {
    console.log("📋 iCIMS filler running...");

    // iCIMS uses iframes — must query inside them
    const frames = document.querySelectorAll("iframe");
    for (const frame of frames) {
      try {
        const doc = frame.contentDocument || frame.contentWindow?.document;
        if (!doc) continue;
        await fillGenericFields(doc);
      } catch (e) { /* cross-origin iframe — skip */ }
    }

    // Also fill main document
    await fillGenericFields(document);

    // iCIMS-specific: resume upload
    await attachResume('input[type="file"][id*="resume" i], input[type="file"]');

    // iCIMS work auth
    const authRadios = document.querySelectorAll('input[type="radio"]');
    for (const r of authRadios) {
      const lbl = document.querySelector(`label[for="${r.id}"]`) || r.parentElement;
      const t   = lbl?.textContent?.toLowerCase() || "";
      if (t.includes("authorized") && t.includes("yes")) { r.click(); break; }
    }
  }

  // ── SmartRecruiters ──────────────────────────────────────────
  async function fill_SmartRecruiters() {
    console.log("📋 SmartRecruiters filler running...");

    // SR uses specific class names
    const srFields = [
      ['.sf-firstName input, #firstName',    P.firstName],
      ['.sf-lastName input, #lastName',      P.lastName],
      ['.sf-email input, #email',            P.email],
      ['.sf-phone input, #phone',            P.phone],
      ['.sf-location input, #location',      P.location],
      ['.sf-web input[id*="web" i]',         P.linkedin],
      ['textarea.sf-coverLetter, #coverLetter', P.coverLetter],
    ];

    for (const [sel, val] of srFields) {
      if (!val) continue;
      const el = document.querySelector(sel);
      if (el) { fillField(el, val); await delay(80); }
    }

    // Resume upload
    await attachResume('input[type="file"]');
    await delay(1500);

    // Source / referral
    const sourceSel = document.querySelector('select[name*="source" i], select[id*="source" i]');
    if (sourceSel) setSelectValue(sourceSel, "LinkedIn");

    // Work auth
    clickRadio("authorized to work", "yes");

    // SR consent checkbox
    const consent = document.querySelector(
      'input[type="checkbox"][id*="consent"], input[type="checkbox"][id*="agree"]'
    );
    
    
    if (consent && !consent.checked) consent.click();

    await answerQABank();
    handleCheckboxes();
    showToast("✅ SmartRecruiters form filled!");
  }

  // ── Taleo ────────────────────────────────────────────────────
  async function fill_Taleo() {
    console.log("📋 Taleo filler running...");

    // Taleo is old-school — uses standard HTML forms
    // with name patterns like "preppedResume", "personalInfo*"
    const taleoFields = [
      ['input[name*="firstName" i], #firstName',   P.firstName],
      ['input[name*="lastName" i], #lastName',     P.lastName],
      ['input[name*="email" i], #email',           P.email],
      ['input[name*="phone" i], #phone',           P.phone],
      ['input[name*="address1" i], #address1',     P.city + ", FL"],
      ['input[name*="city" i], #city',             P.city],
      ['input[name*="zipCode" i], #zipCode',       P.zipCode],
      ['input[name*="linkedin" i]',                P.linkedin],
      ['textarea[name*="coverLetter" i]',          P.coverLetter],
    ];

    for (const [sel, val] of taleoFields) {
      if (!val) continue;
      const el = document.querySelector(sel);
      if (el) { fillField(el, val); await delay(80); }
    }

    // State dropdown
    const stateSel = document.querySelector(
      'select[name*="state" i], select[id*="state" i]'
    );
    if (stateSel) setSelectValue(stateSel, P.stateFullName);
    await delay(200);

    // Country dropdown
    const countrySel = document.querySelector(
      'select[name*="country" i], select[id*="country" i]'
    );
    if (countrySel) setSelectValue(countrySel, P.country);
    await delay(200);

    // Resume upload
    await attachResume('input[type="file"][id*="resume" i], input[type="file"]');
    await delay(1500);

    // Taleo work auth — usually a dropdown
    const authSel = document.querySelector(
      'select[name*="workAuth" i], select[name*="authorized" i]'
    );
    if (authSel) setSelectValue(authSel, "Yes");

    // Taleo EEO selects
    const eeoMap = [
      ['select[name*="gender" i]',   P.gender],
      ['select[name*="ethnic" i]',   P.race],
      ['select[name*="veteran" i]',  "I am not a protected veteran"],
      ['select[name*="disab" i]',    "No disability"],
    ];
    for (const [sel, val] of eeoMap) {
      const el = document.querySelector(sel);
      if (el) setSelectValue(el, val);
      await delay(100);
    }

    await answerQABank();
    handleCheckboxes();
    showToast("✅ Taleo form filled!");
  }

  // ── BambooHR ─────────────────────────────────────────────────
  async function fill_BambooHR() {
    console.log("📋 BambooHR filler running...");

    const bambooFields = [
      ['input[id="firstName"], input[name="firstName"]',  P.firstName],
      ['input[id="lastName"], input[name="lastName"]',    P.lastName],
      ['input[id="email"], input[name="email"]',          P.email],
      ['input[id="phone"], input[name="phone"]',          P.phone],
      ['input[id="website"], input[name="website"]',      P.linkedin],
      ['textarea[id="coverletter"], textarea[name*="cover" i]', P.coverLetter],
      ['input[id="address"], input[name*="address" i]',   P.location],
    ];

    for (const [sel, val] of bambooFields) {
      if (!val) continue;
      const el = document.querySelector(sel);
      if (el) { fillField(el, val); await delay(80); }
    }

    // BambooHR resume upload
    await attachResume('input[type="file"]');
    await delay(1500);

    // Source dropdown
    const sourceSel = document.querySelector('select[id*="source" i], select[name*="source" i]');
    if (sourceSel) setSelectValue(sourceSel, "LinkedIn");

    await answerQABank();
    handleCheckboxes();
    showToast("✅ BambooHR form filled!");
  }

  // ── JazzHR ───────────────────────────────────────────────────
  async function fill_JazzHR() {
    console.log("📋 JazzHR filler running...");

    const jazzFields = [
      ['input[name="first_name"], #first_name',   P.firstName],
      ['input[name="last_name"], #last_name',     P.lastName],
      ['input[name="email"], #email',             P.email],
      ['input[name="phone"], #phone',             P.phone],
      ['input[name="location"], #location',       P.location],
      ['input[name="linkedin"]',                  P.linkedin],
      ['input[name="website"], input[name="portfolio"]', P.website || P.linkedin],
      ['textarea[name="cover_letter"], #cover_letter', P.coverLetter],
    ];

    for (const [sel, val] of jazzFields) {
      if (!val) continue;
      const el = document.querySelector(sel);
      if (el) { fillField(el, val); await delay(80); }
    }

    // Resume upload
    await attachResume('#resume_file, input[type="file"][name*="resume" i]');
    await delay(1500);

    // JazzHR custom questions (rendered as > elements)
    const questions = document.querySelectorAll(".application-question, li.question");
    for (const q of questions) {
      const label = q.querySelector("label")?.textContent?.toLowerCase() || "";
      const input = q.querySelector("input:not([type='radio']):not([type='checkbox'])");
      const textarea = q.querySelector("textarea");
      const select = q.querySelector("select");
      const radios = q.querySelectorAll('input[type="radio"]');

      const match = (P.qa || []).find(item => label.includes(item.q.toLowerCase()));
      if (!match) continue;

      const answer = match.a === "COVER" ? P.coverLetter : match.a;

      if (select) setSelectValue(select, answer);
      else if (radios.length) {
        for (const r of radios) {
          const lbl = document.querySelector(`label[for="${r.id}"]`) || r.parentElement;
          if (lbl?.textContent?.trim().toLowerCase().includes(answer.toLowerCase())) {
            r.click(); break;
          }
        }
      } else if (textarea) setNativeValue(textarea, answer);
      else if (input) setNativeValue(input, answer);

      await delay(80);
    }

    handleCheckboxes();
    showToast("✅ JazzHR form filled!");
  }

  // ── AshbyHQ ──────────────────────────────────────────────────
  async function fill_Ashby() {
    console.log("📋 Ashby filler running...");

    // Ashby uses data-testid attributes
    const ashbyFields = [
      ['input[data-testid*="name" i], input[placeholder*="name" i]',   P.fullName],
      ['input[data-testid*="email" i], input[placeholder*="email" i]', P.email],
      ['input[data-testid*="phone" i], input[placeholder*="phone" i]', P.phone],
      ['input[data-testid*="linkedin" i]',                              P.linkedin],
      ['input[data-testid*="github" i]',                                P.github],
      ['input[data-testid*="website" i]',                               P.website],
      ['textarea[data-testid*="cover" i], textarea[placeholder*="cover" i]', P.coverLetter],
    ];

    for (const [sel, val] of ashbyFields) {
      if (!val) continue;
      const el = document.querySelector(sel);
      if (el) { fillField(el, val); await delay(80); }
    }

    // Ashby resume upload
    await attachResume('input[type="file"]');
    await delay(1500);

    // Ashby custom questions (rendered in fieldsets)
    const fieldsets = document.querySelectorAll("fieldset, [class*='ApplicationQuestion']");
    for (const fs of fieldsets) {
      const label = fs.querySelector("label, legend, p")?.textContent?.toLowerCase() || "";
      const input = fs.querySelector("input:not([type='radio']):not([type='checkbox'])");
      const textarea = fs.querySelector("textarea");
      const select = fs.querySelector("select");
      const radios = fs.querySelectorAll('input[type="radio"]');

      const match = (P.qa || []).find(item => label.includes(item.q.toLowerCase()));
      if (!match) continue;

      const answer = match.a === "COVER" ? P.coverLetter : match.a;
      if (select) setSelectValue(select, answer);
      else if (radios.length) {
        for (const r of radios) {
          const lbl = document.querySelector(`label[for="${r.id}"]`) || r.parentElement;
          if (lbl?.textContent?.trim().toLowerCase().includes(answer.toLowerCase())) {
            r.click(); break;
          }
        }
      } else if (textarea) setNativeValue(textarea, answer);
      else if (input) setNativeValue(input, answer);

      await delay(80);
    }

    handleCheckboxes();
    showToast("✅ Ashby form filled!");
  }

  // ── SuccessFactors ───────────────────────────────────────────
  async function fill_SuccessFactors() {
    console.log("📋 SuccessFactors filler running...");

    // SAP SuccessFactors uses sfField class prefix
    const sfFields = [
      ['[id*="firstName" i] input, input[id*="firstName" i]', P.firstName],
      ['[id*="lastName" i] input, input[id*="lastName" i]',   P.lastName],
      ['[id*="email" i] input, input[id*="email" i]',         P.email],
      ['[id*="phone" i] input, input[id*="phone" i]',         P.phone],
      ['[id*="city" i] input, input[id*="city" i]',           P.city],
      ['[id*="linkedin" i] input',                            P.linkedin],
    ];

    for (const [sel, val] of sfFields) {
      if (!val) continue;
      const el = document.querySelector(sel);
      if (el) { fillField(el, val); await delay(80); }
    }

    // Country and state selects
    const countrySel = document.querySelector('[id*="country" i] select, select[id*="country" i]');
    if (countrySel) setSelectValue(countrySel, P.country);
    await delay(300);

    const stateSel = document.querySelector('[id*="state" i] select, select[id*="state" i]');
    if (stateSel) setSelectValue(stateSel, P.stateFullName);
    await delay(200);

    // Resume upload
    await attachResume('input[type="file"]');
    await delay(1500);

    await answerQABank();
    handleCheckboxes();
    showToast("✅ SuccessFactors form filled!");
  }

  // ── Recruitee ────────────────────────────────────────────────
  async function fill_Recruitee() {
    console.log("📋 Recruitee filler running...");

    await fillGenericFields(document);
    await attachResume('input[type="file"]');
    await delay(1500);
    await answerQABank();
    handleCheckboxes();
    showToast("✅ Recruitee form filled!");
  }

  // ── Jobvite ──────────────────────────────────────────────────
  async function fill_Jobvite() {
    console.log("📋 Jobvite filler running...");

    const jobviteFields = [
      ['input[id="jv-firstName"], input[name*="firstName" i]',  P.firstName],
      ['input[id="jv-lastName"], input[name*="lastName" i]',    P.lastName],
      ['input[id="jv-email"], input[name*="email" i]',          P.email],
      ['input[id="jv-phone"], input[name*="phone" i]',          P.phone],
      ['input[id="jv-location"]',                               P.location],
      ['input[id="jv-linkedin"]',                               P.linkedin],
      ['textarea[id="jv-coverLetter"]',                         P.coverLetter],
    ];

    for (const [sel, val] of jobviteFields) {
      if (!val) continue;
      const el = document.querySelector(sel);
      if (el) { fillField(el, val); await delay(80); }
    }

    await attachResume('input[type="file"][id*="resume" i]');
    await delay(1500);
    await answerQABank();
    handleCheckboxes();
    showToast("✅ Jobvite form filled!");
  }

  // ── Breezy HR ────────────────────────────────────────────────
  async function fill_Breezy() {
    console.log("📋 Breezy HR filler running...");

    await fillGenericFields(document);
    await attachResume('input[type="file"]');
    await delay(1500);
    await answerQABank();
    handleCheckboxes();
    showToast("✅ Breezy HR form filled!");
  }

  // ════════════════════════════════════════════════════════════
  // SECTION 4 — GENERIC FALLBACK FILLER
  // Runs on any unknown ATS using FIELD_MAP + label proximity
  // ════════════════════════════════════════════════════════════

  async function fillGenericFields(root = document) {
    console.log("📋 Generic field filler running...");

    // ── Pass 1: Exact selector map ───────────────────────────
    for (const entry of FIELD_MAP) {
      if (!entry.value) continue;
      for (const sel of entry.selectors) {
        const el = root.querySelector(sel);
        if (el && !el.value?.trim()) {
          fillField(el, entry.value);
          await delay(60);
          break; // stop at first match per entry
        }
      }
    }

    // ── Pass 2: Label proximity scan ─────────────────────────
    const groups = root.querySelectorAll(
      ".form-group, .field, .input-group, .question, " +
      "[class*='field'], [class*='question'], [class*='form-row'], " +
      "li, dl, tr, fieldset"
    );

    for (const group of groups) {
      const labelEl = group.querySelector(
        "label, legend, .label, [class*='label'], dt, th"
      );
      const labelText = labelEl?.textContent?.trim().toLowerCase() || "";
      if (!labelText) continue;

      const input    = group.querySelector("input:not([type='file']):not([type='radio']):not([type='checkbox'])");
      const textarea = group.querySelector("textarea");
      const select   = group.querySelector("select");

      // Skip already-filled fields
      const target = select || textarea || input;
      if (!target || target.value?.trim()) continue;

      // Match label text to profile values
      if      (labelText.match(/first\s*name/))               fillField(target, P.firstName);
      else if (labelText.match(/last\s*name/))                fillField(target, P.lastName);
      else if (labelText.match(/full\s*name|your name/))      fillField(target, P.fullName);
      else if (labelText.match(/email/))                      fillField(target, P.email);
      else if (labelText.match(/phone|mobile|contact no/))    fillField(target, P.phone);
      else if (labelText.match(/city|location|address/))      fillField(target, P.location);
      else if (labelText.match(/state|province/))             fillField(target, P.stateFullName);
      else if (labelText.match(/zip|postal/))                 fillField(target, P.zipCode);
      else if (labelText.match(/country/))                    fillField(target, P.country);
      else if (labelText.match(/company|employer|org/))       fillField(target, P.company);
      else if (labelText.match(/title|position|role/))        fillField(target, P.title);
      else if (labelText.match(/linkedin/))                   fillField(target, P.linkedin);
      else if (labelText.match(/github/))                     fillField(target, P.github);
      else if (labelText.match(/portfolio|website|url/))      fillField(target, P.portfolio || P.linkedin);
      else if (labelText.match(/salary|compensation|pay/))    fillField(target, P.salary);
      else if (labelText.match(/gpa|grade/))                  fillField(target, P.gpa);
      else if (labelText.match(/university|school|college/))  fillField(target, P.university);
      else if (labelText.match(/degree/))                     fillField(target, P.degree);
      else if (labelText.match(/major|field of study/))       fillField(target, P.major);
      else if (labelText.match(/grad(uation)?\s*date/))       fillField(target, P.gradDate);
      else if (labelText.match(/cover letter|additional|message|tell us|about yourself/)) {
        fillField(target, P.coverLetter);
      }
      else if (labelText.match(/start date|available|notice/)) {
        fillField(target, P.noticePeriod);
      }
      else if (labelText.match(/years.*(exp|experience)/)) {
        fillField(target, P.yearsExp);
      }
      await delay(50);
    }

    // ── Pass 3: All visible empty text inputs (last resort) ───
    const allInputs = root.querySelectorAll(
      'input[type="text"]:not([readonly]):not([disabled]), ' +
      'input[type="email"]:not([readonly]):not([disabled]), ' +
      'input[type="tel"]:not([readonly]):not([disabled])'
    );

    for (const inp of allInputs) {
      if (inp.value?.trim()) continue; // already filled
      const hint = (
        inp.placeholder + " " +
        inp.name + " " +
        inp.id + " " +
        (inp.getAttribute("aria-label") || "")
      ).toLowerCase();

      if      (hint.match(/first/))       setNativeValue(inp, P.firstName);
      else if (hint.match(/last/))        setNativeValue(inp, P.lastName);
      else if (hint.match(/name/))        setNativeValue(inp, P.fullName);
      else if (hint.match(/email/))       setNativeValue(inp, P.email);
      else if (hint.match(/phone|tel/))   setNativeValue(inp, P.phone);
      else if (hint.match(/city|location/)) setNativeValue(inp, P.location);
      else if (hint.match(/zip|postal/))  setNativeValue(inp, P.zipCode);
      else if (hint.match(/company|org/)) setNativeValue(inp, P.company);
      else if (hint.match(/linkedin/))    setNativeValue(inp, P.linkedin);
      else if (hint.match(/github/))      setNativeValue(inp, P.github);
      else if (hint.match(/salary/))      setNativeValue(inp, P.salary);
      await delay(40);
    }
  }

  // ════════════════════════════════════════════════════════════
  // SECTION 5 — EEO UNIVERSAL HANDLER
  // Handles EEO/diversity selects on ANY platform
  // ════════════════════════════════════════════════════════════

  async function fillEEO() {
    const eeoSelectors = [
      { pattern: /gender/,             value: P.gender },
      { pattern: /race|ethnicity/,     value: P.race },
      { pattern: /veteran/,            value: "I am not a protected veteran" },
      { pattern: /disab/,              value: "No, I don't have a disability" },
      { pattern: /hispanic|latino/,    value: "No, not Hispanic or Latino" },
    ];

    for (const { pattern, value } of eeoSelectors) {
      // Try select elements first
      for (const sel of document.querySelectorAll("select")) {
        const lbl =
          document.querySelector(`label[for="${sel.id}"]`) ||
          sel.closest("label") ||
          sel.previousElementSibling;
        if (lbl?.textContent?.toLowerCase().match(pattern)) {
          setSelectValue(sel, value);
          await delay(100);
          break;
        }
      }
      // Try radio groups
      for (const radio of document.querySelectorAll('input[type="radio"]')) {
        const container = radio.closest("fieldset, .form-group, [class*='field'], li");
        if (!container) continue;
        const legend = container.querySelector("legend, label, .label");
        if (!legend?.textContent?.toLowerCase().match(pattern)) continue;
        const rLabel =
          document.querySelector(`label[for="${radio.id}"]`) ||
          radio.closest("label") ||
          radio.parentElement;
        if (rLabel?.textContent?.toLowerCase().includes(value.toLowerCase())) {
          radio.click();
          await delay(100);
          break;
        }
      }
    }
  }

  // ════════════════════════════════════════════════════════════
  // SECTION 6 — MAIN RUNNER
  // ════════════════════════════════════════════════════════════

  async function run() {
    try {
      // ── Run platform-specific filler ──────────────────────
      switch (detected) {
        case "icims":           await fill_iCIMS();          break;
        case "smartrecruiters": await fill_SmartRecruiters(); break;
        case "taleo":           await fill_Taleo();          break;
        case "bamboohr":        await fill_BambooHR();       break;
        case "jazzhr":          await fill_JazzHR();         break;
        case "ashby":           await fill_Ashby();          break;
        case "successfactors":  await fill_SuccessFactors(); break;
        case "recruitee":       await fill_Recruitee();      break;
        case "jobvite":         await fill_Jobvite();        break;
        case "breezy":          await fill_Breezy();         break;
        default:
          // Generic fallback for any unknown ATS
          console.log("📋 Using generic filler...");
          await fillGenericFields(document);
          await attachResume('input[type="file"]');
          await delay(1500);
          await answerQABank();
          handleCheckboxes();
          showToast("✅ Form filled (generic mode)!");
          break;
      }

      // ── Always run these after platform filler ─────────────
      await fillEEO();
      await delay(200);
      handleCheckboxes();

      // ── Validate required fields ───────────────────────────
      await delay(500);
      const emptyRequired = [];
      document.querySelectorAll(
        "[required]:not([type='file']), [aria-required='true']:not([type='file'])"
      ).forEach(el => {
        if (!el.value?.trim()) {
          const lbl =
            document.querySelector(`label[for="${el.id}"]`) ||
            el.closest("label") ||
            el.previousElementSibling;
          emptyRequired.push(
            lbl?.textContent?.trim().slice(0, 40) || el.name || el.placeholder || el.id || "unknown"
          );
        }
      });

      if (emptyRequired.length > 0) {
        console.warn("⚠️ Still empty required fields:", emptyRequired);
        showToast(
          `⚠️ ${emptyRequired.length} required field(s) still empty: ${emptyRequired.slice(0, 2).join(", ")}`,
          false
        );
      } else {
        showToast(`✅ ${detected.toUpperCase()} form filled! Review & submit.`);
      }

    } catch (e) {
      console.error("❌ Universal AutoFill error:", e.message, e.stack);
      showToast("❌ AutoFill error: " + e.message, false);
    }
  }

  await run();

})(); // end UNIVERSAL_AUTOFILL

