/**
 * In-page conversation extractor + chat-input filler (content script).
 *
 * Hard rules honored here:
 *  - Page text is UNTRUSTED DATA: we only ever read textContent — never
 *    innerHTML, never eval, never Function. Extracted strings travel as
 *    plain strings and are rendered in the popup via textContent only.
 *  - The filler only writes text into the chat input box. It NEVER clicks
 *    a send button and NEVER synthesizes Enter (rule 6). The human sends.
 *
 * Strategy tiers, tried in order:
 *  1. site adapter — per-host selector lists (multi-candidate, UIs change);
 *  2. role attribute — [data-message-author-role="user|assistant"], a
 *     convention several chat UIs already follow;
 *  3. generic DOM heuristic — find a container whose children look like
 *     message blocks, infer roles by alternation (first turn = user).
 *
 * Selector lists are best-effort and MUST be validated against live sites;
 * misses are reported via the adapter_report issue template. The generic
 * fallback keeps the product working when a site changes or is unknown.
 */

export interface DomTurn {
  role: 'user' | 'assistant';
  text: string;
  /** true when the role was inferred by alternation, not read from the DOM. */
  roleInferred: boolean;
}

export interface ExtractOutcome {
  site: string;
  strategy: 'adapter' | 'roleattr' | 'generic';
  turns: DomTurn[];
  truncated: boolean;
  inputFound: boolean;
  notes: string[];
}

interface AdapterTier {
  user: readonly string[];
  assistant: readonly string[];
}

interface SiteAdapter {
  hosts: readonly string[];
  name: string;
  tiers: readonly AdapterTier[];
}

/** Multi-candidate selector tiers. First tier with hits wins. */
const ADAPTERS: readonly SiteAdapter[] = [
  {
    name: 'chatgpt',
    hosts: ['chat.openai.com', 'chatgpt.com'],
    tiers: [
      {
        user: ['[data-message-author-role="user"]'],
        assistant: ['[data-message-author-role="assistant"]']
      },
      {
        user: ['div[data-testid^="conversation-turn"]:has(.whitespace-pre-wrap)', '[id^="turn-wrapper-user"]'],
        assistant: ['[data-testid="sender-assistant"]']
      }
    ]
  },
  {
    name: 'claude',
    hosts: ['claude.ai'],
    tiers: [
      {
        user: ['div[data-testid="user-message"]', '.font-user-message'],
        assistant: ['.font-claude-message', 'div[data-is-streaming]']
      }
    ]
  },
  {
    name: 'gemini',
    hosts: ['gemini.google.com', 'aistudio.google.com'],
    tiers: [
      {
        user: ['user-query', 'user-query-content', '.query-content'],
        assistant: ['model-response', 'model-response-content', 'message-content']
      }
    ]
  },
  {
    name: 'deepseek',
    hosts: ['chat.deepseek.com'],
    tiers: [
      {
        user: ['div[class*="d86559c2"] ._f7e9a5f', 'div.ds-message--user'],
        assistant: ['div.ds-markdown', 'div.ds-message--assistant']
      }
    ]
  },
  {
    name: 'copilot',
    hosts: ['copilot.microsoft.com'],
    tiers: [
      {
        user: ['div[data-content="user-message"]', '[data-testid="user-turn"]'],
        assistant: ['div[data-content="ai-message"]', '[data-testid="assistant-turn"]']
      }
    ]
  },
  {
    name: 'perplexity',
    hosts: ['www.perplexity.ai'],
    tiers: [
      {
        user: ['div[data-testid="ask-user-query"]', 'div[id^="ask-"] .col-span-10'],
        assistant: ['div[data-testid="assistant-response"]', '.prose']
      }
    ]
  },
  {
    name: 'kimi',
    hosts: ['kimi.moonshot.cn', 'www.kimi.com'],
    tiers: [
      {
        user: ['div[class*="user-content"]', 'div[class*="UserContent"]'],
        assistant: ['div[class*="assistant-content"]', 'div[class*="AssistantContent"], .markdown-body']
      }
    ]
  },
  {
    name: 'qwen',
    hosts: ['chat.qwen.ai', 'tongyi.aliyun.com'],
    tiers: [
      {
        user: ['div[class*="user-msg"]', 'div[id^="message-user"]'],
        assistant: ['div[class*="assistant-msg"]', 'div[id^="message-assistant"]']
      }
    ]
  },
  {
    name: 'grok',
    hosts: ['grok.com', 'x.com/i/grok'],
    tiers: [
      {
        user: ['div[class*="user_bubble"]', 'div[data-testid="user-message"]'],
        assistant: ['div[class*="assistant_bubble"]', 'div[class*="message-bubble"]']
      }
    ]
  }
];

export const MAX_TURNS = 400;
export const MAX_RAW_CHARS = 300_000;
const MIN_TURN_CHARS = 2;

export function matchAdapter(host: string): SiteAdapter | null {
  const h = host.toLowerCase();
  return ADAPTERS.find((a) => a.hosts.some((host2) => h === host2 || h.endsWith(`.${host2}`) || h.includes(host2))) ?? null;
}

/** textContent, whitespace-normalized. Never innerHTML. */
function textOf(el: Element): string {
  return (el.textContent ?? '').replace(/\s+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
}

/**
 * UI-chrome lines that must never leak into a captured turn: button labels
 * (Copy / Regenerate / Share…), timestamps, model chips, assistant status
 * spinners. Matched as WHOLE lines only — a message that merely contains
 * the word is untouched. This is the fix for "it collects things from the
 * entire screen, not from the chat".
 */
const JUNK_LINES: ReadonlySet<string> = new Set([
  'copy', 'copied', 'copy code', 'edit', 'delete', 'remove', 'pin', 'rename', 'share',
  'regenerate', 'regenerate response', 'retry', 'stop', 'continue', 'like', 'dislike',
  'good response', 'bad response', 'good reply', 'bad reply', 'report', 'branch',
  'new chat', 'new conversation', 'search', 'search the web', 'settings', 'log out',
  'sign out', 'export', 'download', 'upload', 'attach', 'attach file', 'voice', 'send',
  'think', 'thinking', 'read more', 'show more', 'show less', 'expand', 'collapse',
  'run', 'preview', 'close', 'cancel', 'save', 'back', 'next', 'previous', 'more', 'less',
  'menu', 'profile', 'upgrade', 'plan', 'help', 'feedback', 'dark mode', 'light mode',
  'just now', 'a few seconds ago', 'today', 'yesterday', 'you', 'you said',
  // bare model chips (a real message would contain more than the name)
  'gpt-3.5', 'gpt-4', 'gpt-4o', 'gpt-4.5', 'gpt-5', 'o1', 'o3', 'o4-mini', '4o',
  'claude', 'sonnet', 'opus', 'haiku', 'gemini', 'deepseek', 'grok', 'llama', 'mistral',
  'chatgpt', 'copilot', 'perplexity', 'kimi', 'qwen', 'glm'
]);

const JUNK_LINE_RES: readonly RegExp[] = [
  /^\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?$/i, // timestamps 14:32 / 2:32 PM
  /^(?:thinking|searching|analyzing|reasoning|browsing|planning|reflecting)(?: (?:the web|deeply|…))?[….,]*$/i,
  /^\W{1,3}$/u // bare symbols/emoji lines (✓, •, 👍…)
];

const ROLE_PREFIX_RE = /^(?:you said|user said|chatgpt said|claude said|assistant said|copilot said|gemini said|ai said|openai|anthropic|user|assistant)\s*:\s*/i;

function isJunkLine(line: string): boolean {
  const t = line.trim().toLowerCase().replace(/[.。!！?？]+$/, '');
  if (t.length === 0) return false; // blank lines are handled by join, not junk
  if (JUNK_LINES.has(t)) return true;
  return JUNK_LINE_RES.some((re) => re.test(t));
}

/** Drop UI-chrome lines from captured text; strip leading role prefixes. */
export function denoiseText(text: string): string {
  const lines = text.split('\n').filter((l) => !isJunkLine(l));
  const out = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return out.replace(ROLE_PREFIX_RE, '').trim();
}

function visible(el: Element): boolean {
  const cs = (el as HTMLElement).ownerDocument?.defaultView?.getComputedStyle?.(el as HTMLElement);
  if (!cs) return true; // happy-dom / fallback: assume visible
  return cs.display !== 'none' && cs.visibility !== 'hidden';
}

function queryAll(root: ParentNode, selectors: readonly string[]): Element[] {
  for (const sel of selectors) {
    let found: Element[] = [];
    try {
      found = Array.from(root.querySelectorAll(sel));
    } catch {
      continue; // invalid selector for this engine (e.g. :has unsupported)
    }
    if (found.length > 0) return found.filter(visible);
  }
  return [];
}

/** Merge consecutive same-role blocks into one turn. */
export function mergeConsecutive(turns: readonly DomTurn[]): DomTurn[] {
  const out: DomTurn[] = [];
  for (const t of turns) {
    const last = out[out.length - 1];
    if (last && last.role === t.role) {
      last.text = `${last.text}\n\n${t.text}`.trim();
      last.roleInferred = last.roleInferred && t.roleInferred;
    } else {
      out.push({ ...t });
    }
  }
  return out.filter((t) => t.text.length >= MIN_TURN_CHARS);
}

function collectByRole(doc: Document, tier: AdapterTier): DomTurn[] | null {
  const users = queryAll(doc, tier.user);
  const assistants = queryAll(doc, tier.assistant);
  if (users.length === 0 && assistants.length === 0) return null;
  const tagged = sortNodes(
    [
      ...users.map((el) => ({ el, role: 'user' as const })),
      ...assistants.map((el) => ({ el, role: 'assistant' as const }))
    ]
  );
  return tagged.map((t) => ({ role: t.role, text: denoiseText(textOf(t.el)), roleInferred: false }));
}

/** Stable document-order sort using compareDocumentPosition. */
function sortNodes<T extends { el: Element }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const pos = a.el.compareDocumentPosition(b.el);
    return pos & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
  });
}

function collectByRoleAttr(doc: Document): DomTurn[] | null {
  let nodes: Element[] = [];
  try {
    nodes = Array.from(doc.querySelectorAll('[data-message-author-role]')).filter(visible);
  } catch {
    return null;
  }
  if (nodes.length === 0) return null;
  const tagged = sortNodes(
    nodes.map((el) => ({
      el,
      role: (el.getAttribute('data-message-author-role') === 'user' ? 'user' : 'assistant') as 'user' | 'assistant'
    }))
  );
  return tagged.map((t) => ({ role: t.role, text: denoiseText(textOf(t.el)), roleInferred: false }));
}

/**
 * Sidebar / nav / header / footer regions — the usual source of "it captured
 * things from the whole screen". A message container that lives inside one
 * of these is rejected outright.
 */
const CHROME_SELECTOR =
  'nav, aside, header, footer, [role="navigation"], [role="complementary"], [role="banner"], [role="contentinfo"]';

function isInsideChrome(el: Element): boolean {
  try {
    return el.closest(CHROME_SELECTOR) !== null;
  } catch {
    return false;
  }
}

/**
 * Generic heuristic v2 — find the element whose children look like a
 * message list, and NOTHING else. Two tiers:
 *  1. containers with real substance: at least one child >= 120 chars (AI
 *     replies are long) or two children >= 60 chars;
 *  2. homogeneous short-message threads (>= 6 children, all >= 15 chars)
 *     — only consulted when no tier-1 candidate exists.
 * Containers inside nav/aside/header/footer, narrow rails (<280px in a
 * real browser) and many-item/few-substantive lists (sidebar history) are
 * rejected. Chat-side: the caller only reaches here when a chat input box
 * exists, which already separates chats from ordinary pages.
 */
function pickMessageContainer(doc: Document): Element | null {
  const body = doc.body;
  if (!body) return null;

  interface Candidate {
    el: Element;
    texts: string[];
    score: number;
  }
  const collect = (tier1: boolean): Candidate[] => {
    const found: Candidate[] = [];
    const all = body.querySelectorAll('*');
    for (const el of all) {
      if (isInsideChrome(el)) continue;
      if (el.closest('textarea, [contenteditable="true"], [contenteditable="plaintext-only"]')) continue;
      const texts = Array.from(el.children).filter((c) => visible(c)).map((c) => textOf(c));
      if (texts.length < 2) continue;
      const total = texts.reduce((a, b) => a + b.length, 0);
      if (total < 200) continue;
      const long60 = texts.filter((t) => t.length >= 60).length;
      const long120 = texts.filter((t) => t.length >= 120).length;
      if (tier1) {
        if (long120 < 1 && long60 < 2) continue; // needs real substance
      } else {
        if (texts.length < 6 || texts.some((t) => t.length < 15)) continue;
      }
      // Many items, few substantive ones → a list (sidebar history, menu),
      // not a conversation.
      if (texts.length > 14 && long60 / texts.length < 0.4) continue;
      const w = (el as HTMLElement).clientWidth;
      if (w > 0 && w < 280) continue; // real-browser guard: narrow rails are chrome
      const depth = elementDepth(el);
      found.push({ el, texts, score: long60 * 3 + Math.min(total / 1000, 10) + depth * 0.5 });
    }
    return found;
  };

  const pickBest = (list: readonly Candidate[]): Element | null => {
    if (list.length === 0) return null;
    return [...list].sort((a, b) => b.score - a.score)[0]?.el ?? null;
  };

  const tier1 = collect(true);
  if (tier1.length > 0) return pickBest(tier1);
  return pickBest(collect(false));
}

function elementDepth(el: Element): number {
  let d = 0;
  let cur: Element | null = el;
  while (cur && cur !== document.documentElement) {
    d += 1;
    cur = cur.parentElement;
  }
  return d;
}

function turnsFromContainer(container: Element): DomTurn[] {
  const blocks = Array.from(container.children).filter((c) => textOf(c).length >= 20 && visible(c));
  const turns: DomTurn[] = [];
  let expectUser: boolean = true;
  for (const block of blocks) {
    let text = textOf(block);
    // If the block has one dominant child, descend into it (wrapper divs).
    const kids = Array.from(block.children).filter((c) => visible(c));
    if (kids.length > 0) {
      const kidTexts = kids.map((c) => textOf(c));
      const total = text.length;
      const biggest = kidTexts.reduce((a, b) => (b.length > a.length ? b : a), '');
      if (biggest.length >= total * 0.8 && kidTexts.length <= 4) {
        text = biggest;
      }
    }
    // Strip UI chrome lines (buttons, timestamps) captured inside the block.
    text = denoiseText(text);
    if (text.trim().length < 20) continue;
    turns.push({ role: expectUser ? 'user' : 'assistant', text, roleInferred: true });
    expectUser = !expectUser;
  }
  return turns;
}

export function findChatInput(doc: Document): { kind: 'textarea' | 'editable'; el: HTMLElement } | null {
  const tas = Array.from(doc.querySelectorAll('textarea')).filter(visible) as HTMLTextAreaElement[];
  const empty = tas.find((t) => t.disabled === false && t.readOnly === false);
  if (empty) return { kind: 'textarea', el: empty };
  const editables = Array.from(
    doc.querySelectorAll('[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]')
  ).filter(visible) as HTMLElement[];
  const editable = editables.find((e) => e.getAttribute('contenteditable') !== 'false');
  if (editable) return { kind: 'editable', el: editable };
  return null;
}

/**
 * Fill the chat input with the handoff prompt. NEVER sends: no Enter is
 * synthesized, no send button is touched. Returns what happened.
 */
export function fillChatInput(doc: Document, text: string): { ok: boolean; how: string } {
  const input = findChatInput(doc);
  if (!input) return { ok: false, how: 'no chat input found on this page' };
  const el = input.el;
  try {
    el.focus();
  } catch {
    /* focus may fail on synthetic elements; continue */
  }
  try {
    if (input.kind === 'textarea') {
      const setter = Object.getOwnPropertyDescriptor((el as unknown as { constructor: { prototype: unknown } }).constructor.prototype ?? {}, 'value')
        ?.set as ((v: string) => void) | undefined;
      if (setter) setter.call(el, text);
      else (el as HTMLTextAreaElement).value = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return { ok: true, how: 'filled textarea — press Send yourself' };
    }
    // contenteditable: prefer insertText (frameworks listen for beforeinput);
    // VERIFY it really landed, then fall back to textContent + input event.
    const sel = (doc.defaultView as unknown as { getSelection?: () => Selection | null })?.getSelection?.();
    if (sel) {
      const range = doc.createRange();
      range.selectNodeContents(el);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    let inserted = false;
    try {
      inserted = doc.execCommand?.('insertText', false, text) === true;
    } catch {
      inserted = false; // engines may throw instead of returning false
    }
    if (!inserted || !(el.textContent ?? '').includes(text)) {
      el.textContent = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return { ok: true, how: 'filled input box — press Send yourself' };
  } catch (e) {
    return { ok: false, how: `fill failed: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/**
 * Scroll the chat region to the top so virtualized chats load older
 * messages into the DOM before capture. Chat UIs keep only the visible
 * window in the DOM — without this, capture silently starts mid-chat and
 * the handoff loses the beginning ("the prompt has no full context").
 *
 * Bounded and safe: max 12 steps, stops when nothing new loads twice in a
 * row, and the original scroll position is restored afterwards. No-op in
 * test DOMs (no layout metrics).
 */
export async function loadChatHistory(
  doc: Document,
  opts?: { maxSteps?: number; settleMs?: number }
): Promise<{ scrolled: boolean; note: string }> {
  const maxSteps = opts?.maxSteps ?? 12;
  const settleMs = opts?.settleMs ?? 170;
  const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

  // Find the chat scroller: a tall scrollable region holding lots of text.
  let scroller: HTMLElement | null = null;
  try {
    const all = Array.from(doc.body.querySelectorAll('*')) as HTMLElement[];
    let best = 0;
    for (const el of all) {
      const cs = el.ownerDocument?.defaultView?.getComputedStyle?.(el);
      const oy = cs?.overflowY ?? '';
      if (oy !== 'auto' && oy !== 'scroll') continue;
      const span = el.scrollHeight - el.clientHeight;
      if (span > 300 && el.scrollHeight > best) {
        best = el.scrollHeight;
        scroller = el;
      }
    }
  } catch {
    return { scrolled: false, note: '' };
  }
  if (!scroller) return { scrolled: false, note: '' };

  const savedTop = scroller.scrollTop;
  const measure = (): number => (scroller?.textContent ?? '').length;
  let baseline = measure();
  let staleRounds = 0;
  let grew = 0;

  for (let step = 0; step < maxSteps; step++) {
    try {
      scroller.scrollTop = 0;
    } catch {
      break;
    }
    await sleep(settleMs);
    const now = measure();
    if (now - baseline < 200) {
      staleRounds += 1;
      if (staleRounds >= 2) break;
    } else {
      grew += now - baseline;
      staleRounds = 0;
      baseline = now;
    }
  }

  try {
    scroller.scrollTop = savedTop;
  } catch {
    /* restoring is best-effort */
  }
  if (grew < 200) return { scrolled: false, note: '' };
  return { scrolled: true, note: `history scroll-load: +${Math.round(grew / 100) / 10}k chars of older messages` };
}

export function extractConversation(doc: Document, currentHost: string): ExtractOutcome {
  const notes: string[] = [];
  const input = findChatInput(doc);
  const inputFound = input !== null;
  let turns: DomTurn[] | null = null;
  let strategy: ExtractOutcome['strategy'] = 'generic';

  const adapter = matchAdapter(currentHost);
  if (adapter) {
    notes.push(`site adapter: ${adapter.name}`);
    for (const tier of adapter.tiers) {
      turns = collectByRole(doc, tier);
      if (turns && turns.length > 0) {
        strategy = 'adapter';
        break;
      }
    }
  }

  if (!turns || turns.length === 0) {
    const byAttr = collectByRoleAttr(doc);
    if (byAttr && byAttr.length > 0) {
      turns = byAttr;
      strategy = 'roleattr';
      notes.push('used data-message-author-role attribute');
    }
  }

  if (!turns || turns.length === 0) {
    // The generic heuristic only runs when the page actually has a chat
    // input box — that is what separates a chat page from any other page
    // with repeated paragraphs (avoids inventing a fake conversation).
    if (inputFound) {
      const container = pickMessageContainer(doc);
      if (container) {
        turns = turnsFromContainer(container);
        strategy = 'generic';
        notes.push('generic heuristic (roles inferred by alternation)');
      }
    } else {
      notes.push('no chat input box found — generic fallback skipped');
    }
  }

  const merged = mergeConsecutive(turns ?? []);
  let truncated = false;
  let finalTurns = merged;
  if (merged.length > MAX_TURNS) {
    finalTurns = merged.slice(merged.length - MAX_TURNS);
    truncated = true;
  }
  let rawChars = finalTurns.reduce((a, t) => a + t.text.length, 0);
  if (rawChars > MAX_RAW_CHARS) {
    // Keep the newest content when the raw capture is huge.
    const kept: DomTurn[] = [];
    let used = 0;
    for (let i = finalTurns.length - 1; i >= 0; i--) {
      const t = finalTurns[i];
      if (!t) continue;
      if (used + t.text.length > MAX_RAW_CHARS && kept.length > 0) {
        truncated = true;
        break;
      }
      kept.unshift(t);
      used += t.text.length;
    }
    finalTurns = kept;
    rawChars = used;
  }

  if (finalTurns.length === 0 && !inputFound) {
    notes.push('no conversation and no input box found — this page may not be a chat');
  }
  if (adapter && strategy === 'generic') {
    notes.push('adapter selectors missed — generic fallback used');
  }

  return { site: currentHost, strategy, turns: finalTurns, truncated, inputFound, notes };
}
