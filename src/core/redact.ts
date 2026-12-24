/**
 * Redaction (Phase 1 automated version of decision D005).
 *
 * Deterministic, pure, pattern-based. Every hit is replaced with a visible
 * marker `[[REDACTED:<kind>]]` and counted, so the user can see WHAT was
 * removed without the value ever existing in the handoff prompt.
 *
 * Honest limits (restated in SECURITY docs): pattern lists never catch
 * custom secrets. This is a safety net, not a guarantee.
 */

export type RedactionKind = 'apikey' | 'jwt' | 'bearer' | 'credential' | 'email' | 'phone' | 'card';

export interface RedactionHit {
  kind: RedactionKind;
  count: number;
}

export interface RedactionOptions {
  /** Kinds to skip. Default: all enabled. */
  disabled?: readonly RedactionKind[];
}

export interface RedactionResult {
  text: string;
  hits: RedactionHit[];
}

const MARKER = (kind: RedactionKind): string => `[[REDACTED:${kind}]]`;

/** Luhn check used by the card rule; invalid numbers are left untouched. */
function luhnValid(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (d < 0 || d > 9) return false;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

interface Rule {
  kind: RedactionKind;
  regex: RegExp;
  replace?: (match: RegExpExecArray) => string;
}

const RULES: readonly Rule[] = [
  {
    kind: 'apikey',
    // OpenAI sk-, GitHub ghp_/gho_/ghu_/ghs_/ghr_, fine-grained PAT, Slack, Google, AWS access key id.
    regex: /\b(?:sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16})\b/g
  },
  {
    kind: 'jwt',
    regex: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g
  },
  {
    kind: 'bearer',
    regex: /\b(Bearer)[ \t]+[A-Za-z0-9._-]{10,}/g,
    replace: (m) => `${m[1]} ${MARKER('bearer')}`
  },
  {
    kind: 'credential',
    // English labels: "password: hunter2", "API_TOKEN=...". The label is an
    // optional prefix + a required keyword, so bare "password:" also matches.
    regex: /\b((?:[A-Za-z_][A-Za-z0-9_ -]{0,30}?)?(?:password|passwd|pwd|secret|token|api_?key|access_?key|client_?secret))([ \t]*[:=>]+[ \t]*)("[^"\n]{4,}"|'[^'\n]{4,}'|[A-Za-z0-9_./+=-]{8,})/gi,
    replace: (m) => `${m[1]}${m[2]}${MARKER('credential')}`
  },
  {
    kind: 'credential',
    // Chinese labels: 密码：hunter2 / 密钥=...
    regex: /(密码|密钥|秘钥|令牌)([ \t]*[:：=][ \t]*)("[^"\n]{2,}"|'[^'\n]{2,}'|[^\s：:]{4,})/g,
    replace: (m) => `${m[1]}${m[2]}${MARKER('credential')}`
  },
  {
    kind: 'email',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\b/g
  },
  {
    kind: 'phone',
    // Chinese mobile (11 digits, 13-19 prefix) and common international formats.
    regex: /\b1[3-9]\d[ -]?\d{4}[ -]?\d{4}\b|\b(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/g
  },
  {
    kind: 'card',
    // 13-19 digits in groups; only replaced when Luhn-valid.
    regex: /\b(?:\d{4}[ -]?){3,}\d{1,4}\b/g,
    replace: (m) => {
      const digits = m[0].replace(/\D/g, '');
      return digits.length >= 13 && digits.length <= 19 && luhnValid(digits) ? MARKER('card') : m[0];
    }
  }
];

function isEnabled(kind: RedactionKind, disabled?: readonly RedactionKind[]): boolean {
  return !(disabled ?? []).includes(kind);
}

export function redactText(input: string, options?: RedactionOptions): RedactionResult {
  let text = input;
  const hits: RedactionHit[] = [];
  for (const rule of RULES) {
    if (!isEnabled(rule.kind, options?.disabled)) continue;
    let count = 0;
    text = text.replace(rule.regex, (...args: unknown[]) => {
      count += 1;
      const match = args[0] as string;
      const groups = args.slice(0, -2).map((g) => (typeof g === 'string' ? g : ''));
      if (rule.replace) return rule.replace(groups as unknown as RegExpExecArray);
      return MARKER(rule.kind);
    });
    if (count > 0) hits.push({ kind: rule.kind, count });
  }
  return { text, hits };
}

/** True when the text looks already redacted (all markers present, no hits). */
export function hasRedactionMarkers(text: string): boolean {
  return /\[\[REDACTED:[a-z]+\]\]/.test(text);
}
