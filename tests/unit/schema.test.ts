import { describe, expect, it } from 'vitest';
import { createCapsule, normalizeCapsule, validateCapsule } from '../../src/core/schema';

describe('schema', () => {
  it('createCapsule produces a valid capsule', () => {
    const issues = validateCapsule(createCapsule('Demo', 'A tiny demo'));
    expect(issues).toEqual([]);
  });

  it('rejects a wrong schemaVersion', () => {
    const c = createCapsule('x', 'y') as unknown as Record<string, unknown>;
    c['schemaVersion'] = 99;
    expect(validateCapsule(c)).toContain('schemaVersion must be 1');
  });

  it('rejects bad shapes with precise messages', () => {
    expect(validateCapsule(null)).toEqual(['capsule must be a JSON object']);
    expect(validateCapsule('nope')).toEqual(['capsule must be a JSON object']);

    const c = createCapsule('x', 'y') as unknown as Record<string, unknown>;
    c['project'] = { name: 42, goal: 'g', stack: '', constraints: [] };
    const issues = validateCapsule(c);
    expect(issues).toContain('project.name must be a string');

    const c2 = createCapsule('x', 'y') as unknown as Record<string, unknown>;
    c2['files'] = [
      { path: '', version: -1, content: null, summary: '', partialAttempts: 0, updatedAt: 'nope' }
    ];
    const issues2 = validateCapsule(c2);
    expect(issues2).toContain('files[0].path must be a non-empty string');
    expect(issues2).toContain('files[0].version must be a non-negative integer');
    expect(issues2).toContain('files[0].updatedAt must be an ISO timestamp');
  });

  it('rejects invalid error status and message roles', () => {
    const c = createCapsule('x', 'y');
    (c as unknown as Record<string, unknown>)['errors'] = [{ symptom: 'boom', status: 'maybe' }];
    (c as unknown as Record<string, unknown>)['messages'] = [{ role: 'system', text: 'hi' }];
    const issues = validateCapsule(c);
    expect(issues).toContain('errors[0].status must be "open" or "fixed"');
    expect(issues).toContain('messages[0].role must be "user" or "assistant"');
  });

  it('normalizeCapsule fills safe defaults', () => {
    const c = normalizeCapsule({
      project: { name: 'P' },
      files: [{ path: 'a.ts', version: 2, content: 'x' }, { garbage: true }],
      messages: [{ role: 'assistant', text: 'hi' }, 'trash']
    });
    expect(c.project.stack).toBe('');
    expect(c.state.works).toEqual([]);
    expect(c.files).toHaveLength(1);
    expect(c.files[0]?.version).toBe(2);
    expect(c.messages).toHaveLength(1);
    expect(validateCapsule(c)).toEqual([]);
  });

  it('normalizeCapsule throws for non-objects', () => {
    expect(() => normalizeCapsule('hello')).toThrow('Capsule must be a JSON object');
  });
});
