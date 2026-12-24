/**
 * OpenCarry popup — the one-click auto flow.
 *
 * Click the icon → the popup immediately captures the conversation on the
 * active tab (activeTab + scripting, granted by the click), builds the
 * adaptive handoff prompt, and offers: Copy, open a target AI, or fill the
 * input box of the chat currently on screen.
 *
 * Safety: every dynamic value is placed with textContent (never innerHTML),
 * so page-derived text can never execute or inject markup here. The fill
 * action writes text into the input box only — it NEVER presses send.
 */

import './popup.css';
import { buildAutoHandoff } from '../core/handoff';
import type { ChatMode } from '../core/classify';
import type { HandoffResult } from '../core/handoff';

interface CaptureResponse {
  ok: boolean;
  site: string;
  strategy: string;
  turns: { role: 'user' | 'assistant'; text: string; roleInferred: boolean }[];
  truncated: boolean;
  inputFound: boolean;
  notes: string[];
  error?: string;
}

interface LastHandoff {
  prompt: string;
  mode: string;
  sourceSite: string;
  savedAt: string;
}

interface TargetAI {
  name: string;
  url: string;
}

const TARGETS: readonly TargetAI[] = [
  { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { name: 'Claude', url: 'https://claude.ai/new' },
  { name: 'Gemini', url: 'https://gemini.google.com/app' },
  { name: 'DeepSeek', url: 'https://chat.deepseek.com/' },
  { name: 'Copilot', url: 'https://copilot.microsoft.com/' },
  { name: 'Perplexity', url: 'https://www.perplexity.ai/' },
  { name: 'Kimi', url: 'https://www.kimi.com/' },
  { name: 'Qwen', url: 'https://chat.qwen.ai/' },
  { name: 'Grok', url: 'https://grok.com/' }
];

const MODES: readonly { value: ChatMode | 'auto'; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'coding', label: 'Coding' },
  { value: 'research', label: 'Research' },
  { value: 'filegen', label: 'Writing' },
  { value: 'general', label: 'Chat' }
];

interface State {
  turns: CaptureResponse['turns'];
  site: string;
  notes: string[];
  handoff: HandoffResult | null;
  forceMode: ChatMode | 'auto';
  lastHandoff: LastHandoff | null;
  inputFound: boolean;
}

const state: State = { turns: [], site: '', notes: [], handoff: null, forceMode: 'auto', lastHandoff: null, inputFound: false };

function el(tag: string, className?: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function app(): HTMLElement {
  return document.getElementById('app') as HTMLElement;
}

function setStatus(text: string, kind: 'info' | 'warn' | 'error' = 'info'): void {
  const bar = document.getElementById('status-bar');
  if (!bar) return;
  bar.textContent = text;
  bar.className = `status-bar ${kind}`;
}

/** Inject content.js into the given tab (requires activeTab — granted by the icon click). */
async function ensureContentScript(tabId: number): Promise<boolean> {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    return true;
  } catch {
    return false;
  }
}

async function captureTurns(tabId: number): Promise<CaptureResponse | null> {
  const injected = await ensureContentScript(tabId);
  if (!injected) return null;
  try {
    const res = (await chrome.tabs.sendMessage(tabId, { type: 'opencarry:capture' })) as CaptureResponse | undefined;
    return res ?? null;
  } catch {
    return null;
  }
}

function rebuild(): void {
  if (state.turns.length === 0) {
    state.handoff = null;
    return;
  }
  const opts = state.forceMode === 'auto' ? {} : { forceMode: state.forceMode };
  state.handoff = buildAutoHandoff(state.turns, opts);
}

function renderModeChips(): HTMLElement {
  const row = el('div', 'chip-row');
  for (const m of MODES) {
    const chip = el('button', `chip${state.forceMode === m.value ? ' chip-active' : ''}`, m.label);
    chip.addEventListener('click', () => {
      state.forceMode = m.value;
      rebuild();
      renderAll();
    });
    row.append(chip);
  }
  return row;
}

function renderPreview(): HTMLElement {
  const wrap = el('div', 'preview-wrap');
  if (!state.handoff) return wrap;
  const pre = el('pre', 'preview');
  const head = state.handoff.prompt.slice(0, 2400);
  pre.textContent = head.length < state.handoff.prompt.length ? `${head}\n…[preview cut — the full prompt is copied, ${state.handoff.promptChars} chars]` : head;
  wrap.append(pre);
  return wrap;
}

function copyHandoff(): void {
  if (!state.handoff) return;
  const prompt = state.handoff.prompt;
  void navigator.clipboard
    .writeText(prompt)
    .then(() => setStatus(`Copied ${prompt.length} chars (~${state.handoff?.estimatedTokens ?? 0} tokens). Paste into the NEW chat.`, 'info'))
    .catch(() => {
      const appEl = app();
      const ta = document.createElement('textarea');
      ta.value = prompt;
      ta.readOnly = true;
      ta.className = 'fallback-copy';
      appEl.append(ta);
      ta.select();
      setStatus('Clipboard blocked — select the text below and copy manually.', 'warn');
    });
}

async function fillHere(): Promise<void> {
  if (!state.handoff && !state.lastHandoff) return;
  const prompt = state.handoff?.prompt ?? state.lastHandoff?.prompt ?? '';
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  const injected = await ensureContentScript(tab.id);
  if (!injected) {
    setStatus('This page blocks extensions (browser system page). Open a chat page first.', 'error');
    return;
  }
  try {
    const res = (await chrome.tabs.sendMessage(tab.id, { type: 'opencarry:fill', text: prompt })) as { ok: boolean; how: string };
    if (res?.ok) setStatus(`Input box filled — press Send yourself (OpenCarry never sends).`, 'info');
    else setStatus(`Could not fill: ${res?.how ?? 'unknown reason'}`, 'warn');
  } catch (e) {
    setStatus(`Could not fill: ${e instanceof Error ? e.message : String(e)}`, 'warn');
  }
}

function openTarget(target: TargetAI): void {
  if (!state.handoff) return;
  void chrome.runtime
    .sendMessage({
      type: 'opencarry:saveHandoff',
      handoff: { prompt: state.handoff.prompt, mode: state.handoff.mode, sourceSite: state.site }
    })
    .then(() => chrome.tabs.create({ url: target.url }))
    .then(() => window.close());
}

function renderCaptured(): void {
  const root = app();
  root.replaceChildren();

  const h = state.handoff;
  if (!h) return;

  const metaBits = [
    `${state.turns.length} turn(s)`,
    `mode: ${h.mode}${h.modeWasForced ? '' : ` (~${Math.round(h.classify.confidence * 100)}%)`}`,
    `${h.keyFacts.length} key fact(s)`,
    `~${h.estimatedTokens} tokens`
  ];
  root.append(el('p', 'meta', metaBits.join(' · ')));

  for (const w of h.warnings) root.append(el('p', 'warning', w));
  if (state.notes.length > 0) root.append(el('p', 'note', state.notes.join(' · ')));

  root.append(renderModeChips());

  const copyBtn = el('button', 'primary', '1 · Copy handoff prompt');
  copyBtn.addEventListener('click', copyHandoff);
  root.append(copyBtn);

  root.append(renderPreview());

  root.append(el('p', 'section-label', '2 · Continue on another AI (opens in a new tab)'));
  const grid = el('div', 'target-grid');
  for (const t of TARGETS) {
    const b = el('button', 'target', t.name);
    b.addEventListener('click', () => openTarget(t));
    grid.append(b);
  }
  root.append(grid);

  if (state.inputFound) {
    const fillBtn = el('button', 'secondary', "Fill THIS chat's input box instead");
    fillBtn.addEventListener('click', () => void fillHere());
    root.append(fillBtn);
  }

  root.append(el('p', 'privacy', 'Runs 100% locally — no account, no server, no analytics. Secrets are redacted before the prompt is built.'));
}

function renderEmptyCapture(): void {
  const root = app();
  root.replaceChildren();

  const hasLast = state.lastHandoff !== null;
  if (hasLast && state.inputFound) {
    root.append(el('p', 'meta', 'No conversation captured on this page — looks like a fresh chat. Carry the LAST handoff over:'));
    const fillBtn = el('button', 'primary', "1 · Fill this chat's input box");
    fillBtn.addEventListener('click', () => void fillHere());
    root.append(fillBtn);
    const copyBtn = el('button', 'secondary', 'Or copy the handoff prompt');
    copyBtn.addEventListener('click', copyHandoffFromLast);
    root.append(copyBtn);
    setStatus(`Handoff from ${state.lastHandoff?.sourceSite || 'previous chat'} ready — press Send yourself after filling.`, 'info');
  } else {
    root.append(
      el(
        'p',
        'warning',
        'No conversation found on this page. Open a chat (ChatGPT, Claude, Gemini, DeepSeek…) with messages on screen, then click OpenCarry again.'
      )
    );
    if (hasLast) {
      const copyBtn = el('button', 'secondary', 'Copy last handoff prompt instead');
      copyBtn.addEventListener('click', copyHandoffFromLast);
      root.append(copyBtn);
    }
  }
  root.append(el('p', 'privacy', 'Runs 100% locally — no account, no server, no analytics.'));
}

function copyHandoffFromLast(): void {
  const prompt = state.lastHandoff?.prompt;
  if (!prompt) return;
  void navigator.clipboard
    .writeText(prompt)
    .then(() => setStatus(`Copied last handoff (${prompt.length} chars).`, 'info'))
    .catch(() => setStatus('Clipboard blocked — this browser blocked write access; reopen the popup and try again.', 'warn'));
}

function renderAll(): void {
  if (state.turns.length > 0) renderCaptured();
  else renderEmptyCapture();
}

async function loadLastHandoff(): Promise<void> {
  try {
    const res = (await chrome.runtime.sendMessage({ type: 'opencarry:getHandoff' })) as { ok: boolean; handoff: LastHandoff | null };
    state.lastHandoff = res?.handoff ?? null;
  } catch {
    state.lastHandoff = null;
  }
}

async function init(): Promise<void> {
  setStatus('Capturing this conversation…', 'info');
  await loadLastHandoff();

  let tab: chrome.tabs.Tab | undefined;
  try {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  } catch {
    /* not a real tab context */
  }

  const res = tab?.id ? await captureTurns(tab.id) : null;
  if (!res) {
    state.turns = [];
    state.notes = ['could not attach to this tab (system page or protected page)'];
    renderAll();
    setStatus('Open a chat page (ChatGPT, Claude, Gemini…), then click OpenCarry.', 'error');
    return;
  }

  state.turns = res.ok ? res.turns : [];
  state.site = res.site;
  state.notes = res.notes;
  state.inputFound = res.inputFound;
  if (res.error) state.notes.push(`capture error: ${res.error}`);
  rebuild();
  renderAll();
  if (state.turns.length > 0 && state.handoff) {
    setStatus(`Captured ${state.turns.length} turn(s) from ${res.site || 'this page'} — review, then copy.`, 'info');
  } else {
    renderAll();
    setStatus(state.lastHandoff ? 'Nothing captured here — you can carry the last handoff instead.' : 'Nothing captured on this page.', 'warn');
  }
}

void init();
