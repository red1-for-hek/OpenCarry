import { describe, expect, it } from 'vitest';
import { buildPromptWithinBudget, ESTIMATED_CHARS_PER_TOKEN } from '../../src/core/budget';
import { createCapsule } from '../../src/core/schema';
import { mergeFile } from '../../src/core/merge';

const NOW = '2026-12-24T00:00:00.000Z';

describe('buildPromptWithinBudget', () => {
  it('small capsule: full policy, no drops, consistent stats', () => {
    const c = mergeFile(createCapsule('x', 'small goal'), { path: 'a.ts', content: 'const a = 1;' }, { now: NOW }).capsule;
    const { prompt, stats } = buildPromptWithinBudget(c, 10000);
    expect(stats.overBudget).toBe(false);
    expect(stats.dropped).toEqual([]);
    expect(stats.chars).toBe(prompt.length);
    expect(stats.estimatedTokens).toBe(Math.ceil(prompt.length / ESTIMATED_CHARS_PER_TOKEN));
    expect(prompt).toContain('const a = 1;');
  });

  it('maxChars <= 0 means no budget (full policy)', () => {
    const long = 'y'.repeat(3000);
    const c = mergeFile(createCapsule('x', 'g'), { path: 'big.ts', content: long }, { now: NOW }).capsule;
    const { prompt, stats } = buildPromptWithinBudget(c, 0);
    expect(stats.overBudget).toBe(false);
    expect(prompt).toContain(long);
  });

  it('oversized file gets truncated with an explicit marker (required: huge files)', () => {
    const huge = 'x'.repeat(30000);
    const c = mergeFile(createCapsule('x', 'g'), { path: 'huge.ts', content: huge }, { now: NOW }).capsule;
    const { prompt, stats } = buildPromptWithinBudget(c, 6000);
    expect(prompt).toContain('…[truncated — 30000 chars total');
    expect(prompt).not.toContain(huge.slice(0, 3000));
    expect(stats.appliedPolicy.truncateFiles).toBe(true);
    expect(stats.overBudget).toBe(false);
    expect(stats.chars).toBeLessThanOrEqual(6000);
  });

  it('extreme budget still renders a complete skeleton with all 8 sections', () => {
    const huge = 'x'.repeat(50000);
    const c = mergeFile(createCapsule('x', 'g'), { path: 'huge.ts', content: huge }, { now: NOW }).capsule;
    const { prompt, stats } = buildPromptWithinBudget(c, 300);
    expect(stats.overBudget).toBe(true);
    for (let i = 1; i <= 8; i++) {
      expect(prompt).toContain(`## ${i}. `);
    }
    expect(prompt).not.toMatch(/undefined|NaN/);
  });

  it('drops are reported, never silent', () => {
    const fixed = { symptom: 'old crash', status: 'fixed' as const, fix: 'guard' };
    const c = createCapsule('x', 'g');
    c.errors.push(fixed);
    const { stats } = buildPromptWithinBudget(c, 120);
    expect(stats.dropped.length).toBeGreaterThan(0);
    expect(stats.dropped.some((d) => d.includes('fixed errors'))).toBe(true);
  });
});
