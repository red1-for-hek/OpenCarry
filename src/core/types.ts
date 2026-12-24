/**
 * OpenCarry capsule data model (schema v1).
 *
 * The capsule is the product: everything OpenCarry knows about a project,
 * designed to fill the 8-section handoff template (docs/phase0/HANDOFF-TEMPLATE.md).
 * Section 6 of the template wants "latest version only" — that is why files
 * carry version numbers and why merge rules are strict.
 */

export const CAPSULE_SCHEMA_VERSION = 1;

export type MessageRole = 'user' | 'assistant';
export type ErrorStatus = 'open' | 'fixed';

export interface Decision {
  summary: string;
  rationale?: string;
  /** ISO date (yyyy-mm-dd) when known. */
  date?: string;
}

export interface ErrorEntry {
  symptom: string;
  status: ErrorStatus;
  cause?: string;
  fix?: string;
}

export interface FileVersion {
  /** Repository-relative path. No "..", no leading "/", no backslashes. */
  path: string;
  /**
   * 0 means "partial snippets only, full content never captured".
   * >=1 means content (or a summary) is trusted at that version.
   */
  version: number;
  /** null = only a summary exists. Never overwrite a full file silently. */
  content: string | null;
  summary: string;
  /** How many partial snippets arrived for this path without being applied. */
  partialAttempts: number;
  updatedAt: string;
}

export interface MessageExcerpt {
  role: MessageRole;
  text: string;
}

export interface CapsuleMeta {
  createdAt: string;
  updatedAt: string;
  sourceAI?: string;
}

export interface Capsule {
  schemaVersion: typeof CAPSULE_SCHEMA_VERSION;
  project: {
    name: string;
    goal: string;
    stack: string;
    constraints: string[];
  };
  state: {
    works: string[];
    broken: string[];
    notStarted: string[];
  };
  decisions: Decision[];
  errors: ErrorEntry[];
  files: FileVersion[];
  /** Exactly ONE next step (template section 7). */
  nextStep: string;
  /**
   * Recent message excerpts are STORED but NOT rendered into the v0.1
   * handoff prompt (decision D009) — the capsule is state, not chat log.
   */
  messages: MessageExcerpt[];
  meta: CapsuleMeta;
}
