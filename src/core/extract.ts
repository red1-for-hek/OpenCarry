/**
 * Extraction from conversation text (Phase 1 scope, deterministic only).
 *
 * What it does:
 *  - finds fenced code blocks (```lang path...```) and turns them into file
 *    events, with version numbers when the fence metadata declares one;
 *  - marks blocks that contain snippet markers ("...") as partial so the
 *    merge layer refuses to overwrite full files with them;
 *  - NEVER guesses a path. A block without a path annotation is
 *    "unattributed" — the user assigns it in the UI later;
 *  - collects explicit "Next:"/"下一步:" lines from ASSISTANT messages only.
 *
 * What it deliberately does not do (yet): infer decisions or errors from
 * prose. Those stay manual until Phase 3 field data justifies heuristics.
 */

import type { MessageRole } from './types';

export interface ExtractInput {
  role: MessageRole;
  text: string;
}

export interface FileEvent {
  kind: 'full' | 'partial' | 'unattributed';
  path: string | null;
  language: string;
  content: string;
  declaredVersion?: number;
}

export interface ExtractResult {
  fileEvents: FileEvent[];
  nextStepCandidates: string[];
}

const LANG_TOKENS = new Set([
  'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'py', 'python3', 'css', 'scss', 'html', 'json',
  'yaml', 'yml', 'md', 'markdown', 'sh', 'bash', 'zsh', 'shell', 'sql', 'go', 'golang',
  'rust', 'rs', 'java', 'kotlin', 'kt', 'rb', 'ruby', 'php', 'c', 'h', 'cpp', 'cxx', 'cs',
  'csharp', 'swift', 'dart', 'toml', 'ini', 'cfg', 'xml', 'vue', 'svelte', 'diff', 'text',
  'txt', 'dockerfile', 'docker', 'makefile', 'env', 'pl', 'lua', 'bat', 'ps1', 'csv'
]);

const PATH_RE = /^[A-Za-z0-9_@][A-Za-z0-9_@./-]*\.[A-Za-z0-9]{1,8}$/;

const EXT_LANG: Record<string, string> = {
  ts: 'ts', tsx: 'tsx', js: 'js', jsx: 'jsx', mjs: 'js', cjs: 'js', py: 'python',
  css: 'css', scss: 'scss', html: 'html', json: 'json', yaml: 'yaml', yml: 'yaml',
  md: 'md', sh: 'sh', bash: 'sh', zsh: 'sh', sql: 'sql', go: 'go', rs: 'rust',
  java: 'java', kt: 'kotlin', rb: 'ruby', php: 'php', c: 'c', h: 'c', cpp: 'cpp',
  cs: 'csharp', swift: 'swift', dart: 'dart', toml: 'toml', ini: 'ini', xml: 'xml',
  vue: 'vue', svelte: 'svelte', txt: 'text', csv: 'csv', env: 'env'
};

interface Fence {
  language: string;
  meta: string;
  body: string;
  /** Line indexes (start, end-exclusive) inside the message, for masking. */
  startLine: number;
  endLine: number;
}

function scanFences(text: string): Fence[] {
  const lines = text.split('\n');
  const fences: Fence[] = [];
  for (let i = 0; i < lines.length; i++) {
    const trimmed = (lines[i] ?? '').trimStart();
    if (!trimmed.startsWith('```')) continue;
    const body: string[] = [];
    let j = i + 1;
    for (; j < lines.length; j++) {
      if ((lines[j] ?? '').trimStart().startsWith('```')) break;
      body.push(lines[j] ?? '');
    }
    const header = trimmed.slice(3).trim();
    const spaceIdx = header.search(/\s/);
    const langToken = spaceIdx === -1 ? header : header.slice(0, spaceIdx);
    const meta = spaceIdx === -1 ? '' : header.slice(spaceIdx + 1).trim();
    fences.push({ language: langToken, meta, body: body.join('\n'), startLine: i + 1, endLine: j });
    i = j;
  }
  return fences;
}

export function sanitizePath(raw: string): string | null {
  const p = raw.trim().replace(/\\/g, '/');
  if (p.length === 0 || p.length > 200) return null;
  if (p.startsWith('/') || /^[A-Za-z]:/.test(p)) return null;
  const segments = p.split('/');
  if (segments.some((s) => s === '..')) return null;
  if (/[\s\0]/.test(p)) return null;
  const collapsed = segments.filter((s) => s.length > 0 && s !== '.').join('/');
  return collapsed.length > 0 ? collapsed : null;
}

function looksLikePath(token: string): boolean {
  return PATH_RE.test(token) && !LANG_TOKENS.has(token.toLowerCase());
}

function extensionOf(path: string): string {
  const last = path.split('/').pop() ?? '';
  const dot = last.lastIndexOf('.');
  if (dot === -1) return '';
  const ext = last.slice(dot + 1).toLowerCase();
  return EXT_LANG[ext] ?? ext;
}

function parseVersion(meta: string): number | undefined {
  const m = /\bv\s*=?\s*(\d+)\b/i.exec(meta);
  if (m && m[1]) return Number.parseInt(m[1], 10);
  return undefined;
}

/** Snippet markers: a block that says "..." or "rest unchanged" is partial. */
function hasSnippetMarkers(body: string): boolean {
  return /(^|\n)\s*(?:\.{3}|…)/.test(body) || /rest of (the )?(file|code)|其余(代码|内容)?不变|省略/i.test(body);
}

function parseFence(fence: Fence): FileEvent {
  const body = fence.body;
  const markers = hasSnippetMarkers(body);

  let path: string | null = null;
  const pathMatch = /(?:^|\s)path=([^\s]+)/.exec(fence.meta);
  if (pathMatch && pathMatch[1]) path = sanitizePath(pathMatch[1]);
  if (!path) {
    for (const token of fence.meta.split(/\s+/)) {
      if (looksLikePath(token)) {
        path = sanitizePath(token);
        break;
      }
    }
  }
  if (!path && looksLikePath(fence.language)) {
    path = sanitizePath(fence.language);
  }

  let language = fence.language.toLowerCase();
  if (!LANG_TOKENS.has(language)) language = path ? extensionOf(path) : '';

  if (!path) {
    return { kind: 'unattributed', path: null, language, content: body };
  }
  if (markers) {
    return { kind: 'partial', path, language, content: body, declaredVersion: parseVersion(fence.meta) };
  }
  return { kind: 'full', path, language, content: body, declaredVersion: parseVersion(fence.meta) };
}

const NEXT_STEP_RE = /^[\s>*-]*(?:next steps?|next|todo|下一步|接下来)\s*[：:]\s*(.+?)\s*$/gim;

function extractNextSteps(text: string, fences: readonly Fence[]): string[] {
  // Mask fence bodies so TODO lines inside code never become next steps.
  const lines = text.split('\n');
  const masked = lines.map((line, i) =>
    fences.some((f) => i >= f.startLine && i < f.endLine) ? '' : (line ?? '')
  );
  const out: string[] = [];
  let m: RegExpExecArray | null;
  NEXT_STEP_RE.lastIndex = 0;
  while ((m = NEXT_STEP_RE.exec(masked.join('\n'))) !== null) {
    const cleaned = (m[1] ?? '').replace(/^\*+|\*+$/g, '').trim();
    if (cleaned) out.push(cleaned);
  }
  return out;
}

export function extractFromMessages(messages: readonly ExtractInput[]): ExtractResult {
  const fileEvents: FileEvent[] = [];
  const nextStepCandidates: string[] = [];
  for (const message of messages) {
    const fences = scanFences(message.text);
    for (const fence of fences) {
      if (!fence.body.trim()) continue;
      fileEvents.push(parseFence(fence));
    }
    if (message.role === 'assistant') {
      nextStepCandidates.push(...extractNextSteps(message.text, fences));
    }
  }
  return { fileEvents, nextStepCandidates };
}
