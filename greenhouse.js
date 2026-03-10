/**
 * ============================================================
 * greenhouse.js — Greenhouse ATS AutoFill
 * Handles: boards.greenhouse.io, grnh.se links
 * ============================================================
 */

(async function GREENHOUSE_AUTOFILL() {
  const {
    delay, fillField, findByLabel, setNativeValue,
    setSelectValue, clickRadio, attachResume,
    answerQABank, handleCheckboxes, showToast
  } = window.AUTOFILL_CORE;
  const P = window.__AUTOFILL_PROFILE__;

  console.log("🚀 Greenhouse AutoFill starting...");

  // ── STEP 1: Attach Resume ────────────────────────────────────
  await attachResume('input#resume, input[type="file"][id*="resume" i]');
  await delay(1500);

  // ── STEP 2: Basic fields — Greenhouse uses id patterns ───────
  const basicFields = [
    ['#first_name, input[name="job_application[first_name]"]',                P.firstName],
    ['#last_name, input[name="job_application[last_name]"]',                  P.lastName],
    ['#email, input[name="job_application[email]"]',                          P.email],
    ['#phone, input[name="job_application[phone]"]',                          P.phone],
    ['input[name="job_application[location]"], input[id*="location" i]',      P.location],
    ['input[name="job_application[linkedin_profile_url]"]',                   P.linkedin],
    ['input[name="job_application[website]"], input[id*="website" i]',        P.website],
    ['input[id*="github" i], input[name*="github" i]',                        P.github],
    ['textarea[name="job_application[cover_letter_text]"], textarea#cover_letter_text', P.coverLetter],
  ];

  for (const [sel, val] of basicFields) {
    if (!val) continue;
    const el = document.querySelector(sel);
    if (el) { fillField(el, val); await delay(80); }
  }

  // ── STEP 3: Custom questions (Greenhouse uses .field divs) ───
  async function fillGreenhouseCustomQuestions() {
    const questions = document.querySelectorAll(
      ".field, .custom-field, [class*='application-question'], .application--field"
    );

    for (const q of questions) {
      const labelText = q.querySelector("label, .field-label")?.textContent?.toLowerCase()?.trim() || "";
      if (!labelText) continue;

      const input    = q.querySelector("input:not([type='file']):not([type='radio']):not([type='checkbox'])");
      const textarea = q.querySelector("textarea");
      const select   = q.querySelector("select");
      const radios   = q.querySelectorAll('input[type="radio"]');
      const checkbox = q.querySelector('input[type="checkbox"]');

      // Match to profile Q&A bank
      const match = P.qa.find(item => labelText.includes(item.q.toLowerCase()));

      if (match) {
        const answer = match.a === "COVER" ? P.coverLetter : match.a;
        if (select) { setSelectValue(select, answer); }
        else if (radios.length) {
          for (const r of radios) {
            const rl =
              document.querySelector(`label[for="${r.id}"]`) ||
              r.closest("label") || r.parentElement;
            if (rl?.textContent?.trim().toLowerCase().includes(answer.toLowerCase())) {
              r.click(); break;
            }
          }
        }
        else if (textarea) { setNativeValue(textarea, answer); }
        else if (input)    { setNativeValue(input, answer);    }
        else if (checkbox) { checkbox.click(); }
        await delay(80);
        continue;
      }

      // Fallback autofill from profile keys
      if (labelText.includes("cover") || labelText.includes("additional")) {
        if (textarea) setNativeValue(textarea, P.coverLetter);
        else if (input) setNativeValue(input, P.coverLetter);
      }
      else if (labelText.includes("salary") || labelText.includes("compensation")) {
        if (input) setNativeValue(input, P.salary);
      }
      else if (labelText.includes("linkedin")) {
        if (input) setNativeValue(input, P.linkedin);
      }
      else if (labelText.includes("github")) {
        if (input) setNativeValue(input, P.github);
      }
      else if (labelText.includes("start") || labelText.includes("available")) {
        if (input) setNativeValue(input, P.noticePeriod);
      }
    }
  }

  await fillGreenhouseCustomQuestions();
  await delay(300);

  // ── STEP 4: EEO Section ───────────────────────────────────────
  function fillGreenhouseEEO() {
    // Gender
    const genderSel = document.querySelector(
      'select[name*="gender"], select[id*="gender"], #job_application_gender_id'
    );
    if (genderSel) setSelectValue(genderSel, P.gender);

    // Race / Ethnicity
    const raceSel = document.querySelector(
      'select[name*="race"], select[id*="race"], #job_application_race_id'
    );
    if (raceSel) setSelectValue(raceSel, P.race);

    // Veteran
    const vetSel = document.querySelector(
      'select[name*="veteran"], select[id*="veteran"], #job_application_veteran_status_id'
    );
    if (vetSel) setSelectValue(vetSel, "I am not a protected veteran");

    // Disability
    const disSel = document.querySelector(
      'select[name*="disability"], select[id*="disability"], #job_application_disability_status_id'
    );
    if (disSel) setSelectValue(disSel, "No, I don't have a disability");
  }

  fillGreenhouseEEO();

  // ── STEP 5: GDPR Consent checkboxes ──────────────────────────
  function handleGreenhouseGDPR() {
    const gdprBoxes = document.querySelectorAll(
      'input[type="checkbox"][id*="gdpr"], ' +
      'input[type="checkbox"][id*="consent"], ' +
      'input[type="checkbox"][id*="privacy"], ' +
      'input[type="checkbox"][id*="agree"]'
    );
    gdprBoxes.forEach(cb => {
      if (!cb.checked) {
        cb.click();
        console.log("✅ GDPR checkbox checked");
      }
    });
    // Also handle generic consent boxes
    handleCheckboxes();
  }

  handleGreenhouseGDPR();

  // ── STEP 6: Location autocomplete (Greenhouse also uses Places)
  async function fillGreenhouseLocation() {
    const locInput = document.querySelector(
      'input[id*="location" i], input[name*="location" i], input[placeholder*="city" i]'
    );
    if (!locInput || locInput.value) return;
    locInput.focus();
    for (const char of P.city) {
      locInput.value += char;
      locInput.dispatchEvent(new InputEvent("input", { bubbles: true }));
      await delay(50);
    }
    await delay(1000);
    const suggestion = document.querySelector(".pac-item, [class*='autocomplete'] li");
    if (suggestion) { suggestion.click(); }
    else { setNativeValue(locInput, P.location); }
  }

  await fillGreenhouseLocation();

  // ── STEP 7: Validate ─────────────────────────────────────────
  await delay(500);
  showToast("✅ Greenhouse form filled! Review & submit.");
  console.log("✅ Greenhouse AutoFill complete");
})();
