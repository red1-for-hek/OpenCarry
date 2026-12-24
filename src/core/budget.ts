/**
 * Budget: shrink the handoff to fit a chat box, deterministically.
 *
 * Trimming order (fixed, so the same capsule always produces the same
 * prompt): first drop already-fixed errors, then truncate long file
 * contents. Decisions, open errors, the next step and all section headers
 * are never dropped — the skeleton stays complete even under extreme budget.
 */

import type { Capsule } from './types';
import { renderPrompt, FULL_POLICY, UNTRUSTED_MARKER } from './prompt';
import type { RenderPolicy } from './prompt';

export const ESTIMATED_CHARS_PER_TOKEN = 4;

export interface BudgetStats {
  chars: number;
  estimatedTokens: number;
  appliedPolicy: RenderPolicy;
  /** True when even the tightest policy still exceeds the budget. */
  overBudget: boolean;
  dropped: string[];
}

export interface BuildResult {
  prompt: string;
  stats: BudgetStats;
}

const TIERS: readonly { policy: RenderPolicy; drop: string }[] = [
  { policy: FULL_POLICY, drop: '' },
  { policy: { truncateFiles: false, includeFixedErrors: false }, drop: 'fixed errors (kept as count only)' },
  { policy: { truncateFiles: true, includeFixedErrors: false }, drop: `long file contents truncated to ${800} chars` }
];

export function buildPromptWithinBudget(capsule: Capsule, maxChars: number): BuildResult {
  const dropped: string[] = [];
  let last: { prompt: string; policy: RenderPolicy } | null = null;

  for (const tier of TIERS) {
    const prompt = renderPrompt(capsule, tier.policy);
    last = { prompt, policy: tier.policy };
    if (tier.drop) dropped.push(tier.drop);
    if (maxChars <= 0 || prompt.length <= maxChars) {
      return finish(prompt, tier.policy, dropped, false);
    }
  }

  return finish(last?.prompt ?? '', last?.policy ?? FULL_POLICY, dropped, true);
}

function finish(prompt: string, policy: RenderPolicy, dropped: string[], over: boolean): BuildResult {
  return {
    prompt,
    stats: {
      chars: prompt.length,
      estimatedTokens: Math.ceil(prompt.length / ESTIMATED_CHARS_PER_TOKEN),
      appliedPolicy: policy,
      overBudget: over,
      dropped
    }
  };
}

// Re-exported for the UI layer so it never imports prompt.ts directly.
export { UNTRUSTED_MARKER, renderPrompt, FULL_POLICY };
export type { RenderPolicy };
