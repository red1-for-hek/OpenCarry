/**
 * Popup presenter — pure view-model logic, fully unit-tested (D002: vanilla
 * DOM, so the DOM layer in main.ts stays a thin, untested-by-vitest shell).
 */

import type { Capsule } from '../core/types';
import { buildPromptWithinBudget } from '../core/budget';

export const HANDOFF_BUDGET_CHARS = 24000;

export interface PopupModel {
  hasCapsule: boolean;
  projectName: string;
  fileCount: number;
  filesMissingContent: number;
  estimatedTokens: number;
  warnings: string[];
}

export function computeModel(capsule: Capsule | null): PopupModel {
  if (!capsule) {
    return { hasCapsule: false, projectName: '', fileCount: 0, filesMissingContent: 0, estimatedTokens: 0, warnings: [] };
  }
  const { stats } = buildPromptWithinBudget(capsule, 0);
  const warnings: string[] = [];
  if (capsule.project.goal.trim() === '') warnings.push('Goal is empty — the new AI will ask about it.');
  if (capsule.nextStep.trim() === '') warnings.push('Next step is empty — fill exactly one before handing off.');
  if (capsule.project.constraints.length === 0) warnings.push('No constraints recorded yet.');
  const filesMissingContent = capsule.files.filter((f) => f.content === null).length;
  if (filesMissingContent > 0) {
    warnings.push(`${filesMissingContent} file(s) have summaries only — capture full content before handoff.`);
  }
  return {
    hasCapsule: true,
    projectName: capsule.project.name,
    fileCount: capsule.files.length,
    filesMissingContent,
    estimatedTokens: stats.estimatedTokens,
    warnings
  };
}

export interface HandoffPreview {
  prompt: string;
  chars: number;
  estimatedTokens: number;
  overBudget: boolean;
  dropped: string[];
}

export function buildHandoff(capsule: Capsule, budget: number = HANDOFF_BUDGET_CHARS): HandoffPreview {
  const { prompt, stats } = buildPromptWithinBudget(capsule, budget);
  return {
    prompt,
    chars: stats.chars,
    estimatedTokens: stats.estimatedTokens,
    overBudget: stats.overBudget,
    dropped: stats.dropped
  };
}
