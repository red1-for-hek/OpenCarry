/**
 * Content script (Phase 2 wiring only).
 *
 * Phase 3 will implement the real capture flow: the page's conversation
 * text is UNTRUSTED DATA — it will be extracted as text and stored as
 * text, never executed and never rendered as HTML in the popup.
 *
 * For now the script only proves injection + messaging works: it answers
 * a ping and does nothing else. It is injected programmatically on user
 * action (decision D003 — activeTab, not host-wide registration).
 */

chrome.runtime.onMessage.addListener((msg: unknown, _sender, sendResponse) => {
  const m = (msg ?? {}) as { type?: string };
  if (m.type === 'opencarry:ping') {
    sendResponse({ ok: true, from: 'opencarry-content' });
  }
  return false;
});
