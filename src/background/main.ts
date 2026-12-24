/**
 * Background service worker (Phase 2 shell).
 *
 * Responsibilities: own the capsule store, answer get/save messages from the
 * popup, and (Phase 3) route capture results from the content script.
 * No analytics, no remote code, no host permissions.
 */

import { CAPSULE_KEY, createChromeStore, loadCapsule, saveCapsule } from '../shared/storage';
import { createCapsule } from '../core/schema';

const store = createChromeStore(chrome.storage.local);

interface MessageBase {
  type?: string;
}

async function ensureCapsule(): Promise<void> {
  const { capsule } = await loadCapsule(store);
  if (!capsule) {
    await store.set(CAPSULE_KEY, createCapsule('Untitled project', ''));
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void ensureCapsule();
});

chrome.runtime.onMessage.addListener((msg: unknown, _sender, sendResponse) => {
  const m = (msg ?? {}) as MessageBase;

  if (m.type === 'opencarry:getCapsule') {
    void loadCapsule(store).then((r) => sendResponse({ ok: true, capsule: r.capsule, issues: r.issues }));
    return true; // async response
  }

  if (m.type === 'opencarry:saveCapsule') {
    const payload = (msg as { capsule?: unknown }).capsule;
    void saveCapsule(store, payload).then((r) => sendResponse(r));
    return true;
  }

  sendResponse({ ok: false, error: `unknown message type: ${String(m.type)}` });
  return false;
});
