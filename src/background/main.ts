/**
 * Background service worker.
 *
 * Responsibilities: own the capsule store and the last-handoff store, and
 * answer get/save messages from the popup. Capture and fill run in the
 * tab's content script; the popup talks to it directly (activeTab).
 * No analytics, no remote code, no host permissions — everything stays in
 * chrome.storage.local on this machine.
 */

import { CAPSULE_KEY, createChromeStore, loadCapsule, saveCapsule } from '../shared/storage';
import { createCapsule } from '../core/schema';

const store = createChromeStore(chrome.storage.local);

export const LAST_HANDOFF_KEY = 'opencarry.lastHandoff.v1';

export interface LastHandoff {
  prompt: string;
  mode: string;
  sourceSite: string;
  savedAt: string;
}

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

  if (m.type === 'opencarry:saveHandoff') {
    const payload = (msg as { handoff?: unknown }).handoff;
    const candidate = payload as Partial<LastHandoff> | undefined;
    if (
      !candidate ||
      typeof candidate.prompt !== 'string' ||
      candidate.prompt.length === 0 ||
      candidate.prompt.length > 200_000
    ) {
      sendResponse({ ok: false, error: 'invalid handoff payload' });
      return true;
    }
    const handoff: LastHandoff = {
      prompt: candidate.prompt,
      mode: typeof candidate.mode === 'string' ? candidate.mode : 'general',
      sourceSite: typeof candidate.sourceSite === 'string' ? candidate.sourceSite : '',
      savedAt: new Date().toISOString()
    };
    void store.set(LAST_HANDOFF_KEY, handoff).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (m.type === 'opencarry:getHandoff') {
    void store
      .get(LAST_HANDOFF_KEY)
      .then((raw) => sendResponse({ ok: true, handoff: (raw as LastHandoff | undefined) ?? null }));
    return true;
  }

  if (m.type === 'opencarry:clearHandoff') {
    void store.set(LAST_HANDOFF_KEY, null).then(() => sendResponse({ ok: true }));
    return true;
  }

  sendResponse({ ok: false, error: `unknown message type: ${String(m.type)}` });
  return false;
});
