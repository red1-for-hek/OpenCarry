/**
 * Merge rules — the safety core of the product (brief section 5).
 *
 * Promise: a partial code snippet NEVER silently overwrites a full file.
 * Promise: nothing is saved or replaced without a log entry explaining it.
 *
 * All functions are pure: they take a capsule and return a NEW capsule
 * (structuredClone) plus a list of human-readable logs.
 */

import { nowIso } from './schema';
import type { Capsule, Decision, ErrorEntry, MessageExcerpt } from './types';
import type { ExtractResult } from './extract';

export type MergeLogCode =
  | 'created'
  | 'updated'
  | 'nochange'
  | 'conflict-same-version'
  | 'stale-rejected'
  | 'partial-snippet'
  | 'partial-new-file'
  | 'rejected-shrink'
  | 'unattributed-snippet'
  | 'deduped'
  | 'status-changed'
  | 'dropped-oldest'
  | 'replaced-nextstep'
  | 'kept-nextstep';

export interface MergeLog {
  code: MergeLogCode;
  path?: string;
  detail?: string;
}

export interface IncomingFile {
  path: string;
  content: string;
  /** Version the sender claims. Undefined = trust the merge rules. */
  declaredVersion?: number;
  /** True = snippet only; must never replace stored content. */
  partial?: boolean;
  summary?: string;
}

export interface MergeOptions {
  now?: string;
  /** Override the shrink guard for legitimate big refactors. */
  force?: boolean;
}

/** A full replacement that shrinks the file by more than this ratio, without
 *  a version bump, is treated as a suspicious snippet. */
export const SHRINK_REJECT_RATIO = 0.5;

/** How many recent message excerpts the capsule keeps. */
export const MAX_MESSAGES = 12;

function key(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function mergeFile(
  capsule: Capsule,
  incoming: IncomingFile,
  options?: MergeOptions
): { capsule: Capsule; logs: MergeLog[] } {
  const next: Capsule = structuredClone(capsule);
  const logs: MergeLog[] = [];
  const now = options?.now ?? nowIso();
  const path = incoming.path;
  const idx = next.files.findIndex((f) => f.path === path);

  if (incoming.partial) {
    const existing = idx >= 0 ? next.files[idx] : undefined;
    if (existing) {
      existing.partialAttempts += 1;
      existing.updatedAt = now;
      logs.push({ code: 'partial-snippet', path, detail: `snippet kept aside (${existing.partialAttempts} so far)` });
    } else {
      next.files.push({
        path,
        version: 0,
        content: null,
        summary: incoming.summary ?? 'Partial snippet only — full content not captured yet.',
        partialAttempts: 1,
        updatedAt: now
      });
      logs.push({ code: 'partial-new-file', path, detail: 'placeholder created; waiting for full content' });
    }
    next.meta.updatedAt = now;
    return { capsule: next, logs };
  }

  const existing = idx >= 0 ? next.files[idx] : undefined;
  if (!existing) {
    const version = incoming.declaredVersion !== undefined && incoming.declaredVersion > 0 ? incoming.declaredVersion : 1;
    next.files.push({
      path,
      version,
      content: incoming.content,
      summary: incoming.summary ?? '',
      partialAttempts: 0,
      updatedAt: now
    });
    logs.push({ code: 'created', path, detail: `v${version}` });
  } else if (existing.content === incoming.content) {
    logs.push({ code: 'nochange', path });
  } else if (
    incoming.declaredVersion !== undefined &&
    incoming.declaredVersion < existing.version
  ) {
    logs.push({
      code: 'stale-rejected',
      path,
      detail: `incoming v${incoming.declaredVersion} is older than stored v${existing.version}`
    });
  } else if (incoming.declaredVersion !== undefined && incoming.declaredVersion === existing.version) {
    logs.push({
      code: 'conflict-same-version',
      path,
      detail: `two different contents claim v${incoming.declaredVersion}; stored content kept`
    });
  } else if (
    !options?.force &&
    existing.content !== null &&
    incoming.content.length < existing.content.length * SHRINK_REJECT_RATIO &&
    (incoming.declaredVersion === undefined || incoming.declaredVersion <= existing.version)
  ) {
    logs.push({
      code: 'rejected-shrink',
      path,
      detail: `new content (${incoming.content.length} chars) is <50% of stored (${existing.content.length}) without a version bump; pass force:true to override`
    });
  } else {
    const version =
      incoming.declaredVersion !== undefined && incoming.declaredVersion > existing.version
        ? incoming.declaredVersion
        : existing.version + 1;
    next.files[idx] = {
      path: existing.path,
      version,
      content: incoming.content,
      summary: incoming.summary ?? existing.summary,
      partialAttempts: existing.partialAttempts,
      updatedAt: now
    };
    logs.push({ code: 'updated', path, detail: `v${existing.version} -> v${version}` });
  }

  next.meta.updatedAt = now;
  return { capsule: next, logs };
}

export function mergeDecisions(
  capsule: Capsule,
  items: readonly Decision[]
): { capsule: Capsule; logs: MergeLog[] } {
  const next: Capsule = structuredClone(capsule);
  const logs: MergeLog[] = [];
  for (const item of items) {
    const k = key(item.summary);
    if (!k) continue;
    const exists = next.decisions.some((d) => key(d.summary) === k);
    if (exists) {
      logs.push({ code: 'deduped', detail: `decision already recorded: ${item.summary.slice(0, 60)}` });
      continue;
    }
    next.decisions.push({ ...item, summary: item.summary.trim() });
  }
  next.meta.updatedAt = nowIso();
  return { capsule: next, logs };
}

export function mergeErrors(
  capsule: Capsule,
  items: readonly ErrorEntry[]
): { capsule: Capsule; logs: MergeLog[] } {
  const next: Capsule = structuredClone(capsule);
  const logs: MergeLog[] = [];
  for (const item of items) {
    const k = key(item.symptom);
    if (!k) continue;
    const existing = next.errors.find((e) => key(e.symptom) === k);
    if (!existing) {
      next.errors.push({ ...item, symptom: item.symptom.trim() });
      continue;
    }
    if (existing.status !== item.status) {
      existing.status = item.status;
      logs.push({
        code: 'status-changed',
        detail: `"${item.symptom.slice(0, 60)}" is now ${item.status} (regressions allowed)`
      });
    }
    if (!existing.cause && item.cause) existing.cause = item.cause;
    if (!existing.fix && item.fix) existing.fix = item.fix;
  }
  next.meta.updatedAt = nowIso();
  return { capsule: next, logs };
}

export function pushMessages(
  capsule: Capsule,
  items: readonly MessageExcerpt[],
  max: number = MAX_MESSAGES
): { capsule: Capsule; logs: MergeLog[] } {
  const next: Capsule = structuredClone(capsule);
  const logs: MergeLog[] = [];
  for (const item of items) {
    const last = next.messages[next.messages.length - 1];
    if (last && last.role === item.role && last.text === item.text) continue;
    next.messages.push({ role: item.role, text: item.text });
  }
  if (next.messages.length > max) {
    const dropped = next.messages.length - max;
    next.messages = next.messages.slice(next.messages.length - max);
    logs.push({ code: 'dropped-oldest', detail: `${dropped} oldest message excerpt(s) dropped (cap ${max})` });
  }
  next.meta.updatedAt = nowIso();
  return { capsule: next, logs };
}

export function setNextStep(capsule: Capsule, step: string): { capsule: Capsule; logs: MergeLog[] } {
  const next: Capsule = structuredClone(capsule);
  const logs: MergeLog[] = [];
  const trimmed = step.trim();
  if (!trimmed) return { capsule: next, logs };
  if (trimmed === next.nextStep) {
    return { capsule: next, logs: [{ code: 'kept-nextstep', detail: trimmed.slice(0, 60) }] };
  }
  const old = next.nextStep;
  next.nextStep = trimmed;
  next.meta.updatedAt = nowIso();
  logs.push({
    code: 'replaced-nextstep',
    detail: old ? `replaced "${old.slice(0, 50)}" with "${trimmed.slice(0, 50)}"` : `set to "${trimmed.slice(0, 60)}"`
  });
  return { capsule: next, logs };
}

/**
 * One-call convenience for the UI: apply extraction output to a capsule.
 * Unattributed snippets are logged, never guessed into a path. The LAST
 * next-step candidate wins (the most recent instruction).
 */
export function applyExtraction(
  capsule: Capsule,
  extraction: ExtractResult,
  options?: MergeOptions
): { capsule: Capsule; logs: MergeLog[] } {
  let current = capsule;
  const logs: MergeLog[] = [];
  for (const event of extraction.fileEvents) {
    if (event.kind === 'unattributed' || event.path === null) {
      logs.push({
        code: 'unattributed-snippet',
        detail: `${event.content.length} chars without a path — assign it manually, no path guessing`
      });
      continue;
    }
    const result = mergeFile(
      current,
      {
        path: event.path,
        content: event.content,
        declaredVersion: event.declaredVersion,
        partial: event.kind === 'partial'
      },
      options
    );
    current = result.capsule;
    logs.push(...result.logs);
  }
  const latestStep = extraction.nextStepCandidates[extraction.nextStepCandidates.length - 1];
  if (latestStep !== undefined) {
    const result = setNextStep(current, latestStep);
    current = result.capsule;
    logs.push(...result.logs);
  }
  return { capsule: current, logs };
}
