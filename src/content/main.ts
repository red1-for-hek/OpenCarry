/**
 * Content script — message surface for capture and fill.
 *
 * Injected programmatically on user action (activeTab, decision D003):
 * the popup calls chrome.scripting.executeScript with content.js, then
 * sends messages. Page text is untrusted: everything extracted here is
 * plain text (textContent only) and is passed back as data — never
 * executed, never rendered as HTML anywhere.
 */

import { extractConversation, fillChatInput, loadChatHistory } from './extract-dom';

interface PingResponse {
  ok: boolean;
  from: string;
}

export interface CaptureResponse {
  ok: boolean;
  site: string;
  strategy: string;
  turns: { role: 'user' | 'assistant'; text: string; roleInferred: boolean }[];
  truncated: boolean;
  inputFound: boolean;
  notes: string[];
  error?: string;
}

// Inject-once guard: the popup may inject content.js again on a later
// click; a second listener would answer messages twice.
const w = window as unknown as { __opencarryInjected?: boolean };
if (w.__opencarryInjected) {
  // already wired
} else {
  w.__opencarryInjected = true;
  wire();
}

function wire(): void {
  chrome.runtime.onMessage.addListener((msg: unknown, _sender, sendResponse) => {
    const m = (msg ?? {}) as { type?: string; text?: string };

    if (m.type === 'opencarry:ping') {
      const res: PingResponse = { ok: true, from: 'opencarry-content' };
      sendResponse(res);
      return false;
    }

    if (m.type === 'opencarry:capture') {
      // Async work runs in an inner task; the listener itself returns `true`
      // synchronously so the sendResponse channel stays open (Chrome MV3).
      void (async () => {
        // History scroll-load first: virtualized chats only keep the visible
        // messages in the DOM, so older turns must be pulled in before
        // extraction or the handoff silently loses the start of the chat.
        const history = await loadChatHistory(document).catch(() => ({ scrolled: false, note: '' }));
        try {
          const outcome = extractConversation(document, location.host);
          if (history.note) outcome.notes.push(history.note);
          const res: CaptureResponse = {
            ok: true,
            site: outcome.site,
            strategy: outcome.strategy,
            turns: outcome.turns.map((t) => ({ role: t.role, text: t.text, roleInferred: t.roleInferred })),
            truncated: outcome.truncated,
            inputFound: outcome.inputFound,
            notes: outcome.notes
          };
          sendResponse(res);
        } catch (e) {
          const res: CaptureResponse = {
            ok: false,
            site: location.host,
            strategy: 'none',
            turns: [],
            truncated: false,
            inputFound: false,
            notes: [],
            error: e instanceof Error ? e.message : String(e)
          };
          sendResponse(res);
        }
      })();
      return true;
    }

    if (m.type === 'opencarry:fill') {
      const text = typeof m.text === 'string' ? m.text : '';
      if (!text) {
        sendResponse({ ok: false, how: 'no text provided' });
        return true;
      }
      const res = fillChatInput(document, text);
      sendResponse(res);
      return true;
    }

    return false;
  });
}
