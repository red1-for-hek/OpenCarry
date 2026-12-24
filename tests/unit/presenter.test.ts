import { describe, expect, it } from 'vitest';
import { computeModel, buildHandoff, HANDOFF_BUDGET_CHARS } from '../../src/popup/presenter';
import { createCapsule } from '../../src/core/schema';
import { mergeFile } from '../../src/core/merge';

const NOW = '2026-12-24T00:00:00.000Z';

describe('computeModel', () => {
  it('handles a missing capsule', () => {
    const m = computeModel(null);
    expect(m.hasCapsule).toBe(false);
    expect(m.warnings).toEqual([]);
  });

  it('warns about the empty defaults of a fresh capsule', () => {
    const m = computeModel(createCapsule('New project', ''));
    expect(m.hasCapsule).toBe(true);
    expect(m.projectName).toBe('New project');
    expect(m.warnings.some((w) => w.includes('Goal is empty'))).toBe(true);
    expect(m.warnings.some((w) => w.includes('Next step is empty'))).toBe(true);
  });

  it('counts files and flags summary-only files', () => {
    const base = mergeFile(createCapsule('x', 'goal'), { path: 'full.ts', content: 'const a = 1;' }, { now: NOW }).capsule;
    const c = mergeFile(base, { path: 'partial.ts', content: 'x', partial: true }, { now: NOW }).capsule;
    const m = computeModel(c);
    expect(m.fileCount).toBe(2);
    expect(m.filesMissingContent).toBe(1);
    expect(m.warnings.some((w) => w.includes('1 file(s) have summaries only'))).toBe(true);
    expect(m.estimatedTokens).toBeGreaterThan(0);
  });
});

describe('buildHandoff', () => {
  it('returns a complete prompt with honest stats', () => {
    const c = mergeFile(createCapsule('x', 'goal'), { path: 'a.ts', content: 'const a = 1;' }, { now: NOW }).capsule;
    const h = buildHandoff(c);
    expect(h.chars).toBe(h.prompt.length);
    expect(h.prompt).toContain('## 1. Role and goal');
    expect(h.overBudget).toBe(false);
  });

  it('uses the shared default budget constant', () => {
    expect(HANDOFF_BUDGET_CHARS).toBe(24000);
  });
});
