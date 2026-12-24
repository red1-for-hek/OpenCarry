import { describe, expect, it } from 'vitest';
import {
  mergeFile,
  mergeDecisions,
  mergeErrors,
  pushMessages,
  setNextStep,
  applyExtraction
} from '../../src/core/merge';
import { extractFromMessages } from '../../src/core/extract';
import { createCapsule } from '../../src/core/schema';
import type { IncomingFile } from '../../src/core/merge';

const NOW = '2026-12-24T00:00:00.000Z';
const file = (over: Partial<IncomingFile>): IncomingFile => ({
  path: 'src/app.ts',
  content: 'export const a = 1;\n',
  ...over
});

describe('mergeFile — the partial-snippet promise', () => {
  it('creates v1 for a new file', () => {
    const { capsule, logs } = mergeFile(createCapsule('x', 'y'), file({}), { now: NOW });
    expect(capsule.files[0]?.version).toBe(1);
    expect(capsule.files[0]?.content).toBe('export const a = 1;\n');
    expect(logs[0]?.code).toBe('created');
  });

  it('NEVER overwrites a full file with a partial snippet (required case)', () => {
    const base = mergeFile(createCapsule('x', 'y'), file({}), { now: NOW }).capsule;
    const { capsule, logs } = mergeFile(
      base,
      file({ partial: true, content: 'export const a = 1; // ...rest unchanged' })
    );
    expect(capsule.files[0]?.content).toBe('export const a = 1;\n'); // untouched
    expect(capsule.files[0]?.partialAttempts).toBe(1);
    expect(logs[0]?.code).toBe('partial-snippet');
  });

  it('partial snippet for an unknown path creates a v0 placeholder', () => {
    const { capsule, logs } = mergeFile(createCapsule('x', 'y'), file({ partial: true, path: 'new.ts' }));
    expect(capsule.files[0]?.version).toBe(0);
    expect(capsule.files[0]?.content).toBeNull();
    expect(logs[0]?.code).toBe('partial-new-file');
  });

  it('rejects shrink-by-half replacements without a version bump', () => {
    const long = Array.from({ length: 40 }, (_, i) => `line ${i}\n`).join('');
    const base = mergeFile(createCapsule('x', 'y'), file({ content: long }), { now: NOW }).capsule;
    const { capsule, logs } = mergeFile(base, file({ content: 'line 0\n' }));
    expect(capsule.files[0]?.content).toBe(long);
    expect(logs[0]?.code).toBe('rejected-shrink');
  });

  it('allows the same shrink with force or an explicit version bump', () => {
    const long = Array.from({ length: 40 }, (_, i) => `line ${i}\n`).join('');
    const base = mergeFile(createCapsule('x', 'y'), file({ content: long }), { now: NOW }).capsule;
    const forced = mergeFile(base, file({ content: 'tiny\n' }), { now: NOW, force: true });
    expect(forced.capsule.files[0]?.content).toBe('tiny\n');
    expect(forced.logs[0]?.code).toBe('updated');

    const bumped = mergeFile(base, file({ content: 'tiny\n', declaredVersion: 9 }), { now: NOW });
    expect(bumped.capsule.files[0]?.version).toBe(9);
  });
});

describe('mergeFile — versions and duplicate paths (required cases)', () => {
  it('rejects stale declared versions (out-of-order messages)', () => {
    const base = mergeFile(createCapsule('x', 'y'), file({ declaredVersion: 3 }), { now: NOW }).capsule;
    const { capsule, logs } = mergeFile(base, file({ content: 'export const a = 2;\n', declaredVersion: 1 }));
    expect(capsule.files[0]?.content).toBe('export const a = 1;\n');
    expect(logs[0]?.code).toBe('stale-rejected');
  });

  it('flags conflicts when two different contents claim the same version', () => {
    const base = mergeFile(createCapsule('x', 'y'), file({ declaredVersion: 2 }), { now: NOW }).capsule;
    const { capsule, logs } = mergeFile(base, file({ content: 'export const b = 2;\n', declaredVersion: 2 }));
    expect(capsule.files[0]?.content).toBe('export const a = 1;\n');
    expect(logs[0]?.code).toBe('conflict-same-version');
  });

  it('accepts a higher declared version verbatim', () => {
    const base = mergeFile(createCapsule('x', 'y'), file({}), { now: NOW }).capsule;
    const { capsule } = mergeFile(base, file({ content: 'export const a = 2;\n', declaredVersion: 5 }));
    expect(capsule.files[0]?.version).toBe(5);
  });

  it('duplicate path: identical content is a nochange, different content bumps version', () => {
    const base = mergeFile(createCapsule('x', 'y'), file({}), { now: NOW }).capsule;
    const again = mergeFile(base, file({}));
    expect(again.capsule.files[0]?.version).toBe(1);
    expect(again.logs[0]?.code).toBe('nochange');

    const changed = mergeFile(base, file({ content: 'export const a = 2;\n' }));
    expect(changed.capsule.files[0]?.version).toBe(2);
    expect(changed.logs[0]?.code).toBe('updated');
  });

  it('huge file content is stored verbatim (no silent truncation at merge level)', () => {
    const huge = 'x'.repeat(150_000);
    const { capsule } = mergeFile(createCapsule('x', 'y'), file({ content: huge }));
    expect(capsule.files[0]?.content).toHaveLength(150_000);
  });
});

describe('decisions, errors, messages, next step', () => {
  it('dedupes decisions by normalized summary', () => {
    const { capsule, logs } = mergeDecisions(createCapsule('x', 'y'), [
      { summary: 'SQLite over JSON files', rationale: 'queries', date: '2026-12-20' },
      { summary: '  sqlite   over  json  FILES ', rationale: 'dup' }
    ]);
    expect(capsule.decisions).toHaveLength(1);
    expect(capsule.decisions[0]?.rationale).toBe('queries');
    expect(logs[0]?.code).toBe('deduped');
  });

  it('merges errors by symptom and records status transitions', () => {
    const base = mergeErrors(createCapsule('x', 'y'), [{ symptom: '500 on upload', status: 'open' }]).capsule;
    const { capsule, logs } = mergeErrors(base, [{ symptom: '500 on upload', status: 'fixed', fix: 'retry' }]);
    expect(capsule.errors[0]?.status).toBe('fixed');
    expect(capsule.errors[0]?.fix).toBe('retry');
    expect(logs[0]?.code).toBe('status-changed');

    const back = mergeErrors(capsule, [{ symptom: '500 on upload', status: 'open' }]);
    expect(back.capsule.errors[0]?.status).toBe('open'); // regressions allowed, logged
    expect(back.logs[0]?.code).toBe('status-changed');
  });

  it('caps messages and drops the oldest (required: huge conversation)', () => {
    const msgs = Array.from({ length: 20 }, (_, i) => ({ role: 'user' as const, text: `m${i}` }));
    const { capsule, logs } = pushMessages(createCapsule('x', 'y'), msgs);
    expect(capsule.messages).toHaveLength(12);
    expect(capsule.messages[0]?.text).toBe('m8');
    expect(capsule.messages[11]?.text).toBe('m19');
    expect(logs[0]?.code).toBe('dropped-oldest');
  });

  it('replaces the next step only when it actually changes', () => {
    const base = createCapsule('x', 'y');
    const s1 = setNextStep(base, 'add retry to upload_report()');
    expect(s1.logs[0]?.code).toBe('replaced-nextstep');
    const s2 = setNextStep(s1.capsule, 'add retry to upload_report()');
    expect(s2.logs[0]?.code).toBe('kept-nextstep');
  });
});

describe('applyExtraction — end to end', () => {
  it('applies file events and the latest next step from a chat transcript', () => {
    const messages = [
      { role: 'user' as const, text: '请加个重试' },
      {
        role: 'assistant' as const,
        text: [
          'Here is the fix:',
          '',
          '```ts src/main.ts v3',
          'export async function upload() { /* full file */ }',
          '```',
          '',
          'Next: run the tests'
        ].join('\n')
      }
    ];
    const result = applyExtraction(createCapsule('x', 'y'), extractFromMessages(messages), { now: NOW });
    expect(result.capsule.files[0]?.path).toBe('src/main.ts');
    expect(result.capsule.files[0]?.version).toBe(3);
    expect(result.capsule.nextStep).toBe('run the tests');
  });

  it('routes snippet-marker blocks to partial and never guesses paths (required case)', () => {
    const messages = [
      {
        role: 'assistant' as const,
        text: '```ts\nexport function a() {\n  // ... existing code ...\n}\n```'
      }
    ];
    const result = applyExtraction(createCapsule('x', 'y'), extractFromMessages(messages), { now: NOW });
    expect(result.capsule.files).toHaveLength(0); // no path, no guessing
    expect(result.logs.some((l) => l.code === 'unattributed-snippet')).toBe(true);
  });
});
