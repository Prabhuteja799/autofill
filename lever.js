/**
 * ============================================================
 * lever.js — Lever ATS AutoFill
 * Handles: jobs.lever.co applications
 * ============================================================
 */

(async function LEVER_AUTOFILL() {
  const {
    delay, fillField, findByLabel, setNativeValue,
    setSelectValue, clickRadio, attachResume,
    answerQABank, handleCheckboxes, showToast
  } = window.AUTOFILL_CORE;
  const P = window.__AUTOFILL_PROFILE__;

  console.log("🚀 Lever AutoFill starting...");

  // ── STEP 1: Attach Resume ────────────────────────────────────
  await attachResume('#resume-upload-input');
  await delay(1500);

  // ── STEP 2: Basic fields ─────────────────────────────────────
  const basicFields = [
    ['input[name="name"], input[placeholder*="name" i]',          P.fullName],
    ['input[name="email"], input[type="email"]',                   P.email],
    ['input[name="phone"], input[type="tel"]',                     P.phone],
    ['input[name="org"], input[placeholder*="company" i]',        P.company],
    ['input[name="urls[LinkedIn]"]',                               P.linkedin],
    ['input[name="urls[GitHub]"]',                                 P.github],
    ['input[name="urls[Twitter]"]',                                P.twitter],
    ['input[name="urls[Portfolio]"]',                              P.portfolio],
    ['input[name="urls[Other]"]',                                  P.website],
    ['textarea#additional-information, textarea[name="comments"]', P.coverLetter],
  ];

  for (const [sel, val] of basicFields) {
    if (!val) continue;
    const el = document.querySelector(sel);
    if (el) { fillField(el, val); await delay(80); }
  }

  // ── STEP 3: Location — Google Places autocomplete ────────────
  async function fillLeverLocation() {
    const locInput = document.querySelector(
      '#location-input, input[placeholder*="location" i], input[placeholder*="city" i]'
    );
    if (!locInput) return;

    locInput.focus();
    locInput.value = "";
    await delay(100);

    // Type character by character to trigger Places suggestions
    for (const char of P.city) {
      locInput.value += char;
      locInput.dispatchEvent(new InputEvent("input", { bubbles: true, data: char }));
      locInput.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true }));
      await delay(60);
    }
    await delay(1200); // wait for Places API

    // Click first autocomplete suggestion
    const suggestion =
      document.querySelector(".pac-item") ||
      document.querySelector("[class*='autocomplete-item']") ||
      document.querySelector("[class*='suggestion']");

    if (suggestion) {
      suggestion.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      suggestion.click();
      console.log("✅ Location suggestion clicked");
    } else {
      // Fallback: just commit the typed value
      setNativeValue(locInput, P.location);
      locInput.dispatchEvent(new Event("blur", { bubbles: true }));
      console.log("✅ Location typed (no suggestion)");
    }
    await delay(300);
  }

  await fillLeverLocation();

  // ── STEP 4: Custom Q&A Bank ───────────────────────────────────
  await answerQABank();
  await delay(300);

  // ── STEP 5: Checkboxes ────────────────────────────────────────
  handleCheckboxes();

  // ── STEP 6: EEO / Demographic selects ────────────────────────
  function fillLeverEEO() {
    const eeoMap = [
      ["gender",    P.gender],
      ["race",      P.race],
      ["ethnicity", P.ethnicity],
      ["veteran",   "I am not a protected veteran"],
      ["disability","No, I don't have a disability"],
    ];
    for (const [label, value] of eeoMap) {
      const el = findByLabel(label);
      if (el?.tagName === "SELECT") setSelectValue(el, value);
    }
  }
  fillLeverEEO();

  // ── STEP 7: Verify all required fields filled ─────────────────
  await delay(500);
  const missing = [];
  document.querySelectorAll("[required], [aria-required='true']").forEach(el => {
    if (!el.value?.trim() && el.type !== "file") {
      const lbl =
        document.querySelector(`label[for="${el.id}"]`) ||
        el.closest("label") ||
        el.parentElement;
      missing.push(lbl?.textContent?.trim().slice(0, 40) || el.name || el.type);
    }
  });

  if (missing.length) {
    console.warn("⚠️ Still empty required fields:", missing);
    showToast(`⚠️ Check fields: ${missing.slice(0,3).join(", ")}`, false);
  } else {
    showToast("✅ Lever form filled! Review & submit.");
  }

  console.log("✅ Lever AutoFill complete");
})();
