import { describe, expect, it } from 'vitest';
import { CAPSULE_KEY, createChromeStore, createMemoryStore, loadCapsule, saveCapsule } from '../../src/shared/storage';
import { createCapsule } from '../../src/core/schema';
import { mergeFile } from '../../src/core/merge';

describe('createMemoryStore', () => {
  it('roundtrips values', async () => {
    const store = createMemoryStore();
    await store.set('k', { a: 1 });
    expect(await store.get('k')).toEqual({ a: 1 });
    expect(await store.get('missing')).toBeUndefined();
    expect(Object.keys(store.dump())).toEqual(['k']);
  });
});

describe('createChromeStore', () => {
  it('wraps a chrome-like callback area', async () => {
    const calls: string[] = [];
    const fakeArea = {
      get: (keys: string | string[] | Record<string, unknown> | null, cb: (items: Record<string, unknown>) => void) => {
        calls.push('get');
        cb({ [String(keys)]: 'v' });
      },
      set: (items: Record<string, unknown>, cb?: () => void) => {
        calls.push(`set:${Object.keys(items).join(',')}`);
        cb?.();
      }
    };
    const store = createChromeStore(fakeArea);
    expect(await store.get('someKey')).toBe('v');
    await store.set('someKey', 42);
    expect(calls).toEqual(['get', 'set:someKey']);
  });

  it('propagates thrown sync errors as rejections', async () => {
    const boom = {
      get: () => {
        throw new Error('nope');
      },
      set: () => {
        throw new Error('nope');
      }
    };
    const store = createChromeStore(boom);
    await expect(store.get('k')).rejects.toThrow('nope');
    await expect(store.set('k', 1)).rejects.toThrow('nope');
  });
});

describe('saveCapsule / loadCapsule', () => {
  it('saves a valid capsule and loads it back', async () => {
    const store = createMemoryStore();
    const capsule = mergeFile(createCapsule('Demo', 'goal'), { path: 'a.ts', content: 'const a = 1;' }).capsule;
    const saved = await saveCapsule(store, capsule);
    expect(saved).toEqual({ ok: true, issues: [] });

    const loaded = await loadCapsule(store);
    expect(loaded.capsule?.project.name).toBe('Demo');
    expect(loaded.issues).toEqual([]);
  });

  it('refuses to store an invalid capsule (bad data never enters storage)', async () => {
    const store = createMemoryStore();
    const bad = { schemaVersion: 1, project: 'not-an-object' };
    const saved = await saveCapsule(store, bad);
    expect(saved.ok).toBe(false);
    expect(saved.issues).toContain('project must be an object');
    expect(store.dump()[CAPSULE_KEY]).toBeUndefined();
  });

  it('returns null for an empty store', async () => {
    const loaded = await loadCapsule(createMemoryStore());
    expect(loaded.capsule).toBeNull();
    expect(loaded.issues).toEqual([]);
  });

  it('survives corrupt stored data with an issue report, not a crash', async () => {
    const store = createMemoryStore({ [CAPSULE_KEY]: 'garbage-string' });
    const loaded = await loadCapsule(store);
    expect(loaded.capsule).toBeNull();
    expect(loaded.issues[0]).toContain('Capsule must be a JSON object');
  });
});
