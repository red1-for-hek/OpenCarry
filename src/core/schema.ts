import type { Capsule, Decision, ErrorEntry, FileVersion, MessageExcerpt } from './types';

export { CAPSULE_SCHEMA_VERSION } from './types';
import { CAPSULE_SCHEMA_VERSION } from './types';

export function nowIso(): string {
  return new Date().toISOString();
}

export function createCapsule(name: string, goal: string, stack = ''): Capsule {
  const now = nowIso();
  return {
    schemaVersion: CAPSULE_SCHEMA_VERSION,
    project: { name, goal, stack, constraints: [] },
    state: { works: [], broken: [], notStarted: [] },
    decisions: [],
    errors: [],
    files: [],
    nextStep: '',
    messages: [],
    meta: { createdAt: now, updatedAt: now }
  };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TS = /^\d{4}-\d{2}-\d{2}T/;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function checkString(v: unknown, field: string, issues: string[]): boolean {
  if (typeof v !== 'string') {
    issues.push(`${field} must be a string`);
    return false;
  }
  return true;
}

function checkStringArray(v: unknown, field: string, issues: string[]): void {
  if (!Array.isArray(v)) {
    issues.push(`${field} must be an array of strings`);
    return;
  }
  v.forEach((item, i) => {
    if (typeof item !== 'string') issues.push(`${field}[${i}] must be a string`);
  });
}

function checkNonNegativeInt(v: unknown, field: string, issues: string[]): void {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) {
    issues.push(`${field} must be a non-negative integer`);
  }
}

/**
 * Structural validation. Returns a list of issues; empty list = valid.
 * Checks types and shapes, never semantics — the capsule is user data.
 */
export function validateCapsule(value: unknown): string[] {
  const issues: string[] = [];
  if (!isObject(value)) {
    issues.push('capsule must be a JSON object');
    return issues;
  }
  if (value['schemaVersion'] !== CAPSULE_SCHEMA_VERSION) {
    issues.push(`schemaVersion must be ${CAPSULE_SCHEMA_VERSION}`);
  }

  const project = value['project'];
  if (!isObject(project)) {
    issues.push('project must be an object');
  } else {
    checkString(project['name'], 'project.name', issues);
    checkString(project['goal'], 'project.goal', issues);
    checkString(project['stack'], 'project.stack', issues);
    checkStringArray(project['constraints'], 'project.constraints', issues);
  }

  const state = value['state'];
  if (!isObject(state)) {
    issues.push('state must be an object');
  } else {
    checkStringArray(state['works'], 'state.works', issues);
    checkStringArray(state['broken'], 'state.broken', issues);
    checkStringArray(state['notStarted'], 'state.notStarted', issues);
  }

  const decisions = value['decisions'];
  if (!Array.isArray(decisions)) {
    issues.push('decisions must be an array');
  } else {
    decisions.forEach((d, i) => {
      if (!isObject(d)) {
        issues.push(`decisions[${i}] must be an object`);
        return;
      }
      checkString(d['summary'], `decisions[${i}].summary`, issues);
      if (d['rationale'] !== undefined) checkString(d['rationale'], `decisions[${i}].rationale`, issues);
      if (d['date'] !== undefined && (typeof d['date'] !== 'string' || !ISO_DATE.test(d['date']))) {
        issues.push(`decisions[${i}].date must be yyyy-mm-dd`);
      }
    });
  }

  const errors = value['errors'];
  if (!Array.isArray(errors)) {
    issues.push('errors must be an array');
  } else {
    errors.forEach((e, i) => {
      if (!isObject(e)) {
        issues.push(`errors[${i}] must be an object`);
        return;
      }
      checkString(e['symptom'], `errors[${i}].symptom`, issues);
      if (e['status'] !== 'open' && e['status'] !== 'fixed') {
        issues.push(`errors[${i}].status must be "open" or "fixed"`);
      }
      if (e['cause'] !== undefined) checkString(e['cause'], `errors[${i}].cause`, issues);
      if (e['fix'] !== undefined) checkString(e['fix'], `errors[${i}].fix`, issues);
    });
  }

  const files = value['files'];
  if (!Array.isArray(files)) {
    issues.push('files must be an array');
  } else {
    files.forEach((f, i) => {
      if (!isObject(f)) {
        issues.push(`files[${i}] must be an object`);
        return;
      }
      const path = f['path'];
      if (typeof path !== 'string' || path.length === 0) {
        issues.push(`files[${i}].path must be a non-empty string`);
      }
      if (typeof f['version'] !== 'number' || !Number.isInteger(f['version']) || (f['version'] as number) < 0) {
        issues.push(`files[${i}].version must be a non-negative integer`);
      }
      if (f['content'] !== null && typeof f['content'] !== 'string') {
        issues.push(`files[${i}].content must be a string or null`);
      }
      checkString(f['summary'], `files[${i}].summary`, issues);
      checkNonNegativeInt(f['partialAttempts'], `files[${i}].partialAttempts`, issues);
      const updatedAt = f['updatedAt'];
      if (typeof updatedAt !== 'string' || !ISO_TS.test(updatedAt)) {
        issues.push(`files[${i}].updatedAt must be an ISO timestamp`);
      }
    });
  }

  checkString(value['nextStep'], 'nextStep', issues);

  const messages = value['messages'];
  if (!Array.isArray(messages)) {
    issues.push('messages must be an array');
  } else {
    messages.forEach((m, i) => {
      if (!isObject(m)) {
        issues.push(`messages[${i}] must be an object`);
        return;
      }
      if (m['role'] !== 'user' && m['role'] !== 'assistant') {
        issues.push(`messages[${i}].role must be "user" or "assistant"`);
      }
      checkString(m['text'], `messages[${i}].text`, issues);
    });
  }

  const meta = value['meta'];
  if (!isObject(meta)) {
    issues.push('meta must be an object');
  } else {
    for (const key of ['createdAt', 'updatedAt'] as const) {
      const v = meta[key];
      if (typeof v !== 'string' || !ISO_TS.test(v)) issues.push(`meta.${key} must be an ISO timestamp`);
    }
    if (meta['sourceAI'] !== undefined) checkString(meta['sourceAI'], 'meta.sourceAI', issues);
  }

  return issues;
}

function asStringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function normalizeFile(raw: unknown): FileVersion | null {
  if (!isObject(raw)) return null;
  const path = raw['path'];
  if (typeof path !== 'string' || path.length === 0) return null;
  const content = raw['content'];
  return {
    path,
    version: typeof raw['version'] === 'number' && Number.isInteger(raw['version']) && raw['version'] >= 0 ? raw['version'] : 0,
    content: typeof content === 'string' ? content : null,
    summary: typeof raw['summary'] === 'string' ? raw['summary'] : '',
    partialAttempts: typeof raw['partialAttempts'] === 'number' && raw['partialAttempts'] >= 0 ? raw['partialAttempts'] : 0,
    updatedAt: typeof raw['updatedAt'] === 'string' && ISO_TS.test(raw['updatedAt']) ? raw['updatedAt'] : nowIso()
  };
}

function normalizeDecision(raw: unknown): Decision | null {
  if (!isObject(raw)) return null;
  const summary = raw['summary'];
  if (typeof summary !== 'string') return null;
  return {
    summary,
    rationale: typeof raw['rationale'] === 'string' ? raw['rationale'] : undefined,
    date: typeof raw['date'] === 'string' && ISO_DATE.test(raw['date']) ? raw['date'] : undefined
  };
}

function normalizeError(raw: unknown): ErrorEntry | null {
  if (!isObject(raw)) return null;
  const symptom = raw['symptom'];
  if (typeof symptom !== 'string') return null;
  return {
    symptom,
    status: raw['status'] === 'fixed' ? 'fixed' : 'open',
    cause: typeof raw['cause'] === 'string' ? raw['cause'] : undefined,
    fix: typeof raw['fix'] === 'string' ? raw['fix'] : undefined
  };
}

function normalizeMessage(raw: unknown): MessageExcerpt | null {
  if (!isObject(raw)) return null;
  const text = raw['text'];
  if (typeof text !== 'string') return null;
  return { role: raw['role'] === 'assistant' ? 'assistant' : 'user', text };
}

/**
 * Best-effort normalization of unknown stored/imported data into a Capsule.
 * Throws only when the input is not an object at all; everything else is
 * filled with safe defaults. Run validateCapsule afterwards for a report.
 */
export function normalizeCapsule(raw: unknown): Capsule {
  if (!isObject(raw)) throw new Error('Capsule must be a JSON object');
  const now = nowIso();
  const project = isObject(raw['project']) ? raw['project'] : {};
  const state = isObject(raw['state']) ? raw['state'] : {};
  const meta = isObject(raw['meta']) ? raw['meta'] : {};

  return {
    schemaVersion: CAPSULE_SCHEMA_VERSION,
    project: {
      name: typeof project['name'] === 'string' ? project['name'] : 'Untitled project',
      goal: typeof project['goal'] === 'string' ? project['goal'] : '',
      stack: typeof project['stack'] === 'string' ? project['stack'] : '',
      constraints: asStringArray(project['constraints'])
    },
    state: {
      works: asStringArray(state['works']),
      broken: asStringArray(state['broken']),
      notStarted: asStringArray(state['notStarted'])
    },
    decisions: Array.isArray(raw['decisions'])
      ? raw['decisions'].map(normalizeDecision).filter((d): d is Decision => d !== null)
      : [],
    errors: Array.isArray(raw['errors'])
      ? raw['errors'].map(normalizeError).filter((e): e is ErrorEntry => e !== null)
      : [],
    files: Array.isArray(raw['files']) ? raw['files'].map(normalizeFile).filter((f): f is FileVersion => f !== null) : [],
    nextStep: typeof raw['nextStep'] === 'string' ? raw['nextStep'] : '',
    messages: Array.isArray(raw['messages'])
      ? raw['messages'].map(normalizeMessage).filter((m): m is MessageExcerpt => m !== null)
      : [],
    meta: {
      createdAt: typeof meta['createdAt'] === 'string' && ISO_TS.test(meta['createdAt']) ? meta['createdAt'] : now,
      updatedAt: typeof meta['updatedAt'] === 'string' && ISO_TS.test(meta['updatedAt']) ? meta['updatedAt'] : now,
      sourceAI: typeof meta['sourceAI'] === 'string' ? meta['sourceAI'] : undefined
    }
  };
}
