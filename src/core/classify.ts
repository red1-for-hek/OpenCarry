/**
 * Chat mode classification — powers the adaptive handoff prompt.
 *
 * Deterministic, pure, keyword+signal scoring over the conversation turns.
 * No ML, no network: the same conversation always yields the same mode.
 *
 * Modes:
 *  - coding   : code blocks, file paths, stack traces, build/run errors
 *  - filegen  : the artifact itself (document/post/essay/slides) is the goal
 *  - research : gathering findings with sources, comparisons, explanations
 *  - general  : fallback — a plain conversation digest is what matters
 *
 * Scoring notes:
 *  - Structural signals (fenced code blocks) beat keyword hits, so a
 *    research chat that quotes one snippet is not misread as coding.
 *  - `filegen` requires WRITING intent ("write/draft/...") not just a
 *    mention of a document, so discussing a paper stays `research`.
 */

import type { MessageRole } from './types';

export type ChatMode = 'coding' | 'filegen' | 'research' | 'general';

export interface ClassifyTurn {
  role: MessageRole;
  text: string;
}

export interface ClassifyResult {
  mode: ChatMode;
  /** Normalized 0..1 confidence of the winning mode. */
  confidence: number;
  /** Per-mode scores, useful for debugging and tests. */
  scores: Record<ChatMode, number>;
  /** Small evidence list (signals that fired), for the popup line. */
  evidence: string[];
}

interface Signals {
  fences: number;
  fenceLines: number;
  filePaths: number;
  errorWords: number;
  devWords: number;
  writeIntent: number;
  artifactWords: number;
  researchWords: number;
  sourceWords: number;
}

function countMatches(text: string, patterns: readonly RegExp[]): number {
  let n = 0;
  for (const re of patterns) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      n += 1;
      if (m[0].length === 0) re.lastIndex += 1; // guard against zero-length loops
    }
  }
  return n;
}

function collectSignals(turns: readonly ClassifyTurn[]): Signals {
  const s: Signals = {
    fences: 0,
    fenceLines: 0,
    filePaths: 0,
    errorWords: 0,
    devWords: 0,
    writeIntent: 0,
    artifactWords: 0,
    researchWords: 0,
    sourceWords: 0
  };
  for (const t of turns) {
    const text = t.text;
    // Fenced code blocks: count blocks and their body lines.
    const fences = text.match(/```/g);
    if (fences && fences.length >= 2) {
      s.fences += Math.floor(fences.length / 2);
      const blocks = text.split('```');
      for (let i = 1; i < blocks.length; i += 2) {
        s.fenceLines += (blocks[i] ?? '').split('\n').length;
      }
    }
    s.filePaths += countMatches(text, [
      /\b[\w-]+(?:\/[\w.-]+)+\.(?:ts|tsx|js|jsx|py|java|go|rs|rb|php|c|cpp|cs|kt|swift|dart|vue|svelte|css|scss|html|json|ya?ml|md|sh|sql|toml|ini|xml)\b/g
    ]);
    // Dev vocabulary — coding conversations often name tools/ concepts
    // without quoting code. Small weight, so one stray word decides nothing.
    s.devWords += countMatches(text, [
      /\b(?:manifest|popup|content script|service worker|typescript|javascript|npm|webpack|vite|docker|git commit|chrome\.storage|localstorage|api endpoint|schema|migration|refactor|deploy|repository|regression|typecheck|lint)\b/gi
    ]);
    s.errorWords += countMatches(text, [
      /\b(?:stack trace|traceback|compile error|build (?:error|fail)|runtime error|syntax error|TypeError|ReferenceError|SyntaxError|Segmentation fault|exception)\b/gi,
      /\b(?:bug|debug|crash|fails?|broken|error)\b/gi,
      /(报错|编译错误|运行错误|报异常|崩溃|出错)/g
    ]);
    s.writeIntent += countMatches(text, [
      /\b(?:write|draft|compose|create|make|generate)\s+(?:me\s+)?(?:a|an|the|this)\b/gi,
      /(帮我写|写一个|写一份|写一篇|起草|生成)/g
    ]);
    s.artifactWords += countMatches(text, [
      /\b(?:essay|article|blog ?post|email|letter|cover letter|resume|cv|report|proposal|speech|poem|story|script|newsletter|documentation|slides|presentation|outline|caption|post)\b/gi,
      /(文章|作文|论文|邮件|信|简历|报告|提案|演讲稿|文案|周报|总结|PPT|幻灯片|大纲)/g
    ]);
    s.researchWords += countMatches(text, [
      /\b(?:research|compare|comparison|pros and cons|explain|what is|how does|which is better|state of the art|survey|overview)\b/gi,
      /(研究|对比|比较|优缺点|是什么|为什么|怎么样|综述|调研|原理)/g
    ]);
    s.sourceWords += countMatches(text, [
      /\b(?:according to|source[s]?|citation|reference|paper|study|arxiv|doi|https?:\/\/\S+)/gi,
      /(根据|来源|引用|参考文献|文献|论文)/g
    ]);
  }
  return s;
}

export function classifyConversation(turns: readonly ClassifyTurn[]): ClassifyResult {
  const s = collectSignals(turns);

  // Structural weight: fenced code is coding evidence, but ONE small quoted
  // block must not dominate — big code and many paths do.
  const coding =
    Math.min(s.fences, 10) * 2 +
    s.fenceLines / 20 +
    s.filePaths * 2 +
    Math.min(s.errorWords, 12) * 0.8 +
    Math.min(s.devWords, 10) * 0.6;
  const filegen = s.writeIntent * 2 + s.artifactWords * 1.2 - Math.min(s.fences, 4) * 1.0;
  const research = s.researchWords * 1.1 + s.sourceWords * 1.4 - Math.min(s.fences, 4) * 1.0;
  const general = 1.0; // floor so the fallback always exists

  const scores: Record<ChatMode, number> = {
    coding: Math.max(0, coding),
    filegen: Math.max(0, filegen),
    research: Math.max(0, research),
    general
  };

  const entries = Object.entries(scores) as [ChatMode, number][];
  entries.sort((a, b) => b[1] - a[1]);
  let winner = entries[0];
  if (!winner) {
    return { mode: 'general', confidence: 0.35, scores, evidence: [] };
  }
  // A weak winner loses to the general floor — v0.2's "filegen 56%" on an
  // obvious coding chat came from exactly this kind of thin evidence.
  if (winner[0] !== 'general' && winner[1] < 2.0) {
    winner = ['general', scores.general];
  }
  const [mode, top] = winner;
  const second = entries[1]?.[1] ?? 0;
  const total = entries.reduce((acc, [, v]) => acc + v, 0) || 1;
  const confidence = Math.min(1, Math.max(0.35, top / total + Math.min(0.25, (top - second) / (top + second + 1e-9))));

  const evidence: string[] = [];
  if (s.fences > 0) evidence.push(`${s.fences} code block(s)`);
  if (s.filePaths > 0) evidence.push(`${s.filePaths} file path(s)`);
  if (s.errorWords > 0) evidence.push(`${s.errorWords} error signal(s)`);
  if (s.devWords > 0) evidence.push(`dev vocabulary ×${s.devWords}`);
  if (s.writeIntent > 0) evidence.push(`writing intent ×${s.writeIntent}`);
  if (s.artifactWords > 0) evidence.push(`artifact words ×${s.artifactWords}`);
  if (s.researchWords > 0) evidence.push(`research words ×${s.researchWords}`);
  if (s.sourceWords > 0) evidence.push(`source words ×${s.sourceWords}`);

  return { mode, confidence, scores, evidence: evidence.slice(0, 4) };
}
