/**
 * ============================================================
 * workday.js — Workday ATS AutoFill
 * Handles: *.myworkdayjobs.com  |  *.workday.com/careers
 *
 * Architecture:
 *   workday-runner  → detects current step → calls handler
 *   step1_info      → My Information
 *   step2_experience→ My Experience (resume + work + education)
 *   step3_questions → Application Questions (keyword matching)
 *   step4_eeo       → Self-Identify / EEO
 *   clickNext       → advances to next step
 *   MutationObserver→ watches for step change after Next click
 * ============================================================
 */

(async function WORKDAY_AUTOFILL() {

  // ── Pull in shared core ────────────────────────────────────
  const {
    delay, setNativeValue, setSelectValue,
    fillField, findByLabel, clickRadio,
    attachResume, handleCheckboxes, showToast
  } = window.AUTOFILL_CORE;
  const P = window.__AUTOFILL_PROFILE__;

  console.log("🚀 Workday AutoFill starting...");

  // ════════════════════════════════════════════════════════════
  // SECTION 1 — WORKDAY-SPECIFIC UTILITIES
  // ════════════════════════════════════════════════════════════

  /**
   * Query selector that pierces Workday shadow DOM roots.
   * Workday wraps many elements in shadow roots under
   * custom elements like <wd-text-input>, <wd-select>, etc.
   */
  function wdQuery(selector, root = document) {
    const el = root.querySelector(selector);
    if (el) return el;
    for (const node of root.querySelectorAll("*")) {
      if (node.shadowRoot) {
        const found = wdQuery(selector, node.shadowRoot);
        if (found) return found;
      }
    }
    return null;
  }

  function wdQueryAll(selector, root = document) {
    const results = [...root.querySelectorAll(selector)];
    for (const node of root.querySelectorAll("*")) {
      if (node.shadowRoot) {
        results.push(...wdQueryAll(selector, node.shadowRoot));
      }
    }
    return results;
  }

  /**
   * Find input by Workday data-automation-id attribute.
   * These IDs are the most stable identifiers across companies.
   */
  function wdByAuto(id, root = document) {
    return wdQuery(`[data-automation-id="${id}"]`, root) ||
           wdQuery(`[data-automation-id*="${id}"]`, root);
  }

  /**
   * Fill a Workday text input — must use native value setter
   * because Workday uses React controlled inputs.
   */
  function wdFillText(automationId, value) {
    if (!value) return false;
    const container = wdByAuto(automationId);
    if (!container) {
      console.warn(`⚠️ WD field not found: ${automationId}`);
      return false;
    }
    const input = container.tagName === "INPUT"
      ? container
      : container.querySelector("input") || container;
    setNativeValue(input, value);
    console.log(`✅ WD filled: ${automationId} = "${value}"`);
    return true;
  }

  /**
   * Click a Workday custom dropdown and select an option.
   * Workday dropdowns are NOT <select> — they are custom
   * listbox widgets that open a popup on click.
   */
  async function wdSelectDropdown(automationId, optionText) {
    if (!optionText) return false;

    // Find the dropdown button/container
    const container = wdByAuto(automationId);
    if (!container) {
      console.warn(`⚠️ WD dropdown not found: ${automationId}`);
      return false;
    }

    // Click to open
    const trigger =
      container.querySelector("button, [role='combobox'], [role='listbox'], input") ||
      container;
    trigger.click();
    await delay(600);

    // Search for the option in the popup
    const popupSelectors = [
      `[data-automation-id="promptOption"]`,
      `[role="option"]`,
      `li[role="option"]`,
      `[class*="listItem"]`,
      `[class*="option"]`,
    ];

    for (const sel of popupSelectors) {
      const options = wdQueryAll(sel);
      for (const opt of options) {
        const txt = opt.textContent.trim().toLowerCase();
        if (txt === optionText.toLowerCase() || txt.includes(optionText.toLowerCase())) {
          opt.click();
          console.log(`✅ WD dropdown: ${automationId} → "${opt.textContent.trim()}"`);
          await delay(400);
          return true;
        }
      }
    }

    // Fallback: type to filter then click
    const searchInput = container.querySelector("input");
    if (searchInput) {
      setNativeValue(searchInput, optionText);
      await delay(800);
      const filtered = wdQueryAll('[data-automation-id="promptOption"], [role="option"]');
      if (filtered[0]) { filtered[0].click(); await delay(300); return true; }
    }

    console.warn(`⚠️ WD dropdown option not found: "${optionText}" in ${automationId}`);
    return false;
  }

  /**
   * Click a Workday radio button by its label text.
   */
  async function wdClickRadio(groupAutomationId, optionText) {
    const group = wdByAuto(groupAutomationId) || document;
    const radios = wdQueryAll('input[type="radio"], [role="radio"]', group);

    for (const radio of radios) {
      const lbl =
        document.querySelector(`label[for="${radio.id}"]`) ||
        radio.closest("label") ||
        radio.parentElement ||
        radio.closest("[data-automation-id]");
      const txt = lbl?.textContent?.trim().toLowerCase() || "";
      if (txt === optionText.toLowerCase() || txt.includes(optionText.toLowerCase())) {
        radio.click();
        radio.dispatchEvent(new Event("change", { bubbles: true }));
        console.log(`✅ WD radio: ${groupAutomationId} → "${optionText}"`);
        await delay(300);
        return true;
      }
    }
    console.warn(`⚠️ WD radio not found: "${optionText}" in ${groupAutomationId}`);
    return false;
  }

  /**
   * Attach resume using Workday's file upload widget.
   * Workday has two upload modes:
   *   A) Standard <input type="file"> — DataTransfer works
   *   B) Iframe-based uploader — must click button then inject
   */
  async function wdAttachResume() {
    console.log("📎 Workday: Attaching resume...");

    let blob;
    try {
      const res = await fetch(P.resumeUrl, { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      blob = await res.blob();
    } catch (e) {
      console.error("❌ Resume fetch failed:", e.message);
      return false;
    }

    const file = new File([blob], P.resumeFileName, { type: "application/pdf" });

    // Mode A: Standard file input
    const fileSelectors = [
      '[data-automation-id="file-upload-input-ref"]',
      '[data-automation-id="resume-upload"]',
      'input[type="file"][id*="resume" i]',
      'input[type="file"][accept*="pdf"]',
      'input[type="file"]',
    ];

    for (const sel of fileSelectors) {
      const input = wdQuery(sel);
      if (!input) continue;
      try {
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
        input.dispatchEvent(new Event("input",  { bubbles: true }));
        console.log(`✅ Resume attached via: ${sel}`);
        await delay(3000); // Workday needs more time to process
        return true;
      } catch (e) { continue; }
    }

    // Mode B: Click upload button to reveal hidden input
    const uploadBtn = wdByAuto("file-upload-block") ||
      wdQuery('[data-automation-id*="upload"]') ||
      wdQuery('button[aria-label*="upload" i], button[aria-label*="resume" i]');

    if (uploadBtn) {
      uploadBtn.click();
      await delay(800);
      const input = wdQuery('input[type="file"]');
      if (input) {
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
        await delay(3000);
        return true;
      }
    }

    console.error("❌ Workday resume upload failed");
    return false;
  }

  // ════════════════════════════════════════════════════════════
  // SECTION 2 — STEP HANDLERS
  // ════════════════════════════════════════════════════════════

  // ── STEP 1: My Information ───────────────────────────────────
  async function step1_MyInformation() {
    console.log("📋 Step 1: My Information");

    // How did you hear about us — always first
    await wdSelectDropdown("howDidYouHearAboutUs", "LinkedIn");
    await delay(200);

    // Previously worked here radio
    await wdClickRadio("previousWorkerCheckbox", "No");
    await delay(200);

    // Country (must be set BEFORE state options appear)
    await wdSelectDropdown("country", "United States of America");
    await delay(500);

    // Legal Name
    wdFillText("legalNameSection_firstName",   P.firstName);
    wdFillText("legalNameSection_lastName",    P.lastName);
    await delay(100);

    // Preferred name checkbox — skip (leave unchecked)

    // Address
    wdFillText("addressSection_addressLine1",  P.city + " FL");
    await delay(200);

    // City
    await wdSelectDropdown("addressSection_city",   P.city);
    // Fallback: type city
    const cityInput = wdByAuto("addressSection_city");
    if (cityInput) {
      const inp = cityInput.querySelector("input") || cityInput;
      setNativeValue(inp, P.city);
    }
    await delay(300);

    // State — depends on country being set first
    await wdSelectDropdown("addressSection_countryRegion", P.state);
    await delay(200);

    // Postal Code
    wdFillText("addressSection_postalCode", P.zipCode);
    await delay(100);

    // Phone
    await wdSelectDropdown("phone-device-type", "Mobile");
    await delay(200);
    await wdSelectDropdown("phoneCountryCode",  "United States of America (+1)");
    await delay(200);
    wdFillText("phone-number",     P.phone);
    wdFillText("phoneExtension",   "");
    await delay(100);

    // Email (usually pre-filled from account, but try anyway)
    wdFillText("email", P.email);
    await delay(100);

    console.log("✅ Step 1 complete");
  }

  // ── STEP 2: My Experience ────────────────────────────────────
  async function step2_MyExperience() {
    console.log("📋 Step 2: My Experience");

    // ── Resume Upload ────────────────────────────────────────
    await wdAttachResume();
    await delay(1000);

    // ── Work Experience ──────────────────────────────────────
    async function fillWorkEntry() {
      // Click "Add" button for work experience if entries section is empty
      const addWorkBtn =
        wdByAuto("Add") ||
        wdQuery('[aria-label*="Add Work Experience" i]') ||
        wdQuery('[data-automation-id*="workExperience"] button');

      if (addWorkBtn) {
        addWorkBtn.click();
        await delay(600);
      }

      wdFillText("jobTitle",          P.title);
      wdFillText("company",           P.company);
      wdFillText("startDate",         "02/2025");
      // "Currently work here" checkbox
      const currentChk = wdByAuto("currentlyWorkHere") ||
        wdQuery('input[type="checkbox"][id*="current" i]');
      if (currentChk && !currentChk.checked) currentChk.click();
      await delay(200);

      // Location
      await wdSelectDropdown("country-dropdown", "United States of America");
      await delay(300);
      wdFillText("location", P.city + ", FL");
      await delay(100);

      // Description — optional
      const desc = wdByAuto("description");
      if (desc) {
        const inp = desc.querySelector("textarea") || desc;
        setNativeValue(inp, P.coverLetter);
      }
    }

    await fillWorkEntry();
    await delay(300);

    // ── Education ────────────────────────────────────────────
    async function fillEducation() {
      const addEduBtn =
        wdQuery('[aria-label*="Add Education" i]') ||
        wdQuery('[data-automation-id*="education"] button[data-automation-id*="add" i]');

      if (addEduBtn) {
        addEduBtn.click();
        await delay(600);
      }

      wdFillText("school",           P.university);
      await wdSelectDropdown("degree", P.degree);
      await delay(200);
      wdFillText("fieldOfStudy",     P.major);
      wdFillText("gpa",              P.gpa);
      wdFillText("startDate",        "08/2023");
      wdFillText("endDate",          "05/2025");
      await delay(100);
    }

    await fillEducation();

    // ── Skills ───────────────────────────────────────────────
    const skillsInput = wdByAuto("skillsSection") ||
      wdQuery('[data-automation-id*="skill"] input');
    if (skillsInput) {
      const inp = skillsInput.querySelector("input") || skillsInput;
      const skills = ["Java", "Spring Boot", "AWS", "Kafka", "Microservices",
                      "PostgreSQL", "Docker", "Kubernetes", "React", "REST API"];
      for (const skill of skills) {
        setNativeValue(inp, skill);
        await delay(400);
        const opt = wdQuery('[data-automation-id="promptOption"], [role="option"]');
                if (opt) { opt.click(); await delay(300); }
      }
    }

    console.log("✅ Step 2 complete");
  }

  // ── STEP 3: Application Questions ───────────────────────────
  async function step3_AppQuestions() {
    console.log("📋 Step 3: Application Questions");

    // Workday application questions are rendered as individual
    // fieldsets with data-automation-id="formField-*"
    const fields = wdQueryAll('[data-automation-id^="formField"]');

    for (const field of fields) {
      const labelEl = field.querySelector(
        '[data-automation-id="formLabel"], label, legend, [class*="label"]'
      );
      const labelText = labelEl?.textContent?.trim().toLowerCase() || "";
      if (!labelText) continue;

      const radioGroup  = field.querySelectorAll('input[type="radio"]');
      const selectEl    = field.querySelector('select, [role="combobox"]');
      const textInput   = field.querySelector('input[type="text"], input[type="number"]');
      const textareaEl  = field.querySelector("textarea");
      const checkboxes  = field.querySelectorAll('input[type="checkbox"]');

      // Match against Q&A bank first
      const match = (P.qa || []).find(item =>
        labelText.includes(item.q.toLowerCase())
      );

      if (match) {
        const answer = match.a === "COVER" ? P.coverLetter : match.a;

        if (match.type === "radio" && radioGroup.length) {
          for (const r of radioGroup) {
            const lbl =
              document.querySelector(`label[for="${r.id}"]`) ||
              r.closest("label") || r.parentElement;
            if (lbl?.textContent?.trim().toLowerCase().includes(answer.toLowerCase())) {
              r.click();
              r.dispatchEvent(new Event("change", { bubbles: true }));
              console.log(`✅ Q: "${labelText}" → "${answer}"`);
              break;
            }
          }
        } else if (match.type === "select" && selectEl) {
          if (selectEl.tagName === "SELECT") setSelectValue(selectEl, answer);
          else await wdSelectDropdown(
            selectEl.getAttribute("data-automation-id") || "",
            answer
          );
        } else if (textareaEl) {
          setNativeValue(textareaEl, answer);
        } else if (textInput) {
          setNativeValue(textInput, answer);
        }
        await delay(100);
        continue;
      }

      // ── Fallback keyword matching ────────────────────────
      if (labelText.includes("authorized") || labelText.includes("work in the us")) {
        for (const r of radioGroup) {
          const lbl = document.querySelector(`label[for="${r.id}"]`) || r.parentElement;
          if (lbl?.textContent?.trim().toLowerCase() === "yes") { r.click(); break; }
        }
      } else if (labelText.includes("sponsor")) {
        for (const r of radioGroup) {
          const lbl = document.querySelector(`label[for="${r.id}"]`) || r.parentElement;
          if (lbl?.textContent?.trim().toLowerCase() === "no") { r.click(); break; }
        }
      } else if (labelText.includes("salary") || labelText.includes("compensation")) {
        if (textInput) setNativeValue(textInput, P.salary);
      } else if (labelText.includes("start date") || labelText.includes("available")) {
        if (textInput) setNativeValue(textInput, P.noticePeriod);
        else if (selectEl) setSelectValue(selectEl, "Immediately");
      } else if (labelText.includes("years of experience")) {
        if (textInput) setNativeValue(textInput, P.yearsExp);
      } else if (labelText.includes("linkedin")) {
        if (textInput) setNativeValue(textInput, P.linkedin);
      } else if (labelText.includes("github")) {
        if (textInput) setNativeValue(textInput, P.github);
      } else if (labelText.includes("cover letter") ||
                 labelText.includes("additional") ||
                 labelText.includes("tell us")) {
        if (textareaEl) setNativeValue(textareaEl, P.coverLetter);
        else if (textInput) setNativeValue(textInput, P.coverLetter);
      } else if (labelText.includes("heard about") || labelText.includes("how did you")) {
        if (selectEl) setSelectValue(selectEl, "LinkedIn");
        else if (radioGroup.length) {
          for (const r of radioGroup) {
            const lbl = document.querySelector(`label[for="${r.id}"]`) || r.parentElement;
            if (lbl?.textContent?.toLowerCase().includes("linkedin")) { r.click(); break; }
          }
        }
      } else if (labelText.includes("relocate")) {
        for (const r of radioGroup) {
          const lbl = document.querySelector(`label[for="${r.id}"]`) || r.parentElement;
          if (lbl?.textContent?.trim().toLowerCase() === "yes") { r.click(); break; }
        }
      } else if (labelText.includes("background check") || labelText.includes("drug")) {
        for (const r of radioGroup) {
          const lbl = document.querySelector(`label[for="${r.id}"]`) || r.parentElement;
          if (lbl?.textContent?.trim().toLowerCase() === "yes") { r.click(); break; }
        }
      } else if (labelText.includes("felony") || labelText.includes("convicted")) {
        for (const r of radioGroup) {
          const lbl = document.querySelector(`label[for="${r.id}"]`) || r.parentElement;
          if (lbl?.textContent?.trim().toLowerCase() === "no") { r.click(); break; }
        }
      } else if (checkboxes.length) {
        // Generic checkboxes — check all consent/agreement boxes
        checkboxes.forEach(cb => {
          const lbl = document.querySelector(`label[for="${cb.id}"]`) || cb.parentElement;
          const t   = lbl?.textContent?.toLowerCase() || "";
          if (t.includes("consent") || t.includes("agree") || t.includes("confirm")) {
            if (!cb.checked) cb.click();
          }
        });
      }

      await delay(80);
    }

    console.log("✅ Step 3 complete");
  }

  // ── STEP 4: Self-Identify / EEO ─────────────────────────────
  async function step4_SelfIdentify() {
    console.log("📋 Step 4: Self-Identify / EEO");

    // Gender
    await wdSelectDropdown("gender", P.gender);
    await delay(200);

    // Hispanic / Latino
    await wdSelectDropdown("hispanicOrLatino", "No, not Hispanic or Latino");
    await delay(200);

    // Race
    const raceMap = {
      "Asian": "Asian",
      "White": "White",
      "Black": "Black or African American",
      "Hispanic": "Hispanic or Latino",
    };
    await wdSelectDropdown("race", raceMap[P.race] || P.race);
    await delay(200);

    // Veteran status
    await wdSelectDropdown("veteranStatus",
      "I am not a protected veteran"
    );
    await delay(200);

    // Disability
    const disabilityOptions = [
      "No, I Don't Have a Disability",
      "No, I don't have a disability",
      "I don't have a disability",
    ];
    let disSet = false;
    for (const opt of disabilityOptions) {
      disSet = await wdSelectDropdown("disability", opt);
      if (disSet) break;
    }
    if (!disSet) {
      // Try radio buttons
      const disRadios = wdQueryAll('input[type="radio"]');
      for (const r of disRadios) {
        const lbl = document.querySelector(`label[for="${r.id}"]`) || r.parentElement;
        if (lbl?.textContent?.toLowerCase().includes("don't have") ||
            lbl?.textContent?.toLowerCase() === "no") {
          r.click(); break;
        }
      }
    }
    await delay(200);

    // Signature / legal name confirmation
    const signatureInput = wdByAuto("signature") ||
      wdQuery('input[placeholder*="signature" i], input[placeholder*="type your name" i]');
    if (signatureInput) {
      const inp = signatureInput.querySelector("input") || signatureInput;
      setNativeValue(inp, P.fullName);
      console.log("✅ Signature filled");
    }
    await delay(200);

    // Today's date field
    const dateInput = wdByAuto("signatureDate") ||
      wdQuery('input[placeholder*="date" i][data-automation-id*="date" i]');
    if (dateInput) {
      const inp = dateInput.querySelector("input") || dateInput;
      const today = new Date().toLocaleDateString("en-US",
        { month: "2-digit", day: "2-digit", year: "numeric" });
      setNativeValue(inp, today);
      console.log("✅ Signature date:", today);
    }

    console.log("✅ Step 4 complete");
  }

  // ════════════════════════════════════════════════════════════
  // SECTION 3 — STEP DETECTOR
  // ════════════════════════════════════════════════════════════

  function getCurrentStep() {
    // Primary: Workday page title element
    const titleEl =
      wdByAuto("pageHeaderTitleText") ||
      wdByAuto("pageTitle") ||
      document.querySelector(
        '[data-automation-id="pageHeaderTitleText"], ' +
        'h1[class*="title"], [class*="stepTitle"]'
      );
    const title = titleEl?.textContent?.trim().toLowerCase() || "";

    if (title.includes("my information"))               return 1;
    if (title.includes("my experience"))                return 2;
    if (title.includes("application questions") ||
        title.includes("application question"))         return 3;
    if (title.includes("self identify") ||
        title.includes("self-identify") ||
        title.includes("equal employment") ||
        title.includes("eeo") ||
        title.includes("voluntary"))                    return 4;
    if (title.includes("review") ||
        title.includes("summary"))                      return 99; // done

    // Fallback: URL-based detection
    const url = window.location.href.toLowerCase();
    if (url.includes("step=1") || url.includes("myinformation"))   return 1;
    if (url.includes("step=2") || url.includes("myexperience"))    return 2;
    if (url.includes("step=3") || url.includes("questions"))       return 3;
    if (url.includes("step=4") || url.includes("selfidentify"))    return 4;

    return 0; // unknown
  }

  // ════════════════════════════════════════════════════════════
  // SECTION 4 — NEXT BUTTON HANDLER
  // ════════════════════════════════════════════════════════════

  async function clickNextButton() {
    const nextSelectors = [
      '[data-automation-id="bottom-navigation-next-button"]',
      '[data-automation-id="nextButton"]',
      'button[data-automation-id*="next" i]',
      'button[aria-label*="next" i]',
      'button[type="submit"]',
      'button:not([disabled])',
    ];

    for (const sel of nextSelectors) {
      const btn = wdQuery(sel);
      if (!btn) continue;
      const txt = btn.textContent?.toLowerCase() || "";
      // Make sure it's actually the Next/Save/Continue button
      if (
        txt.includes("next") ||
        txt.includes("save") ||
        txt.includes("continue") ||
        txt.includes("submit") ||
        sel.includes("next")
      ) {
        btn.click();
        console.log(`✅ Clicked Next/Continue: "${btn.textContent?.trim()}"`);
        return true;
      }
    }

    console.warn("⚠️ Next button not found");
    return false;
  }

  // ════════════════════════════════════════════════════════════
  // SECTION 5 — STEP CHANGE OBSERVER
  // ════════════════════════════════════════════════════════════

  /**
   * Wait for Workday to render the next step after clicking Next.
   * Workday is a SPA — it swaps DOM content without a page reload.
   * We watch for the page title to change using MutationObserver.
   */
  function waitForStepChange(currentStep, timeout = 15000) {
    return new Promise((resolve, reject) => {
      const start    = Date.now();
      const observer = new MutationObserver(() => {
        const newStep = getCurrentStep();
        if (newStep !== currentStep && newStep !== 0) {
          observer.disconnect();
          console.log(`✅ Step changed to: ${newStep}`);
          resolve(newStep);
        }
        if (Date.now() - start > timeout) {
          observer.disconnect();
          reject(new Error("Step change timeout"));
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree:   true,
      });
    });
  }

  // ════════════════════════════════════════════════════════════
  // SECTION 6 — MAIN RUNNER
  // ════════════════════════════════════════════════════════════

  async function run() {
    let step = getCurrentStep();
    console.log(`📍 Detected starting step: ${step}`);

    // If we land on an unknown step, wait a moment and retry
    if (step === 0) {
      await delay(2000);
      step = getCurrentStep();
    }

    const handlers = {
      1: step1_MyInformation,
      2: step2_MyExperience,
      3: step3_AppQuestions,
      4: step4_SelfIdentify,
    };

    // Run handler for each step sequentially
    while (step >= 1 && step <= 4) {
      const handler = handlers[step];
      if (handler) {
        await handler();
      } else {
        console.warn(`⚠️ No handler for step ${step}`);
      }

      await delay(800);

      // Click Next to advance
      const clicked = await clickNextButton();
      if (!clicked) {
        showToast(`⚠️ Could not advance from step ${step}. Click Next manually.`, false);
        break;
      }

      // Wait for next step to load
      try {
        step = await waitForStepChange(step);
        await delay(1000); // let new step fully render
      } catch (e) {
        console.warn("⚠️ Step change timeout — retrying step detection");
        await delay(3000);
        step = getCurrentStep();
                if (step === 99) {
          console.log("✅ Reached Review page");
          break;
        }
        if (step === 0) {
          showToast("⚠️ Lost track of step. Check the form.", false);
          break;
        }
      }
    }

    // ── Review Page ──────────────────────────────────────────
    if (step === 99) {
      await delay(1000);
      console.log("📋 Review page — scanning for empty fields...");

      // Check for any error banners
      const errors = wdQueryAll(
        '[data-automation-id="validationError"], ' +
        '[class*="error"], [class*="invalid"], ' +
        '[aria-invalid="true"]'
      );

      if (errors.length > 0) {
        const msgs = [...errors].map(e => e.textContent?.trim().slice(0, 60));
        console.warn("⚠️ Validation errors found:", msgs);
        showToast(`⚠️ ${errors.length} field(s) need attention`, false);
      } else {
        showToast("✅ Workday form complete! Review & Submit.");
      }
    }
  }

  // ── Start ────────────────────────────────────────────────────
  try {
    await run();
  } catch (e) {
    console.error("❌ Workday AutoFill error:", e.message);
    showToast("❌ AutoFill error: " + e.message, false);
  }

})(); // end WORKDAY_AUTOFILL

          

