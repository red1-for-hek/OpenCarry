import { describe, expect, it } from 'vitest';
import { classifyConversation } from '../../src/core/classify';

const u = (text: string) => ({ role: 'user' as const, text });
const a = (text: string) => ({ role: 'assistant' as const, text });

describe('classifyConversation', () => {
  it('detects a coding conversation from code blocks and errors', () => {
    const res = classifyConversation([
      u('My vite build fails with a TypeError. Here is src/main.ts:'),
      a('```ts\nconsole.log("hi");\n```'),
      u('Still a compile error after your fix.'),
      a('The stack trace says the import path is wrong in src/core/index.ts.')
    ]);
    expect(res.mode).toBe('coding');
    expect(res.scores.coding).toBeGreaterThan(res.scores.general);
    expect(res.evidence.length).toBeGreaterThan(0);
  });

  it('detects a content-generation conversation from writing intent', () => {
    const res = classifyConversation([
      u('Write me a cover letter for a product manager job at a fintech company.'),
      a('Sure. Here is a draft cover letter you can adapt:'),
      u('Make the email shorter and more formal.')
    ]);
    expect(res.mode).toBe('filegen');
  });

  it('detects a research conversation with sources', () => {
    const res = classifyConversation([
      u('Compare CRDTs and OT for collaborative editing — what is the state of the art?'),
      a('According to a 2011 paper by Shapiro et al., CRDTs guarantee convergence. Reference: arxiv 1104.2089.'),
      u('Which is better for a survey-style overview of the tradeoffs?')
    ]);
    expect(res.mode).toBe('research');
  });

  it('falls back to general for plain conversation', () => {
    const res = classifyConversation([
      u('Hey, what should I cook tonight? I have rice and eggs.'),
      a('Fried rice is a solid choice.')
    ]);
    expect(res.mode).toBe('general');
    expect(res.confidence).toBeGreaterThan(0);
  });

  it('does not misread a research chat that quotes one snippet as coding', () => {
    const res = classifyConversation([
      u('According to the study, the algorithm works like this:'),
      a('```python\nprint("示意")\n```'),
      u('根据这篇论文，对比一下两种方法的优缺点。')
    ]);
    expect(res.mode).toBe('research');
  });

  it('is deterministic for the same input', () => {
    const turns = [u('write a poem'), a('here you go'), u('longer please')];
    const r1 = classifyConversation(turns);
    const r2 = classifyConversation(turns);
    expect(r1).toEqual(r2);
  });

  it('confidence stays in 0..1 for mixed signals', () => {
    const res = classifyConversation([
      u('write a blog post about debugging; include code:'),
      a('```js\nthrow new Error("x");\n```'),
      u('good, also explain the error handling for the article')
    ]);
    expect(res.confidence).toBeGreaterThanOrEqual(0);
    expect(res.confidence).toBeLessThanOrEqual(1);
  });
});
