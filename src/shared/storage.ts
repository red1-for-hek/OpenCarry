/**
 * Capsule storage — Phase 2.
 *
 * A tiny key-value abstraction so the core never touches `chrome.*`:
 * - createMemoryStore: tests and non-extension contexts
 * - createChromeStore: wraps chrome.storage.local (promise-based)
 *
 * loadCapsule validates/normalizes; saveCapsule refuses to store anything
 * that does not pass validateCapsule — bad data never enters the capsule.
 */

import { normalizeCapsule, validateCapsule } from '../core/schema';
import type { Capsule } from '../core/types';

export const CAPSULE_KEY = 'opencarry.capsule.v1';

export interface KeyValueStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

export interface MemoryStore extends KeyValueStore {
  dump(): Record<string, unknown>;
}

export function createMemoryStore(seed: Record<string, unknown> = {}): MemoryStore {
  const data: Record<string, unknown> = { ...seed };
  return {
    get: async (key) => data[key],
    set: async (key, value) => {
      data[key] = value;
    },
    dump: () => ({ ...data })
  };
}

/** Minimal structural type for chrome.storage.local (no chrome global needed). */
export interface ChromeStorageArea {
  get(
    keys: string | string[] | Record<string, unknown> | null,
    callback: (items: Record<string, unknown>) => void
  ): void;
  set(items: Record<string, unknown>, callback?: () => void): void;
}

export function createChromeStore(area: ChromeStorageArea): KeyValueStore {
  return {
    get: (key) =>
      new Promise((resolve, reject) => {
        try {
          area.get(key, (items) => resolve(items[key]));
        } catch (e) {
          reject(e instanceof Error ? e : new Error(String(e)));
        }
      }),
    set: (key, value) =>
      new Promise((resolve, reject) => {
        try {
          area.set({ [key]: value }, () => resolve());
        } catch (e) {
          reject(e instanceof Error ? e : new Error(String(e)));
        }
      })
  };
}

export interface LoadResult {
  capsule: Capsule | null;
  issues: string[];
}

export async function loadCapsule(store: KeyValueStore): Promise<LoadResult> {
  let raw: unknown;
  try {
    raw = await store.get(CAPSULE_KEY);
  } catch (e) {
    return { capsule: null, issues: [`storage read failed: ${e instanceof Error ? e.message : String(e)}`] };
  }
  if (raw === undefined || raw === null) return { capsule: null, issues: [] };
  let capsule: Capsule;
  try {
    capsule = normalizeCapsule(raw);
  } catch (e) {
    return { capsule: null, issues: [e instanceof Error ? e.message : String(e)] };
  }
  const issues = validateCapsule(capsule);
  return { capsule, issues };
}

export interface SaveResult {
  ok: boolean;
  issues: string[];
}

export async function saveCapsule(store: KeyValueStore, capsule: unknown): Promise<SaveResult> {
  const issues = validateCapsule(capsule);
  if (issues.length > 0) return { ok: false, issues };
  await store.set(CAPSULE_KEY, capsule);
  return { ok: true, issues: [] };
}
