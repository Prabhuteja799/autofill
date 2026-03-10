/**
 * background.js — Service Worker
 * Handles script injection requests from content.js
 */

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type !== "INJECT_SCRIPTS") return;

  const tabId = sender.tab.id;

  // Inject scripts sequentially — core first, then platform
  (async () => {
    for (const file of msg.scripts) {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: [file],
      });
      // Small gap between injections so core loads before platform
      await new Promise(r => setTimeout(r, 300));
    }
  })();
});
