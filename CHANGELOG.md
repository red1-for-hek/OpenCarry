# Changelog

All notable changes to OpenCarry. Format loosely follows Keep a Changelog; versions are semver-ish while pre-1.0.

## 0.3.0 — 2026-12-25

**The "first real test" fix release.** The user ran v0.2.0 against a live chat and reported three failures, verbatim: it collected "unusual things from the entire screen, not from chat"; the handoff prompt was "tiny lil fixed sized" and "not getting full context"; and the popup UI was "cutting" with a "dynamic" size. Every one of the three is addressed here with real code and real tests (97 → 103).

### Fixed — capture grabbed the whole screen

- **UI-chrome line filter** (`denoiseText`): button labels (Copy / Regenerate / Share / Good response…), timestamps (14:32, 2:32 PM), spinner texts (Thinking…, Searching…), bare emoji/symbol lines and "You said:"-style role prefixes are stripped from every captured turn — matched as WHOLE lines only, so real messages that merely mention these words are untouched.
- **Message-container heuristic v2** (generic fallback): the container must hold a real conversation — at least one child ≥ 120 chars (AI replies are long) or two ≥ 60, total ≥ 200 chars; containers inside `nav/aside/header/footer`/ARIA-chrome are rejected; narrow regions (< 280px, real-browser guard) are rejected; many-item/few-substantive lists (sidebar chat history) are rejected. Two-tier selection so short-message threads still work.
- Adapter and role-attribute captures are denoised too, not just the generic path.

### Fixed — tiny handoff prompt with no full context

- **The original ask is now verbatim and generous** (up to 2400 chars, cut at line boundaries). v0.2 kept only the first 220 chars of the first LINE of the first message — it threw away exactly the part that defines the task.
- **New prompt section 2 — "Key facts, decisions & constraints"** (`extractKeyFacts`): scans the WHOLE conversation line-by-line and keeps the highest-signal lines (decisions, must/never rules, next steps, errors, file paths), so decisions buried mid-chat survive even when their turns get compressed. Shown in the popup as a fact count.
- **New prompt section 4 — "Where this leaves off"**: the human's LAST message verbatim (up to 1200 chars) plus the tail of the last AI reply, replacing the 160-char single-line fragment.
- **History scroll-load** (`loadChatHistory`): virtualized chats keep only visible messages in the DOM, so capture silently started mid-chat. Before extraction the chat region is scrolled to the top (bounded: ≤ 12 steps, stops when nothing loads twice, original scroll position restored) to pull older messages in. No-op where layout metrics are unavailable.
- **Bigger honest budgets**: digest tiers now 16k → 11k → 7k → 4k → 2.2k chars; final prompt cap default 32000 (~8k tokens). Fixed sections (ask / facts / last exchange) have 4 compactness levels so the complete skeleton still fits even tiny caps.
- **Tool/status echo turns dropped** (`isNoiseTurn`): lines like "Wrote 1 files，Ran 2 commands" carry zero conversation state and were a large share of the junk in the first test.
- **User turns are protected harder than assistant turns** when over budget (higher cap, compressed later) — the human's requirements matter more than AI prose.

### Fixed — wrong mode turning into a bossy instruction

- Mode guidance is now **advisory hints only** ("Topic hint: CODING (auto-detected, may be wrong — ignore it if it does not fit)"). The old filegen hint commanded the receiving AI to "produce the FULL next version" — a wrong 56% guess derailed the test conversation. Regression-tested: the forbidden imperative must never reappear.
- Classifier: dev vocabulary (manifest, popup, schema, migration, typescript, lint…) now feeds the coding score; a winner needs score ≥ 2.0 to beat the general floor — thin evidence no longer produces confident wrong modes. Verified: the test conversation that was misdetected "filegen 92%" is now "coding".

### Fixed — popup UI clipping and resizing

- The popup frame is now **fixed 400×580 on every open**; header and status bar stay visible and only the middle area scrolls. v0.2 had width but no height, so Chrome clipped content at 600px and the height changed with each capture.
- Static branded header (OpenCarry / "carry any chat"), consistent spacing, hover states, thin scrollbars.

### Tests

- 97 → **103 passing**. New coverage: verbatim ask, whole-chat key facts, noise-turn dropping, advisory-only mode hints (regression guard), sidebar rejection, UI-chrome line stripping, scroll-load no-op safety, classifier threshold. Full gate: vitest + strict tsc + eslint + production build, all green locally.

### Honest limits

- z.ai web chat (the site the first test used) has NO hand-written adapter — it relies on the improved generic fallback. If capture still misbehaves there, an adapter_report issue with the DOM structure will settle it.
- Scroll-load helps with virtualized history but cannot recover messages the site no longer serves in that session.

## 0.2.0 — 2026-12-24

**The product pivot: OpenCarry is no longer coding-only.** Any chat — normal conversation, coding, research, writing/file generation — can now be grabbed intelligently and handed to another AI in one click, and the handoff can continue on the new AI. Built directly on the user's direction: "not only for developers… one click auto… continue on there too."

### Added

- **Universal handover pipeline** (`src/core`, pure functions, fully unit-tested):
  - `classify.ts` — chat-mode detection (coding / writing / research / general) by deterministic signal scoring: code fences, file paths, error words, writing intent, artifact words, research words, source words; English and Chinese keywords. Same chat in → same mode out, no ML, no network.
  - `condense.ts` — the intelligent grab: drops filler turns, always keeps the original ask (first user turn) and the newest exchanges nearly whole, compresses middle turns by line informativeness, caps oversized code blocks with visible `[code truncated by OpenCarry]` markers, and shrinks deterministically down to a skeleton under tight budgets.
  - `handoff.ts` — `buildAutoHandoff`: classify → condense → **redact before anything renders** → adaptive prompt. The prompt shape changes with the detected mode (coding discipline / research findings & sources / writing tone & structure / plain continuation) and always marks the digest as quoted DATA, never instructions. Tiered budgets (12k→1.8k chars) with honest `dropped` reporting.
- **Real capture** (`src/content`):
  - Three-tier DOM extractor: per-site adapter tables (ChatGPT, Claude, Gemini, DeepSeek, Copilot, Perplexity, Kimi, Qwen, Grok — multi-candidate, best-effort), the `data-message-author-role` convention, and a generic message-list heuristic with role alternation that only runs when a chat input box exists. `textContent` only — page text is data, never executed (400 turns / 300k chars caps).
  - `fillChatInput`: writes the handoff into a textarea (native setter + `input` event) or contenteditable box (`insertText` with verification + fallback). **Never clicks send, never synthesizes Enter** — hard rule 6 stands: the human presses Send.
- **One-click popup UX:**
  - Clicking the icon captures immediately; the popup shows turn count, detected mode with confidence, warnings (including redaction hits), a live preview, and mode chips (Auto/Coding/Research/Writing/Chat) that rebuild the prompt on click.
  - `1 · Copy handoff prompt` (with clipboard-blocked fallback) and a 9-target AI grid that saves the handoff and opens the target in a new tab.
  - On a fresh chat page the popup becomes the continuation tool: **"Fill this chat's input box"** writes the last handoff, ready for the user to send.
  - Honest error states for system pages (chrome://) and non-chat pages.
- **Background**: last-handoff store (`saveHandoff`/`getHandoff`/`clearHandoff`) with payload validation, so a handoff survives closing the popup.
- **Manifest 0.2.0**: `scripting` permission added for click-time injection (still only activeTab + storage + scripting; no host permissions, nothing site-wide).
- **Tests**: 66 → **97 passing**, including DOM-level extractor/filler tests under happy-dom against synthetic chat pages (adapter tier, role-attribute tier, generic fallback, non-chat honesty).
- **docs/testing/TEST-WITH-2-AIS.md** — the user's exact validation plan: load the extension, chat on AI #1, capture, hand over to AI #2, score 6 checks (12 points), report per-site.

### Fixed

- CJK keywords never matched in the classifier (`\b` word boundaries are meaningless between Chinese characters) — caught by the classifier's own regression test.
- Over-budget condensing could not reach small budgets (protected turns stayed large) — now ends deterministically in a skeleton that respects the cap.
- `document.execCommand('insertText')` can throw instead of returning false — now verified and fallen back.

### Honest limits

- Per-site selector tables were written without access to logged-in pages; they are best-effort and may miss, in which case the generic fallback takes over (roles inferred by alternation — usually right, occasionally mislabeled). The 2-chatbot test and adapter reports turn this into real selector truth.
- Live capture/fill on real chat sites is NOT verified yet — that is exactly what the user's 2-chatbot test measures.

## 0.1.0 — 2026-12-24

First working release: the capsule engine and the popup shell. Phase 0 (handoff template) plus Phases 1–2 of the roadmap; Phases 3–5 are scoped in STATUS.md.

### Added

- **Capsule core** (`src/core`, pure functions, 66 unit tests passing):
  - Capsule schema v1 with structural validation (precise issue messages) and best-effort normalization — bad stored/imported data fails safe instead of crashing.
  - Merge rules with logs: partial snippets NEVER overwrite full files; stale versions rejected; same-version content conflicts keep the stored file; a shrink-by-half replacement without a version bump is rejected (`force` overrides); decisions deduped; error status transitions logged, regressions allowed; recent messages capped at 12.
  - Deterministic extraction from conversation text: fenced code blocks, `path=` fence metadata, version detection (`v4`), snippet markers ("...rest unchanged") route to partial; pathless blocks are never guessed — they wait for manual assignment; assistant-only "Next:"/"下一步" lines become the single next step; TODO lines inside code fences are masked out.
  - Secret redaction with visible markers and hit counts: API keys (sk-/ghp_/github_pat_/xoxb-/AIza/AKIA), JWTs, bearer tokens, credentials (`password: …`, `API_TOKEN=…`, `密码：…`), emails, phone numbers, Luhn-validated cards.
  - Handoff prompt builder in the frozen 8-section template order, with an `[UNTRUSTED DATA]` marker on every file block and a data-not-instructions preamble (injection-tested).
  - Deterministic size budget: fixed errors dropped first, then file contents truncated at 800 chars with explicit `[truncated — N chars total]` markers; the 8-section skeleton stays complete under any budget; honest stats (chars, est. tokens, dropped list).
- **Extension shell** (Manifest V3, Chrome/Edge):
  - Popup: project overview, warning list (empty goal / next step / summary-only files), one-click "Copy handoff prompt" with clipboard-blocked fallback textarea. All dynamic values rendered via `textContent` — page text can never execute or inject markup.
  - Background service worker owning the capsule store; message router for get/save; auto-creates a capsule on install.
  - Storage layer: chrome.storage.local wrapper + in-memory store for tests; `saveCapsule` refuses anything that fails validation.
  - Content-script wiring stub (ping only); real capture arrives in Phase 3 via programmatic injection (activeTab only, no host permissions).
  - `npm run build` → `dist/` (manifest.json, popup.html, assets, background.js ≈ 8 kB, content.js ≈ 0.2 kB).
- **Quality**: CI workflow (lint → strict typecheck → vitest → build → dist artifact), release workflow on version tags, ESLint with zero-error gate, SECURITY.md / PERMISSIONS.md, issue templates.

### Not yet (honest list)

- No capture flow yet: the popup shows and copies the capsule; editing and page capture are Phase 3.
- No site-specific automation — copy & paste works everywhere; site adapters wait for user-saved page fixtures (see CONTRIBUTING.md). No selectors were invented.
- No extension icons (the extension loads fine without them; first packaging task).
- No Firefox build (MV3 differences deferred to post-launch).
- CI has not run on GitHub yet — it triggers on the first push of this release.
