# OpenCarry

**Hit the limit? Carry your coding project to another AI.**

OpenCarry is a free, local-only tool for people who code inside free web AI chats (Z.ai, Qwen, LM Arena, and others). When a chat hits its limit or gets too long, OpenCarry moves the real state of your project — not the chat text — so the next AI can continue without re-explanations.

## What it is / what it is not

- It keeps a **project capsule**: goal, stack, constraints, decisions made, what works, what is broken, open errors, the latest version of every file, and recent messages.
- It builds a **resume prompt** for any other AI, with a size budget, explicit ordering, and no silent truncation.
- It is **not a chat exporter**. Other tools already move chat text (chat-handoff-extension, ChatPort, Carry). OpenCarry moves structured project state, so the next AI continues without asking questions.

## Status: Phase 0 — manual handoff template (no code yet)

You can test the core idea today with zero installation:

1. Read [docs/phase0/HOW-TO-TEST.md](docs/phase0/HOW-TO-TEST.md)
2. Fill [docs/phase0/HANDOFF-TEMPLATE.md](docs/phase0/HANDOFF-TEMPLATE.md) by hand for one real half-finished project
3. Paste it into a different free AI and score the result with [docs/phase0/CHECKLIST.md](docs/phase0/CHECKLIST.md)
4. Log the results in [docs/phase0/TEST-LOG.md](docs/phase0/TEST-LOG.md)

The template is the heart of the product. Once it proves itself by hand, the extension automates filling it.

## Privacy

All data stays in your browser. No backend, no account, no API key, no analytics, no remote code. A SECURITY.md with the full threat model will be added when the extension exists (Phase 2+).

## Planned

- Stack: TypeScript (strict), Chrome/Edge extension (Manifest V3), Vite, vanilla DOM UI, Vitest + Playwright tests, GitHub Actions CI
- License: Apache-2.0
- Targets: Chrome and Edge first, Firefox after launch
- Roadmap and current phase: [STATUS.md](STATUS.md)
