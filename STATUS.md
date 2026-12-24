# OpenCarry — STATUS.md

Single source of truth for project state. Any agent or human reads this file first before touching anything.

- Updated: 2026-12-25
- Current version: **v0.3.0 — first-real-test fixes shipped (capture quality, prompt depth, fixed popup), awaiting the user's second 2-chatbot test**
- Owner: red1-for-hek (solo developer, no budget)
- Assistant: lead engineer role; user granted full autonomy ("continue all") on 2026-12-24

## v0.3.0 (2026-12-25) — the user tested v0.2.0 for real; three failures, three fixes

The user's first real test (on z.ai web chat) reported: junk capture from the whole screen, a tiny fixed-size handoff prompt without full context, and a popup that clipped and resized. All three fixed:

1. **Capture**: UI-chrome line filter (`denoiseText` — Copy/Regenerate/timestamps/spinners stripped as whole lines), message-container heuristic v2 (substance bars + chrome/narrow/sidebar-list rejection, two-tier), adapter + roleattr captures denoised too.
2. **Prompt depth**: verbatim ask up to 2400 chars (was 220 of the first line); new "Key facts, decisions & constraints" section extracted from the WHOLE chat; "Where this leaves off" now quotes the last user message verbatim + last AI tail; history scroll-load pulls older messages into virtualized DOMs before capture; budgets raised (digest 16k→2.2k tiers, prompt cap 32k); tool-echo turns ("Wrote 1 files，Ran 2 commands") dropped; user turns compressed later than assistant turns.
3. **Modes are advisory only**: hints describe, never command (the old filegen hint ordered the target AI to "produce the FULL next version" on a wrong 56% guess). Classifier gained dev vocabulary + a ≥2.0 evidence bar; the e2e conversation misdetected "filegen 92%" now classifies "coding".
4. **Popup**: fixed 400×580 frame, static header, only the middle scrolls — no clipping, no size jumps.

## Product pivot (v0.2.0, user direction on 2026-12-24)

The user reframed the product: OpenCarry is **not only for developers**. Any chat — normal conversation, coding, research, writing/file generation — should be grabbable intelligently and handed to another AI with one click, and the handoff should be able to continue there. The coding capsule (v0.1) stays in the core as a power feature; the product surface is now the **universal handover pipeline**:

```
click icon → capture conversation (DOM, text only) → classify mode
           → condense digest (keep original ask + state-carrying turns)
           → redact secrets → adaptive handoff prompt → Copy / open target AI
           → on the new AI: click icon → "Fill this chat's input box" (NEVER sends)
```

## Done

- [x] v0.1 core + extension shell (see CHANGELOG 0.1.0): capsule schema, redaction, merge, extraction, 8-section coding prompt, budget, popup shell — 66 tests.
- [x] **v0.2 core (all pure functions, unit-tested):**
  - `classify.ts`: chat-mode detection (coding / filegen / research / general) via deterministic signal scoring — code fences, file paths, error words, writing intent, artifact words, research words, source words; CJK keywords matched without `\b` (word boundaries never match Chinese — found by tests, fixed).
  - `condense.ts`: the "grab what matters" step — filler dropping, first-user-turn always kept, newest turns kept whole, per-turn compression by line informativeness, code fences capped with visible markers, deterministic shrink ladder ending in a skeleton (first ask + latest state) at tiny budgets.
  - `handoff.ts`: `buildAutoHandoff` — classify → condense → redact (before anything renders) → adaptive prompt. Mode-specific guidance for coding/research/filegen/general; untrusted-data note in every variant; tiered digest budgets (12k → 8k → 5k → 3k → 1.8k chars) against the final prompt cap; warnings for the popup.
  - `redact.ts`, `budget.ts`, `prompt.ts`, `schema.ts`, `merge.ts`, `extract.ts`: unchanged from v0.1 (still the capsule power path).
- [x] **v0.2 content script (`src/content/`):**
  - `extract-dom.ts`: three-tier extraction — (1) per-site adapter selector tables for ChatGPT, Claude, Gemini, DeepSeek, Copilot, Perplexity, Kimi, Qwen, Grok (multi-candidate tiers; best-effort, awaiting live-site reports); (2) `[data-message-author-role]` role attribute; (3) generic fallback (message-list container heuristic + role alternation, only when a chat input box exists on the page). `textContent` only, caps at 400 turns / 300k chars. `fillChatInput`: textarea (native setter + input event) or contenteditable (insertText with verify + textContent fallback); **never presses send, never synthesizes Enter**.
  - `main.ts`: `opencarry:capture` / `opencarry:fill` / `opencarry:ping` message surface, inject-once guard.
- [x] **v0.2 background:** last-handoff store (`opencarry:saveHandoff` / `getHandoff` / `clearHandoff`) with payload validation (size-capped) on top of the v0.1 capsule router.
- [x] **v0.2 popup:** auto-capture on open (click icon = the one click), mode chips (Auto/Coding/Research/Writing/Chat) rebuilding live, preview, Copy with clipboard-blocked fallback, 9-target AI grid (opens tab + carries handoff), "Fill this chat's input box" on fresh chats, honest error states (system pages, non-chat pages). All values via `textContent`.
- [x] Manifest v0.2.0: added `scripting` (programmatic injection on the user's click; still no host permissions, no site-wide registration). Description updated to the universal pitch.
- [x] Test guide for the user's exact plan: [docs/testing/TEST-WITH-2-AIS.md](docs/testing/TEST-WITH-2-AIS.md) (load → chat on AI #1 → capture → hand to AI #2 → 6-check / 12-point score).

## Verified (real runs, 2026-12-25, sandbox)

- `npx vitest run` → **12 files, 103 tests, all passing.** v0.3 coverage: verbatim ask, whole-chat key facts, noise-turn dropping, advisory-mode-hint regression guard, sidebar rejection, UI-chrome stripping, scroll-load no-op, classifier evidence bar.
- `npx tsc --noEmit` (strict + noUncheckedIndexedAccess) → exit 0.
- `npx eslint .` → 0 errors.
- `npm run build` → dist/ built: manifest 0.3.0, popup.html + assets, background.js, content.js (extractor + denoiser + scroll-load included).
- E2E sanity script (`scripts/e2e-sanity.ts`) run for real: a simulated noisy conversation produces a prompt with verbatim ask, key facts (secret properly `[[REDACTED:apikey]]`), clean digest without echo turns, verbatim last exchange, mode=coding.
- NOT yet verified (needs the user): live capture on real logged-in chat sites — especially whether the generic fallback now behaves on z.ai web chat.

## Next (in order)

1. **User runs the 2-chatbot test again on v0.3.0** (docs/testing/TEST-WITH-2-AIS.md) — same 6-check / 12-point score, plus: is the popup now full-size and stable? does the prompt carry the beginning of the chat?
2. Fix adapter selectors from the reports (selector truth comes only from real pages).
3. Phase 4 release engineering: icons, zip packaging into a GitHub release, optional Playwright smoke.
4. Phase 5 launch: Edge Add-ons listing (free), README GIF.

## Decisions log

| # | Decision | Why |
|---|----------|-----|
| D001 | MV3 extension primary; Phase 0 was a plain-text template usable on ANY AI site with no install. | Usable "in every way" per the brief; template IS the product skeleton. |
| D002 | UI: vanilla DOM, no framework (Preact dropped). | Fewer deps, smaller build, solo maintainer. |
| D003 | Permissions: activeTab + storage (+ scripting v0.2) only. No host permissions. Content scripts injected programmatically on the user's click. | Privacy is the product promise; easiest store review. |
| D004 | Chrome/Edge first; Firefox after launch. | Brief order; Firefox needs separate MV3 sidebar work. |
| D005 | Phase 0 redaction was manual; automated redaction is pure + tested functions from Phase 1. | Never claim redaction that does not exist. |
| D006 | The Phase 0 checklist score is the ONE success metric, reused in Phase 4's repeatable resume test. | One metric end-to-end keeps the product honest. |
| D007 | Phase 0 shipped docs only; code started in Phase 1 with tests. | Placeholder code = fake progress. |
| D008 | Merge safety: partial snippets never replace content; shrink-by-half without a version bump rejected (`force` overrides); stale versions rejected; same-version conflicts keep stored data + log. | Hard rule from the brief; every silent-loss path closed. |
| D009 | The v0.1 capsule stores message excerpts but the coding prompt renders only the 8 template sections. | The template is the product; the prompt must stay short. |
| D010 | No path guessing: a fenced block without a path annotation is "unattributed" and waits for manual assignment. | A guessed path is a silent overwrite waiting to happen. |
| D011 | Redaction kinds v1: apikey, jwt, bearer, credential (EN+CN labels), email, phone, card (Luhn). Disabled per-call; every hit counted and shown. | Deterministic and testable; honest about never being complete. |
| D012 | Vite with three configs (popup ESM / worker ESM / content IIFE single file). Content script intentionally NOT in manifest.json. | MV3 content scripts cannot be ES modules; programmatic injection via activeTab is the permission story. |
| D013 | A leftover draft tree from a previous session was DELETED, not merged. | Two conflicting architectures in one repo is worse than one clean restart. |
| D014 | ESLint + @types/node wired; orphaned old-design files deleted; docs rewritten to match shipped code. | A config that cannot run is a lie; docs must match reality. |
| **D015** | **v0.2 pivot: universal handover is the product surface; the one-click flow is capture → adaptive digest → copy/fill; the capsule (8-section coding prompt) stays in core as the power path.** | User direction: "not only for developers — any chat, research, file gen… one click auto." |
| **D016** | **Universal prompt = deterministic pipeline, no ML, no network: signal-scored mode detection + rule-based condensing.** | Zero backend promise (rule 1) and reproducibility: same chat → same handoff. |
| **D017** | **Fill writes the prompt into the input box but NEVER sends; Copy fallback always present.** | Hard rule 6 stands even under the "one click auto" framing: the human presses Send. |
| **D018** | **Generic DOM fallback requires a chat input box on the page and infers roles by alternation (first turn = user).** | Prevents inventing fake conversations on non-chat pages; alternation is right more often than any naive guess. |
| **D019** | **Site adapter selectors are multi-candidate and validated ONLY by live-site reports (2-chatbot test / adapter_report template).** | No invented selector truth; the generic fallback keeps the product working meanwhile. |
| **D020** | **v0.3: mode hints are advisory text, never imperatives; a mode needs score ≥ 2.0 to beat general.** | A wrong 56% guess commanding "produce the FULL next version" derailed the user's first real test. |
| **D021** | **v0.3: the original ask is verbatim (≤2400 chars) and key facts are extracted from the whole chat; echo turns are noise.** | The digest is lossy by design; the ask and the decisions must never be. |
| **D022** | **v0.3: popup frame fixed 400×580; only the middle scrolls.** | Chrome clips content-sized popups at 600px and the height jumped between opens — read as broken by the user. |

## Known bugs

None known. Fixed during v0.3 from the user's first real test: screen-junk capture (chrome lines + wrong containers), mid-chat capture start (virtualized DOM), 220-char original ask, missing key facts, bossy wrong-mode instructions, popup clipping/resizing. All covered by tests or the e2e sanity script now.

## Waiting on the user

1. **Run the 2-chatbot test again on v0.3.0** — docs/testing/TEST-WITH-2-AIS.md, ~15 minutes, then report per-site results. New questions that matter: is the captured prompt carrying the START of the chat? is the popup full-size and stable? any junk lines left?

## Honesty notes

- The assistant can run real automated tests in the sandbox but CANNOT see the user's browser, logged-in AI pages, or run the manual test for the user.
- Site adapter selector tables were written WITHOUT access to logged-in pages. They are best-effort and marked as such; the generic fallback and the role-attribute tier cover misses. Live-site truth comes from the user's test reports only.
- No test output, benchmark, or screenshot will ever be fabricated. If something cannot be run or seen, it is stated here.
