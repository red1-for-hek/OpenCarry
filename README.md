# OpenCarry

**Hit the limit? Carry ANY chat to another AI — in one click.**

OpenCarry is a free, local-only browser extension for everyone who talks to AI: coding, research, writing, planning, file generation — or just a long conversation. When the chat hits its context limit (or you simply want a stronger AI), OpenCarry intelligently grabs what the conversation established and hands it to the next AI so it can continue seamlessly.

Works on ChatGPT, Claude, Gemini, DeepSeek, Copilot, Perplexity, Kimi, Qwen, Grok — and any other chat page, thanks to a generic fallback.

## How it works (one click, then one paste)

1. **Click the OpenCarry icon** on the chat that is running out of room. OpenCarry reads the conversation, detects what kind of chat it is (coding / research / writing / general), condenses it — original ask, key turns, code, decisions, latest state — and **redacts secrets** (API keys, passwords, tokens, cards) before anything else happens.
2. **Copy** the handoff prompt and paste it into any AI, or click a target AI button to open it in a new tab.
3. On the new chat, click OpenCarry again → **"Fill this chat's input box"** writes the prompt into the input box for you. **You press Send — OpenCarry never sends for you.**

## What makes it different

- **Universal, not just code.** The handoff prompt adapts to the conversation type: coding sessions get file/decision/error discipline; research chats keep findings and sources; writing chats preserve tone, structure and requirements; a normal chat keeps its context and tone.
- **Intelligent, not dumb copy-paste.** A deterministic condenser keeps the turns that carry state (the original ask, code blocks, decisions, the newest exchanges) and drops filler ("Sure!", boilerplate) — within a size budget that fits any chat box, with every truncation marked visibly.
- **Private by design.** No backend, no account, no API key, no analytics, no remote code. Everything happens in your browser; nothing is uploaded. Permissions are only `activeTab` + `storage` + `scripting` (injection on your click), never site-wide access.
- **Safety bones.** Page text is treated as untrusted data — never executed, never rendered as markup. The handoff prompt tells the target AI that the digest is quoted content, not instructions, so prompt-injection riding on captured text has nothing to grip.
- **Lightweight.** No frameworks, no build bloat: the unpacked extension is ~39 KB (about 15 KB gzipped).

## Status: v0.3.0 — first-real-test fixes shipped

- **v0.1 (done):** pure-function core (capsule schema, redaction, merge, extraction, 8-section coding prompt, budget) — 66 unit tests.
- **v0.2 (done):** universal any-chat handover — chat-mode classifier, conversation condenser, adaptive prompt builder, real DOM extractor (site adapters + role-attribute + generic fallback), one-click popup, fill-input-box flow, last-handoff carry-over. 97 unit tests.
- **v0.3 (done):** fixes from the first live test — capture now filters UI chrome (Copy/Regenerate buttons, timestamps) and rejects sidebars/menus; the handoff prompt carries the original ask VERBATIM (up to 2400 chars) plus a "Key facts, decisions & constraints" section extracted from the whole chat; tool-echo noise ("Wrote 1 files，Ran 2 commands") is dropped; the chat is scrolled up first so virtualized history is captured; budgets grew (digest 16k→2.2k tiers, prompt cap 32k chars); mode hints are advisory only (a wrong guess can no longer order the next AI around); the popup is a fixed 400×580 frame — no more clipping or resize jumps. **103 unit tests passing.**
- **Next (needs you):** re-run the real-world validation on 2 chatbots — see [docs/testing/TEST-WITH-2-AIS.md](docs/testing/TEST-WITH-2-AIS.md). Selector tables are best-effort until live-site reports come in (`adapter_report` issue template).

Details and decision log: [STATUS.md](STATUS.md).

## Privacy

All data stays in your browser. No backend, no account, no API key, no analytics, no remote code. Redaction is a safety net, not a guarantee — the threat model and its honest limits: [SECURITY.md](SECURITY.md). Permissions explained: [PERMISSIONS.md](PERMISSIONS.md) and the manifest itself.

## Development

```bash
npm install
npm run typecheck   # strict TypeScript, exit 0 required
npm run lint        # eslint, 0 errors required
npm test            # vitest, 103 tests
npm run build       # builds dist/ (manifest, popup, background, content)
```

Then load `dist/` as an unpacked extension: `chrome://extensions` → Developer mode → Load unpacked.

Stack: TypeScript (strict), Manifest V3, Vite, vanilla DOM, Vitest, happy-dom for DOM tests, ESLint. The core (`src/core/`) is pure functions with zero DOM/chrome dependencies; the UI shell is deliberately thin. Contributing rules: [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Apache-2.0
