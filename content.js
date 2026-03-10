/**
 * content.js — Chrome Extension Entry Point
 * Injected on every job page.
 * Loads profile from storage, injects core + platform script.
 */

(async function() {
  const HOST = window.location.hostname.toLowerCase();

  // Detect which platform script to load
  const platformScript =
    HOST.includes("lever.co")           ? "lever.js"      :
    HOST.includes("greenhouse.io")      ? "greenhouse.js" :
    HOST.includes("myworkdayjobs.com") ||
    HOST.includes("workday.com")        ? "workday.js"    :
                                          "universal.js";

  // Only run on recognizable job application pages
  const isApplyPage =
    window.location.href.toLowerCase().includes("apply") ||
    window.location.href.toLowerCase().includes("application") ||
    document.title.toLowerCase().includes("apply") ||
    !!document.querySelector(
      'form[id*="application" i], form[class*="application" i], ' +
      '[data-automation-id="jobPostingApplyButton"], ' +
      'button[id*="submit" i][id*="application" i]'
    );

  if (!isApplyPage) return;

  // Load candidate profile from Chrome storage
  const { profile } = await chrome.storage.local.get("profile");
  if (!profile) {
    console.warn("AutoApply: No profile found. Set it up in the extension popup.");
    return;
  }

  // Inject profile into page context
  window.__AUTOFILL_PROFILE__ = profile;

  // Load scripts in order: core first, then platform
  chrome.runtime.sendMessage({
    type: "INJECT_SCRIPTS",
    scripts: ["autofill.js", platformScript],
  });
})();
