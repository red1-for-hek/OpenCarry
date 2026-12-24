# OpenCarry

**Hit the limit? Carry your coding project to another AI.**

OpenCarry is a free, local-only tool for people who code inside free web AI chats (Z.ai, Qwen, LM Arena, and others). When a chat hits its limit or gets too long, OpenCarry moves the real state of your project — not the chat text — so the next AI can continue without re-explanations.

## What it is / what it is not

- It keeps a **project capsule**: goal, stack, constraints, decisions made, what works, what is broken, open errors, the latest version of every file, and recent messages.
- It builds a **resume prompt** for any other AI, with a size budget, explicit ordering, and no silent truncation.
- It is **not a chat exporter**. Other tools already move chat text (chat-handoff-extension, ChatPort, Carry). OpenCarry moves structured project state, so the next AI continues without asking questions.

## Status: Phase 2 of 5 — core engine and extension shell working

- **Phase 0 (done):** the manual handoff template — you can test the core idea today with zero installation ([HOW-TO-TEST.md](docs/phase0/HOW-TO-TEST.md), [HANDOFF-TEMPLATE.md](docs/phase0/HANDOFF-TEMPLATE.md), score it with [CHECKLIST.md](docs/phase0/CHECKLIST.md)).
- **Phase 1 (done):** the pure-function core — capsule schema with strict validation, automated secret redaction (API keys, JWTs, credentials in English and Chinese, emails, phones, Luhn-validated cards), merge rules where partial snippets never overwrite full files, deterministic extraction with no path guessing, the 8-section prompt builder, and a deterministic size budget. **66 unit tests passing**, covering partial snippets, duplicate paths, huge files, and injected instructions inside code blocks.
- **Phase 2 (done):** the Chrome/Edge extension shell — MV3 manifest (only `activeTab` + `storage` permissions), background service worker owning the capsule store, and a popup that shows project state and copies a complete handoff prompt in one click.
- **Next:** Phase 3 capture adapters (generic first; site-specific only from user-saved page HTML), Phase 4 release engineering, Phase 5 launch. Details and decision log: [STATUS.md](STATUS.md).

## Privacy

All data stays in your browser. No backend, no account, no API key, no analytics, no remote code. Redaction is a safety net, not a guarantee — the threat model and its honest limits: [SECURITY.md](SECURITY.md). Permissions explained: [PERMISSIONS.md](PERMISSIONS.md) and the manifest itself.

## Development

```bash
npm install
npm run typecheck   # strict TypeScript, exit 0 required
npm run lint        # eslint, 0 errors required
npm test            # vitest, 66 tests
npm run build       # builds dist/ (manifest, popup, background, content)
```

Then load `dist/` as an unpacked extension: `chrome://extensions` → Developer mode → Load unpacked.

Stack: TypeScript (strict), Manifest V3, Vite, vanilla DOM, Vitest, ESLint. The core (`src/core/`) is pure functions with zero DOM/chrome dependencies; the UI shell is deliberately thin. Contributing rules: [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Apache-2.0
