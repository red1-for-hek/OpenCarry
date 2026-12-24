/**
 * Popup DOM shell. All dynamic values go in via textContent — the popup
 * never uses innerHTML with capsule data, so page-derived text can never
 * execute or inject markup here.
 */

import './popup.css';
import type { Capsule } from '../core/types';
import { buildHandoff, computeModel } from './presenter';

interface GetCapsuleResponse {
  ok: boolean;
  capsule: Capsule | null;
  issues?: string[];
}

function el(tag: string, className?: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function render(capsule: Capsule | null, issues: string[]): void {
  const app = document.getElementById('app');
  if (!app) return;
  app.replaceChildren();

  if (!capsule) {
    app.append(el('h1', undefined, 'OpenCarry'));
    app.append(el('p', 'muted', 'No capsule yet. Reload the page or click the OpenCarry icon again.'));
    if (issues.length > 0) app.append(el('p', 'warning', `Storage issues: ${issues.join('; ')}`));
    return;
  }

  const model = computeModel(capsule);
  app.append(el('h1', undefined, 'OpenCarry'));
  app.append(el('p', 'project', model.projectName));
  app.append(el('div', 'row', `Files: ${model.fileCount}`));
  app.append(el('div', 'row', `Estimated prompt size: ~${model.estimatedTokens} tokens`));

  const warnings = el('div', 'warnings');
  for (const w of model.warnings) warnings.append(el('p', 'warning', w));
  app.append(warnings);

  const status = el('p', 'status', '');
  const copyButton = el('button', 'primary', 'Copy handoff prompt');
  copyButton.addEventListener('click', () => {
    const handoff = buildHandoff(capsule);
    void navigator.clipboard
      .writeText(handoff.prompt)
      .then(() => {
        status.textContent = `Copied ${handoff.chars} chars (~${handoff.estimatedTokens} tokens). Paste into the NEW chat.`;
      })
      .catch(() => {
        const fallback = document.createElement('textarea');
        fallback.value = handoff.prompt;
        fallback.readOnly = true;
        app.append(fallback);
        fallback.select();
        status.textContent = 'Clipboard blocked — select the text below and copy manually.';
      });
  });
  app.append(copyButton, status);

  if (issues.length > 0) app.append(el('p', 'warning', `Storage issues: ${issues.join('; ')}`));
}

async function init(): Promise<void> {
  try {
    const res = (await chrome.runtime.sendMessage({ type: 'opencarry:getCapsule' })) as GetCapsuleResponse;
    render(res?.capsule ?? null, res?.issues ?? []);
  } catch (e) {
    render(null, [e instanceof Error ? e.message : String(e)]);
  }
}

void init();
