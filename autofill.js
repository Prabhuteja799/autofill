/**
 * ============================================================
 * autofill.js — Shared Core Utilities
 * Used by: lever.js, greenhouse.js, workday.js, universal.js
 * ============================================================
 */

// Load profile — in Chrome extension this comes from storage,
// as a bookmarklet inject it inline before calling this file.
const PROFILE = window.__AUTOFILL_PROFILE__ || {};

// ─── DELAY ─────────────────────────────────────────────────────
const delay = ms => new Promise(r => setTimeout(r, ms));

// ─── REACT/VUE/ANGULAR SAFE VALUE SETTER ───────────────────────
function setNativeValue(el, value) {
  if (!el) return false;
  try {
    const proto = el.tagName === "TEXTAREA"
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (setter) setter.call(el, value);
    else el.value = value;
  } catch (e) { el.value = value; }

  el.dispatchEvent(new InputEvent("input",  { bubbles: true, data: String(value) }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  el.dispatchEvent(new Event("blur",   { bubbles: true }));
  el.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
  return true;
}

// ─── SELECT SETTER ──────────────────────────────────────────────
function setSelectValue(el, value) {
  if (!el || !value) return false;
  const opts = Array.from(el.options);
  const v = value.toLowerCase();
  const match =
    opts.find(o => o.text.trim().toLowerCase() === v) ||
    opts.find(o => o.text.toLowerCase().includes(v)) ||
    opts.find(o => v.includes(o.text.toLowerCase().replace(/[^a-z]/g, ""))) ||
    opts.find(o => o.value.toLowerCase() === v) ||
    (opts.length > 1 ? opts[1] : null); // skip blank placeholder

  if (!match) { console.warn(`⚠️ No select option matched: "${value}"`); return false; }
  el.value = match.value;
  el.dispatchEvent(new Event("change", { bubbles: true }));
  el.dispatchEvent(new Event("blur",   { bubbles: true }));
  console.log(`✅ Select → "${match.text}"`);
  return true;
}

// ─── CHECKBOX HANDLER ───────────────────────────────────────────
function clickCheckbox(el, shouldCheck = true) {
  if (!el) return false;
  if (el.checked !== shouldCheck) {
    el.click();
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  return true;
}

// ─── FILL FIELD (auto-detects input type) ───────────────────────
function fillField(el, value) {
  if (!el || value === undefined || value === null || value === "") return false;
  if (el.tagName === "SELECT")              return setSelectValue(el, value);
  if (el.type === "checkbox")               return clickCheckbox(el, true);
  if (el.type === "radio") { el.click(); return true; }
  return setNativeValue(el, value);
}

// ─── FIND INPUT BY LABEL TEXT (multi-strategy) ──────────────────
function findByLabel(text, root = document) {
  const t = text.toLowerCase().trim();

  // Strategy 1: abel for="id">
  for (const lbl of root.querySelectorAll("label")) {
    if (lbl.textContent.toLowerCase().includes(t)) {
      const forId = lbl.getAttribute("for");
      const el = forId
        ? root.getElementById(forId)
        : lbl.querySelector("input,select,textarea") || lbl.nextElementSibling;
      if (el && ["INPUT","SELECT","TEXTAREA"].includes(el?.tagName)) return el;
    }
  }
  // Strategy 2: placeholder attribute
  for (const el of root.querySelectorAll("input,textarea")) {
    if (el.placeholder?.toLowerCase().includes(t)) return el;
  }
  // Strategy 3: aria-label
  for (const el of root.querySelectorAll("[aria-label]")) {
    if (el.getAttribute("aria-label").toLowerCase().includes(t)) return el;
  }
  // Strategy 4: name attribute
  for (const el of root.querySelectorAll("input[name],select[name],textarea[name]")) {
    const name = el.name.toLowerCase().replace(/[_\-\[\]]/g, " ");
    if (name.includes(t)) return el;
  }
  // Strategy 5: data-automation-id (Workday)
  const tCompact = t.replace(/\s/g, "");
  for (const el of root.querySelectorAll("[data-automation-id]")) {
    const aid = el.getAttribute("data-automation-id").toLowerCase();
    if (aid.includes(tCompact)) return el.querySelector("input,select,textarea") || el;
  }
  // Strategy 6: preceding sibling/parent text (generic label-less forms)
  for (const el of root.querySelectorAll("input,select,textarea")) {
    const prev = el.previousElementSibling || el.parentElement?.previousElementSibling;
    if (prev?.textContent?.toLowerCase().includes(t)) return el;
  }
  return null;
}

// ─── CLICK RADIO NEAR QUESTION TEXT ─────────────────────────────
function clickRadio(questionText, answerText) {
  const q = questionText.toLowerCase();
  const a = answerText.toLowerCase();

  // Look inside question containers
  const wrappers = document.querySelectorAll(
    "fieldset, .application-question, [class*='question'], " +
    "[class*='form-group'], [class*='field-wrapper'], " +
    "[class*='form-field'], li, .field"
  );

  for (const wrapper of wrappers) {
    if (!wrapper.textContent.toLowerCase().includes(q)) continue;
    const radios = wrapper.querySelectorAll('input[type="radio"]');
    if (!radios.length) continue;

    for (const radio of radios) {
      const lbl =
        document.querySelector(`label[for="${radio.id}"]`) ||
        radio.closest("label") ||
        radio.parentElement;
      const lblText = lbl?.textContent?.trim().toLowerCase() || "";
      if (lblText === a || lblText.includes(a)) {
        radio.click();
        radio.dispatchEvent(new Event("change", { bubbles: true }));
        console.log(`✅ Radio: "${questionText}" → "${answerText}"`);
        return true;
      }
    }
  }

  // Fallback: match answer label text alone
  for (const radio of document.querySelectorAll('input[type="radio"]')) {
    const lbl =
      document.querySelector(`label[for="${radio.id}"]`) ||
      radio.closest("label") ||
      radio.parentElement;
    if (lbl?.textContent?.trim().toLowerCase() === a) {
      radio.click();
      console.log(`✅ Radio fallback → "${answerText}"`);
      return true;
    }
  }

  console.warn(`⚠️ Radio not found: "${questionText}" → "${answerText}"`);
  return false;
}

// ─── ATTACH RESUME FILE ─────────────────────────────────────────
async function attachResume(extraSelector = null) {
  console.log("📎 Downloading resume...");
  let blob;
  try {
    const res = await fetch(PROFILE.resumeUrl, { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    blob = await res.blob();
  } catch (e) {
    console.error("❌ Resume fetch failed:", e.message);
    return false;
  }

  const file = new File([blob], PROFILE.resumeFileName, { type: "application/pdf" });
  const selectors = [
    extraSelector,
    '#resume-upload-input',
    'input[type="file"][name="resume"]',
    'input[type="file"][id*="resume" i]',
    'input[type="file"][class*="resume" i]',
    'input[type="file"][accept*="pdf"]',
    'input[type="file"]',
  ].filter(Boolean);

  for (const sel of selectors) {
    const input = document.querySelector(sel);
    if (!input) continue;
    try {
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      input.dispatchEvent(new Event("input",  { bubbles: true }));
      console.log(`✅ Resume attached via: "${sel}"`);
      await delay(2000);
      return true;
    } catch (e) { console.warn(`⚠️ Attach failed for: ${sel}`, e.message); }
  }

  console.error("❌ Could not find a file input to attach resume");
  return false;
}

// ─── ANSWER Q&A BANK ────────────────────────────────────────────
async function answerQABank() {
  console.log("🎯 Answering Q&A bank...");
  for (const item of (PROFILE.qa || [])) {
    const q = item.q.toLowerCase();
    const a = item.a === "COVER" ? PROFILE.coverLetter : item.a;

    switch (item.type) {
      case "radio":
        clickRadio(q, a);
        break;
      case "select": {
        const el = findByLabel(q);
        if (el?.tagName === "SELECT") setSelectValue(el, a);
        else if (el) fillField(el, a);
        break;
      }
      case "cover":
      case "text":
      default: {
        const el = findByLabel(q);
        if (el) fillField(el, a);
        break;
      }
    }
    await delay(80);
  }
}

// ─── HANDLE CONSENT CHECKBOXES ───────────────────────────────────
function handleCheckboxes() {
  document.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    const lbl =
      document.querySelector(`label[for="${cb.id}"]`) ||
      cb.closest("label") ||
      cb.parentElement;
    const txt = lbl?.textContent?.toLowerCase() || "";
    const shouldCheck =
      txt.includes("consent") ||
      txt.includes("agree") ||
      txt.includes("confirm") ||
      txt.includes("accept") ||
      txt.includes("acknowledge") ||
      txt.includes("terms");
    const shouldUncheck =
      txt.includes("opt out") ||
      txt.includes("do not") ||
      txt.includes("unsubscribe");

    if (shouldCheck && !cb.checked) { cb.click(); console.log(`✅ Checked: "${txt.trim().slice(0,60)}"`); }
    if (shouldUncheck && cb.checked) { cb.click(); console.log(`✅ Unchecked: "${txt.trim().slice(0,60)}"`); }
  });
}

// ─── SHOW RESULT TOAST ──────────────────────────────────────────
function showToast(msg, success = true) {
  const div = document.createElement("div");
  div.textContent = msg;
  div.style.cssText = `
    position:fixed; top:20px; right:20px; z-index:999999;
    background:${success ? "#22c55e" : "#ef4444"};
    color:#fff; padding:12px 20px; border-radius:8px;
    font:600 14px/1.4 sans-serif; box-shadow:0 4px 12px rgba(0,0,0,.3);
    animation: fadeIn .3s ease;
  `;
  document.body.appendChild(div);
  setTimeout(() => div.remove(), 4000);
}

// Export for use in platform scripts
window.AUTOFILL_CORE = {
  delay, setNativeValue, setSelectValue, fillField,
  findByLabel, clickRadio, attachResume,
  answerQABank, handleCheckboxes, showToast
};

console.log("✅ autofill.js core loaded");
