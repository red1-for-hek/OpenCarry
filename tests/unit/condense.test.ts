import { describe, expect, it } from 'vitest';
import { condenseTurns } from '../../src/core/condense';

const u = (text: string) => ({ role: 'user' as const, text });
const a = (text: string) => ({ role: 'assistant' as const, text });

function repeat(text: string, times: number): string {
  return Array.from({ length: times }, () => text).join('\n');
}

describe('condenseTurns', () => {
  it('keeps small conversations verbatim', () => {
    const turns = [u('What is 2+2?'), a('4.')];
    const res = condenseTurns(turns);
    expect(res.truncated).toBe(false);
    expect(res.turns.map((t) => t.text)).toEqual(['What is 2+2?', '4.']);
    expect(res.droppedFiller).toBe(0);
  });

  it('drops filler assistant turns like "Sure!"', () => {
    const turns = [u('Write a haiku.'), a('Sure!'), a('An old silent pond…')];
    const res = condenseTurns(turns);
    expect(res.droppedFiller).toBe(1);
    expect(res.turns.map((t) => t.text)).not.toContain('Sure!');
    expect(res.turns.some((t) => t.text.includes('silent pond'))).toBe(true);
  });

  it('never drops the first user turn when over budget', () => {
    const turns = [u('GOAL: build a red slide deck for the launch.'), a(repeat('analyzing options…', 200)), a(repeat('more analysis…', 200))];
    const res = condenseTurns(turns, { maxChars: 1200 });
    expect(res.truncated).toBe(true);
    expect(res.turns[0]?.text).toContain('GOAL: build a red slide deck');
  });

  it('keeps the newest turns nearly whole (current state)', () => {
    const oldTurn = repeat('old filler text. ', 300);
    const newest = 'FINAL STATE: the button color is now #ff0000 and the test passes.';
    const turns = [u('start'), a(oldTurn), u(newest), a('Understood.')];
    const res = condenseTurns(turns, { maxChars: 1400, keepLastTurns: 2 });
    expect(res.turns.some((t) => t.text.includes('FINAL STATE'))).toBe(true);
  });

  it('truncates oversized code fences with a visible marker', () => {
    const bigCode = `\`\`\`ts\n${repeat('const x = 1;', 400)}\n\`\`\``;
    const turns = [u('here is the file'), a(bigCode)];
    const res = condenseTurns(turns, { maxChars: 100000, middleTurnChars: 100000, fenceChars: 300 });
    const assistant = res.turns.find((t) => t.role === 'assistant');
    expect(assistant?.text).toContain('[code truncated by OpenCarry');
    expect(assistant?.text).toContain('```ts');
  });

  it('is deterministic for the same input and options', () => {
    const turns = [u(repeat('long message. ', 400)), a(repeat('long reply. ', 400)), u('done?')];
    const r1 = condenseTurns(turns, { maxChars: 900 });
    const r2 = condenseTurns(turns, { maxChars: 900 });
    expect(r1).toEqual(r2);
  });

  it('respects the total budget closely for big inputs', () => {
    const turns = Array.from({ length: 30 }, (_, i) =>
      i % 2 === 0 ? u(repeat(`user message ${i}. `, 120)) : a(repeat(`assistant reply ${i}. `, 120))
    );
    const res = condenseTurns(turns, { maxChars: 3000 });
    expect(res.outChars).toBeLessThan(6000); // progressive shrinking is best-effort
    expect(res.turns.length).toBeGreaterThan(0);
    expect(res.truncated).toBe(true);
  });
});
