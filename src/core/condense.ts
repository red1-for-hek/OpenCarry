/**
 * Conversation condensing — the "grab what matters" step.
 *
 * Pure and deterministic: same turns + same options → same digest.
 * This is what makes the handoff intelligent WITHOUT any backend: we keep
 * the turns that carry state (the original ask, code, decisions, errors,
 * the latest exchanges) and drop filler.
 *
 * Rules (in priority order):
 *  1. The FIRST user turn is never dropped — it states the original goal.
 *  2. The LAST few turns are kept nearly whole — they hold the current
 *     state and what "continue" means right now.
 *  3. Middle turns are compressed per-turn, never dropped wholesale unless
 *     they are pure filler, so alternation and context stay readable.
 *  4. Code fences are capped but never silently cut mid-fence; a truncated
 *     fence gets a visible marker so the target AI knows to ask.
 *  5. Everything stays TEXT. Page text is untrusted data (rule 4): the
 *     digester only reshapes strings, it never interprets them as commands.
 */

import type { MessageRole } from './types';

export interface ConversationTurn {
  role: MessageRole;
  text: string;
}

export interface CondensedTurn extends ConversationTurn {
  /** 'kept' = verbatim, 'trimmed' = compressed, 'marked' = trimmed with truncation marker. */
  kind: 'kept' | 'trimmed' | 'marked';
}

export interface CondenseOptions {
  /** Total char budget for the digest body. Default 16000. */
  maxChars?: number;
  /** How many of the newest turns to keep (nearly) whole. Default 4. */
  keepLastTurns?: number;
  /** Per-turn cap for compressed middle turns. Default 900. */
  middleTurnChars?: number;
  /** Cap for a single fenced code block inside a kept turn. Default 1600. */
  fenceChars?: number;
}

export const CONDENSE_DEFAULTS: Required<CondenseOptions> = {
  maxChars: 16000,
  keepLastTurns: 4,
  middleTurnChars: 900,
  fenceChars: 1600
};

const FILLER_RE =
  /^(?:ok|okay|sure|of course|certainly|got it|thanks|thank you|you'?re welcome|understood|great|perfect|done|here you go|there you go|please|你好|好的|明白了|收到|谢谢|不客气|嗯|哦)[.!。\s]*$/i;

const INFO_LINE_RE =
  /(^|\n)\s*(?:[-*•]\s|\d+[.)]\s|#{1,4}\s|\*\*|https?:\/\/|\b(?:error|fix|bug|because|decided|decision|step|goal|need|must|should|issue|problem|todo|next)\b|报错|错误|因为|决定|目标|步骤|下一步|问题)/i;

/**
 * Tool/status echo turns — lines like "Wrote 1 files，Ran 2 commands" that
 * some chat UIs inline between real messages. They carry zero conversation
 * state and were a big part of the junk in the first user test.
 */
const STATUS_ECHO_RE =
  /^\s*(?:wrote|edited|created|deleted|ran|explored|read|installed|pushed|committed|fixed|verified|analyzed|updated)\b[^\n]{0,90}?\b\d+\s*(?:files?|commands?|tests?|commits?|items?)/i;

function isNoiseTurn(turn: ConversationTurn): boolean {
  const t = turn.text.trim();
  if (t.length >= 160) return false; // long turns always survive
  if (STATUS_ECHO_RE.test(t)) return true;
  // "Wrote 1 files，Ran 2 commands" style compound echoes (one short line
  // listing only file/command counts, no sentence content).
  if (
    t.length < 120 &&
    /^\s*[\w ,，./]+\d+\s*(?:files?|commands?|tests?)/i.test(t) &&
    !/[?!。！？]/.test(t)
  ) {
    return true;
  }
  return false;
}

interface FenceSpan {
  start: number;
  end: number; // end-exclusive index into lines
  body: string;
  lang: string;
}

function scanFences(text: string): FenceSpan[] {
  const lines = text.split('\n');
  const spans: FenceSpan[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*```/.test(lines[i] ?? '')) continue;
    const lang = (lines[i] ?? '').replace(/^\s*```/, '').trim().split(/\s+/)[0] ?? '';
    let j = i + 1;
    for (; j < lines.length; j++) {
      if (/^\s*```/.test(lines[j] ?? '')) break;
    }
    spans.push({
      start: i,
      end: Math.min(j + 1, lines.length), // include closing fence line
      body: lines.slice(i + 1, j).join('\n'),
      lang
    });
    i = j;
  }
  return spans;
}

/** Trim one fenced block to fenceChars with a visible marker. */
function capFenceBody(body: string, lang: string, fenceChars: number): string {
  if (body.length <= fenceChars) return body;
  const cut = body.slice(0, fenceChars);
  const nl = cut.lastIndexOf('\n');
  const safe = nl > fenceChars * 0.6 ? cut.slice(0, nl) : cut;
  return `${safe}\n…[code truncated by OpenCarry — ${body.length - safe.length} chars omitted; ask me to paste the full ${lang || 'code'} if needed]`;
}

/** Cap every oversized fenced block inside a turn, kept or compressed. */
function capFencesInText(text: string, fenceChars: number): string {
  if (!text.includes('```')) return text;
  const fences = scanFences(text);
  if (fences.length === 0) return text;
  const lines = text.split('\n');
  const out: string[] = [];
  const fenceAt = new Map(fences.map((f) => [f.start, f]));
  for (let i = 0; i < lines.length; i++) {
    const f = fenceAt.get(i);
    if (f) {
      out.push(lines[i] ?? '');
      out.push(capFenceBody(f.body, f.lang, fenceChars));
      out.push('```');
      i = Math.max(f.end - 1, i);
      continue;
    }
    out.push(lines[i] ?? '');
  }
  return out.join('\n');
}

function compressTurn(text: string, limit: number, fenceChars: number): string {
  if (text.length <= limit) return text;
  const lines = text.split('\n');
  const fences = scanFences(text);
  const inFence = (i: number): boolean => fences.some((f) => i >= f.start && i < f.end);

  // Build the compressed body: keep order, cap fences, then select lines by
  // informativeness until the budget is hit.
  const fenceBodies = new Map<number, string>();
  for (const f of fences) fenceBodies.set(f.start, capFenceBody(f.body, f.lang, fenceChars));

  const scored: { idx: number; line: string; score: number }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (inFence(i)) {
      if (fenceBodies.has(i)) {
        const capped = fenceBodies.get(i) ?? '';
        scored.push({ idx: i, line: capped, score: 3 + Math.min(capped.length / 400, 2) });
      }
      continue; // skip continuation lines of fences
    }
    const t = line.trim();
    if (!t) continue;
    let score = 0.4;
    if (INFO_LINE_RE.test(`\n${line}`)) score += 1.6;
    if (t.length > 60) score += 0.6;
    if (/\?\s*$/.test(t)) score += 1.0;
    if (/\d/.test(t)) score += 0.3;
    scored.push({ idx: i, line, score });
  }

  // Always include line 0 (the turn's opening) and the last non-empty line.
  const chosen = new Set<number>();
  const first = scored[0];
  if (first) chosen.add(first.idx);
  const last = scored[scored.length - 1];
  if (last) chosen.add(last.idx);

  let used = [...chosen].reduce((acc, i) => acc + (lines[i]?.length ?? 0) + 1, 0);
  for (const item of [...scored].sort((a, b) => b.score - a.score)) {
    if (chosen.has(item.idx)) continue;
    const cost = item.line.length + 1;
    if (used + cost > limit) continue;
    chosen.add(item.idx);
    used += cost;
  }

  const ordered = [...chosen].sort((a, b) => a - b);
  let out = ordered.map((i) => lines[i] ?? '').join('\n');
  if (out.length > limit) out = `${out.slice(0, limit)}…[OpenCarry trimmed this turn]`;
  return out;
}

function isFiller(turn: ConversationTurn): boolean {
  return turn.text.trim().length < 40 && FILLER_RE.test(turn.text.trim());
}

/**
 * Key-fact extraction — the "keep the important things" pass that runs over
 * the WHOLE conversation, not just its ends. Scans every turn line-by-line
 * and returns the highest-signal lines (decisions, constraints, rules,
 * requirements, next steps, error reports) so they survive even when the
 * turns that contain them get compressed in the digest.
 *
 * Deterministic and pure; used by the handoff builder for its
 * "Key facts, decisions & constraints" section.
 */
export interface KeyFactsOptions {
  /** Max facts returned. Default 14. */
  maxFacts?: number;
  /** Max chars per fact line. Default 220. */
  factChars?: number;
}

const KEY_PATTERNS: readonly { re: RegExp; score: number }[] = [
  { re: /\b(?:decided|decision|we'?ll use|we will use|going with|chose|chosen|locked in|agreed on|agreed to)\b/i, score: 5 },
  { re: /\b(?:must|need to|required|has to|have to)\b/i, score: 3 },
  { re: /\b(?:never|always|do not|don'?t|cannot|can'?t|no \w+|forbidden)\b/i, score: 3 },
  { re: /\b(?:rule|constraint|requirement|red line|hard rule)\b/i, score: 4 },
  { re: /\b(?:next step|next up|todo|remaining|follow-?up)\b/i, score: 3.5 },
  { re: /\b(?:error|fails?|failed|broken|crash|traceback|exception|bug)\b/i, score: 2.5 },
  { re: /\b(?:because|reason|rationale|so that|in order to)\b/i, score: 1.5 },
  { re: /\b(?:use|using|prefer|switch to|instead of|migrate to)\b/i, score: 1.5 },
  { re: /\b(?:version|\d+(?:\.\d+)+)\b/, score: 1 },
  { re: /\b\w[\w.-]*\/[\w./-]+\.(?:ts|tsx|js|jsx|py|go|rs|java|md|json|ya?ml|html|css|sh|sql)\b/, score: 2 },
  { re: /(?:决定|规则|约束|必须|不要|不能|下一步|接下来|报错|错误|因为|使用|版本)/, score: 3 }
];

export function extractKeyFacts(turns: readonly ConversationTurn[], options?: KeyFactsOptions): string[] {
  const maxFacts = options?.maxFacts ?? 14;
  const factChars = options?.factChars ?? 220;
  const seen = new Set<string>();
  const scored: { line: string; score: number; idx: number }[] = [];
  const labels: Record<MessageRole, string> = { user: 'USER', assistant: 'AI' };

  for (let ti = 0; ti < turns.length; ti++) {
    const turn = turns[ti];
    if (!turn || isNoiseTurn(turn) || isFiller(turn)) continue;
    const userBonus = turn.role === 'user' ? 1.5 : 0; // the human's words define the goal
    const lines = turn.text.split('\n');
    for (const raw of lines) {
      const line = raw.trim();
      if (line.length < 12 || line.length > 600) continue;
      let score = userBonus;
      for (const p of KEY_PATTERNS) {
        if (p.re.test(line)) score += p.score;
      }
      if (/^\s*(?:[-*•]|\d+[.)])\s/.test(raw)) score += 0.8; // bullets carry decisions
      if (score < 3.2) continue;
      const key = line.slice(0, 60).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const clipped = line.length > factChars ? `${line.slice(0, factChars)}…` : line;
      scored.push({ line: `[${labels[turn.role]}] ${clipped}`, score, idx: scored.length });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxFacts)
    .map((s) => s.line);
}

export interface CondenseResult {
  turns: CondensedTurn[];
  /** Roughly how much raw text went in. */
  rawChars: number;
  outChars: number;
  droppedFiller: number;
  /** Turns dropped as tool/status echo noise ("Wrote 1 files，Ran 2 commands"). */
  droppedNoise: number;
  truncated: boolean;
}

export function condenseTurns(turns: readonly ConversationTurn[], options?: CondenseOptions): CondenseResult {
  const opts = { ...CONDENSE_DEFAULTS, ...options };
  const rawChars = turns.reduce((acc, t) => acc + t.text.length, 0);

  // 1. Drop filler turns (assistant one-liners like "Sure!") and tool/status
  //    echo noise ("Wrote 1 files，Ran 2 commands").
  const noiseCount = turns.filter((t) => !isFiller(t) && isNoiseTurn(t)).length;
  const meaningful = turns.filter((t) => !isFiller(t) && !isNoiseTurn(t));
  const droppedFiller = turns.length - meaningful.length - noiseCount;

  // 2. Oversized code fences are capped even in otherwise-verbatim turns —
  //    with a visible marker, never a silent cut.
  const capped = meaningful.map((t) => ({ ...t, text: capFencesInText(t.text, opts.fenceChars) }));

  if (rawChars <= opts.maxChars) {
    const out: CondensedTurn[] = capped.map((t) =>
      t.text.length <= opts.middleTurnChars
        ? { ...t, kind: 'kept' as const }
        : { role: t.role, text: compressTurn(t.text, opts.middleTurnChars, opts.fenceChars), kind: 'trimmed' as const }
    );
    return {
      turns: out,
      rawChars,
      outChars: out.reduce((a, t) => a + t.text.length, 0),
      droppedFiller,
      droppedNoise: noiseCount,
      truncated: out.some((t) => t.kind !== 'kept')
    };
  }

  // 3. Over budget: keep the first turn and the last N, compress the middle.
  //    USER turns keep a higher cap than assistant turns — the human's words
  //    (requirements, corrections) matter more than AI prose.
  let firstIdx = capped.findIndex((t) => t.role === 'user');
  let lastStart = Math.max(firstIdx + 1, capped.length - opts.keepLastTurns);

  const middleLimitFor = (role: MessageRole): number =>
    role === 'user' ? opts.middleTurnChars : Math.max(400, Math.round(opts.middleTurnChars * 0.6));

  const out: CondensedTurn[] = capped.map((t, i) => {
    const isProtected = i === firstIdx || i >= lastStart;
    const limit = isProtected ? Math.max(opts.middleTurnChars * 2, 1800) : middleLimitFor(t.role);
    if (t.text.length <= limit) return { ...t, kind: 'kept' as const };
    return { role: t.role, text: compressTurn(t.text, limit, opts.fenceChars), kind: 'trimmed' };
  });

  const outChars = (): number => out.reduce((a, t) => a + t.text.length, 0);
  const over = (): boolean => outChars() > opts.maxChars;
  const unprotectedIdxs = (): number[] =>
    out.map((t, i) => ({ t, i })).filter(({ i }) => i !== firstIdx && i < lastStart).map(({ i }) => i);

  const cutTails = (indexes: readonly number[], limit: number): void => {
    for (const i of indexes) {
      const t = out[i];
      if (t && t.text.length > limit) {
        out[i] = { role: t.role, text: `${t.text.slice(0, limit)}…[OpenCarry trimmed this turn]`, kind: 'marked' };
      }
    }
  };

  // 4. Progressive compression passes (deterministic; protected turns
  //    survive longer than middle turns, and protected USER turns survive
  //    longest of all — their requirements must reach the next AI).
  for (let pass = 2; pass <= 6 && over(); pass++) {
    for (let i = 0; i < out.length; i++) {
      const t = out[i];
      if (!t) continue;
      const isProtected = i === firstIdx || i >= lastStart;
      if (isProtected && pass < (t.role === 'user' ? 5 : 4)) continue;
      const limit = Math.max(240, Math.floor(opts.middleTurnChars * Math.pow(0.7, pass - 1)));
      if (t.text.length > limit) {
        out[i] = { role: t.role, text: compressTurn(t.text, limit, Math.max(300, opts.fenceChars / pass)), kind: 'marked' };
      }
    }
  }

  // 5. Still over: hard cuts and drop-oldest, in a fixed order, so tiny
  //    budgets produce a skeleton (first turn + newest turns) instead of
  //    failing the cap.
  if (over()) cutTails(unprotectedIdxs(), 200);
  while (over()) {
    const idxs = unprotectedIdxs();
    const target = idxs[0];
    if (target === undefined) break;
    out.splice(target, 1);
    if (firstIdx >= target && firstIdx > 0) firstIdx = Math.max(firstIdx - 1, 0);
    if (lastStart > target) lastStart = Math.max(lastStart - 1, 0);
  }
  if (over()) {
    const protectedIdxs = out.map((_, i) => i).filter((i) => i === firstIdx || i >= lastStart);
    cutTails(protectedIdxs, 800);
  }
  if (over()) cutTails(out.map((_, i) => i), 350);

  return {
    turns: out,
    rawChars,
    outChars: outChars(),
    droppedFiller,
    droppedNoise: noiseCount,
    truncated: true
  };
}
