// @vitest-environment happy-dom
/**
 * DOM extractor tests against synthetic chat pages (happy-dom).
 * NOTE: these validate the extraction LOGIC, not live site markup —
 * live-site selector truth comes from user adapter reports.
 */
import { describe, expect, it } from 'vitest';
import {
  extractConversation,
  findChatInput,
  fillChatInput,
  matchAdapter,
  mergeConsecutive
} from '../../src/content/extract-dom';
import type { DomTurn } from '../../src/content/extract-dom';

function pageWith(html: string): Document {
  const doc = document.implementation.createHTMLDocument('test');
  doc.body.innerHTML = html;
  return doc;
}

function chatShell(messages: { role: string; text: string }[], attr = 'data-message-author-role'): string {
  return (
    `<textarea id="chat-input" aria-label="prompt"></textarea>` +
    messages.map((m) => `<div ${attr}="${m.role}"><div>${m.text}</div></div>`).join('')
  );
}

describe('matchAdapter', () => {
  it('matches known hosts case-insensitively', () => {
    expect(matchAdapter('chatgpt.com')?.name).toBe('chatgpt');
    expect(matchAdapter('claude.ai')?.name).toBe('claude');
    expect(matchAdapter('CHAT.DEEPSEEK.COM')?.name).toBe('deepseek');
  });

  it('returns null for unknown hosts', () => {
    expect(matchAdapter('example.org')).toBeNull();
  });
});

describe('mergeConsecutive', () => {
  it('merges same-role neighbors and drops near-empty blocks', () => {
    const turns: DomTurn[] = [
      { role: 'user', text: 'hello there', roleInferred: true },
      { role: 'user', text: 'second part', roleInferred: true },
      { role: 'assistant', text: '  ', roleInferred: true },
      { role: 'assistant', text: 'reply body', roleInferred: true }
    ];
    const merged = mergeConsecutive(turns);
    expect(merged).toHaveLength(2);
    expect(merged[0]?.text).toContain('second part');
  });
});

describe('extractConversation — role attribute tier', () => {
  it('extracts turns in document order from data-message-author-role', () => {
    const doc = pageWith(
      chatShell([
        { role: 'user', text: 'Fix my login bug please.' },
        { role: 'assistant', text: 'The bug is in auth.ts, patching now.' }
      ])
    );
    const res = extractConversation(doc, 'somechat.example.org');
    expect(res.strategy).toBe('roleattr');
    expect(res.inputFound).toBe(true);
    expect(res.turns).toHaveLength(2);
    expect(res.turns[0]).toMatchObject({ role: 'user', roleInferred: false });
    expect(res.turns[1]?.text).toContain('auth.ts');
  });
});

describe('extractConversation — adapter tier', () => {
  it('uses site adapter selectors when the host matches (claude-style page)', () => {
    const doc = pageWith(
      `<textarea></textarea>` +
        `<div data-testid="user-message">Summarize this paper.</div>` +
        `<div class="font-claude-message">The paper argues X.</div>`
    );
    const res = extractConversation(doc, 'claude.ai');
    expect(res.strategy).toBe('adapter');
    expect(res.notes.some((n) => n.includes('claude'))).toBe(true);
    expect(res.turns[0]).toMatchObject({ role: 'user' });
    expect(res.turns[1]?.text).toContain('paper argues');
  });
});

describe('extractConversation — generic fallback', () => {
  it('infers roles by alternation on an unknown site', () => {
    const doc = pageWith(
      `<textarea id="box"></textarea>
       <div id="thread">
         <div class="bubble"><p>Can you plan my trip to Japan for April?</p></div>
         <div class="bubble"><p>Sure — here is a 7-day itinerary starting in Tokyo: days 1-2 city and Shibuya, day 3 Hakone with the open-air museum, day 4 Kyoto temples, day 5 Nara deer park, day 6 Osaka food street, day 7 return from Kansai airport. Tell me your pace preference and I will adjust.</p></div>
         <div class="bubble"><p>Make day 3 a rest day please.</p></div>
         <div class="bubble"><p>Done — day 3 is now free for walking around Hakone: morning cable car, relaxed onsen visit in the afternoon, early dinner by the lake. I moved the open-air museum to day 2 evening so nothing is lost.</p></div>
       </div>`
    );
    const res = extractConversation(doc, 'chat.example.org');
    expect(res.strategy).toBe('generic');
    expect(res.turns.length).toBe(4);
    expect(res.turns.every((t) => t.roleInferred)).toBe(true);
    expect(res.turns[0]?.role).toBe('user');
    expect(res.turns[1]?.role).toBe('assistant');
    expect(res.turns[3]?.text).toContain('day 3');
  });

  it('rejects sidebar history lists even when they sit outside nav tags', () => {
    const titles = Array.from({ length: 16 }, (_, i) => `<div class="item">Chat title number ${i + 1}</div>`).join('');
    const doc = pageWith(
      `<textarea></textarea>` +
        `<div class="rail">${titles}</div>` +
        `<div id="thread">
           <div class="bubble"><p>What is the capital of Australia?</p></div>
           <div class="bubble"><p>The capital of Australia is Canberra — not Sydney, which is a common mix-up. Canberra was purpose-built as the capital between the rival cities of Sydney and Melbourne.</p></div>
         </div>`
    );
    const res = extractConversation(doc, 'chat.example.org');
    expect(res.strategy).toBe('generic');
    expect(res.turns.length).toBe(2);
    expect(res.turns[0]?.text).toContain('capital of Australia');
  });

  it('strips UI chrome lines (buttons, timestamps) from captured turns', () => {
    const doc = pageWith(
      `<textarea></textarea>
       <div id="thread">
         <div class="bubble"><p>Explain how DNS resolution works step by step.</p></div>
         <div class="bubble"><p>DNS resolution walks from your resolver to the root servers, then to the TLD servers for the top-level domain, and finally to the authoritative name server that holds the record. Each step caches, which is why changes propagate slowly.\n14:32\nCopy\nRegenerate\nShare\nGood response\n👍</p></div>
       </div>`
    );
    const res = extractConversation(doc, 'chat.example.org');
    const ai = res.turns[1]?.text ?? '';
    expect(ai).toContain('root servers');
    expect(ai).not.toContain('Copy');
    expect(ai).not.toContain('Regenerate');
    expect(ai).not.toContain('14:32');
    expect(ai).not.toContain('Good response');
  });

  it('loadChatHistory is a safe no-op in a DOM without layout metrics', async () => {
    const doc = pageWith(
      `<div id="thread"><div class="bubble"><p>hello there friend</p></div></div>`
    );
    const { loadChatHistory } = await import('../../src/content/extract-dom');
    const res = await loadChatHistory(doc, { maxSteps: 2, settleMs: 1 });
    expect(res.scrolled).toBe(false);
  });

  it('reports a non-chat page honestly', () => {
    const doc = pageWith('<div>just a static landing page with a bit of text</div>');
    const res = extractConversation(doc, 'news.example.org');
    expect(res.turns).toHaveLength(0);
    expect(res.inputFound).toBe(false);
    expect(res.notes.some((n) => n.includes('may not be a chat'))).toBe(true);
  });
});

describe('fillChatInput', () => {
  it('fills a textarea and reports that sending is the user’s job', () => {
    const doc = pageWith('<textarea id="prompt"></textarea>');
    const res = fillChatInput(doc, 'handoff text here');
    expect(res.ok).toBe(true);
    expect(res.how).toContain('press Send yourself');
    const ta = doc.querySelector('textarea');
    expect((ta as HTMLTextAreaElement).value).toBe('handoff text here');
  });

  it('fills a contenteditable box', () => {
    const doc = pageWith('<div id="editor" contenteditable="true"></div>');
    const res = fillChatInput(doc, 'handoff text here');
    expect(res.ok).toBe(true);
    expect(doc.getElementById('editor')?.textContent).toBe('handoff text here');
  });

  it('fails honestly when there is no input box', () => {
    const doc = pageWith('<div>nothing here</div>');
    const res = fillChatInput(doc, 'text');
    expect(res.ok).toBe(false);
    expect(res.how).toContain('no chat input found');
  });
});

describe('findChatInput', () => {
  it('prefers textarea over contenteditable', () => {
    const doc = pageWith('<div contenteditable="true"></div><textarea></textarea>');
    expect(findChatInput(doc)?.kind).toBe('textarea');
  });
});
