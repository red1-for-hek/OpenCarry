# OpenCarry — STATUS.md

Single source of truth for project state. Any agent or human reads this file first before touching anything.

- Updated: 2026-12-24
- Current phase: **Phase 2 of 5 — COMPLETE** (Phase 1 core + Phase 2 extension shell delivered; 66/66 unit tests passing)
- Owner: red1-for-hek (solo developer, no budget)
- Assistant: lead engineer role; user granted full autonomy ("continue all") on 2026-12-24

## Done

- [x] Repo initialized: LICENSE (Apache-2.0), README, this STATUS.md
- [x] Phase 0 handoff template v0.1, checklist, test guide, results log (docs/phase0/)
- [x] **Phase 1 — core pure functions (`src/core/`, zero DOM/chrome deps, 100% unit-tested):**
  - `schema.ts`: capsule data model v1 + structural validation + normalization. Bad imports are rejected with precise messages, never silently "fixed".
  - `redact.ts`: automated redaction (the Phase 1 version of D005) — API keys (sk-/ghp_/github_pat_/xoxb-/AIza/AKIA), JWTs, bearer tokens, credentials (`password: …` / `API_TOKEN=…` / `密码：…`), emails, phones, Luhn-validated cards. Markers like `[[REDACTED:apikey]]` are visible and counted.
  - `merge.ts`: merge rules with logs. Partial snippets NEVER overwrite full files. Shrink-by-half without a version bump is rejected. Stale versions rejected. Same-version conflicts kept stored + logged. Decisions deduped, error status transitions logged (regressions allowed), message excerpts capped at 12.
  - `extract.ts`: fenced-code extraction from conversation text, version detection from fence metadata (`v4`), snippet-marker detection (`...` / "rest of the file"), **no path guessing** — pathless blocks are "unattributed" for manual assignment. Next-step lines from assistant messages only, fenced TODO lines masked out.
  - `prompt.ts`: renders the 8-section template (frozen order) with an untrusted-data marker on every file block. Section 8 always ends with the restate-first instruction.
  - `budget.ts`: deterministic shrinking — fixed errors dropped first, then long file contents truncated at 800 chars with an explicit `[truncated]` marker. Skeleton stays complete under any budget. Est. tokens = chars/4 (heuristic, labeled as such).
- [x] **Phase 2 — extension shell:**
  - `manifest.json` MV3: `activeTab` + `storage` only (D003), no host permissions, no content-script registration (Phase 3 injects programmatically).
  - `background/main.ts`: owns the capsule store, message router (`opencarry:getCapsule` / `opencarry:saveCapsule`), auto-creates a capsule on install.
  - `shared/storage.ts`: chrome.storage wrapper + memory store; `saveCapsule` refuses invalid data.
  - `popup/`: presenter (pure view-model, tested) + DOM shell (all values via textContent, zero innerHTML). One click → full handoff prompt on the clipboard; clipboard-blocked fallback shows a textarea.
  - `content/main.ts`: ping-only wiring stub; real capture is Phase 3.
  - Build: Vite, three configs — popup (ESM), background worker (ESM), content (IIFE). `npm run build` → `dist/` with manifest.json, popup.html, assets, background.js (8.2 kB), content.js (0.15 kB).
  - ESLint wired: `npm run lint` with node globals scoped to scripts/ — no decorative configs.
- [x] CI workflow (`.github/workflows/ci.yml`): install → lint → strict typecheck → vitest → build → upload dist artifact.

## Verified (real runs, 2026-12-24, Node v24.23.0 / vitest 2.1.x)

- `npx vitest run` → **8 files, 66 tests, all passing.** Covers every required scenario: partial snippets, duplicate paths, huge files (30k–150k chars), injected instructions inside code blocks.
- `npx tsc --noEmit` (strict + noUncheckedIndexedAccess) → exit 0.
- `npx eslint .` → 0 errors (node globals scoped to scripts/).
- `npm run build` → all three bundles build; dist tree verified.
- CI has NOT run on GitHub yet — it triggers on the next push; the next manual check is to watch the Actions tab go green.

## Next (in order)

1. Push Phase 1+2, verify CI green on GitHub.
2. **Phase 3 — capture adapters.** Generic text-based capture first (works on any AI site, plain-text in/out). Site-specific adapters for ChatGPT/Claude/Gemini etc. ONLY after the user saves real page HTML with personal data removed (D-decision stands: no invented selectors). User is non-coder — the assistant prepares a step-by-step "how to save page HTML" guide.
3. **Phase 4 — release engineering:** icons, zip packaging, Playwright smoke test (popup loads, copy works), lockfile + `npm ci` in CI, repeatable resume test using the Phase 0 checklist on 3 free AIs.
4. **Phase 5 — launch:** GitHub release, Chrome Web Store ($5 — skipped unless fee waived), Edge Add-ons (free, confirmed via Microsoft Learn docs), README GIF.

## Decisions log

| # | Decision | Why |
|---|----------|-----|
| D001 | MV3 extension primary; Phase 0 was a plain-text template usable on ANY AI site with no install. | Usable "in every way" per the brief; template IS the product skeleton. |
| D002 | UI: vanilla DOM, no framework (Preact dropped). | Fewer deps, smaller build, solo maintainer. |
| D003 | Permissions: activeTab + storage only. No `<all_urls>`. Content scripts injected programmatically, never registered site-wide. | Privacy is the product promise; easiest store review. |
| D004 | Chrome/Edge first; Firefox after launch. | Brief order; Firefox needs separate MV3 sidebar work. |
| D005 | Phase 0 redaction was manual; automated redaction is pure + tested functions from Phase 1. | Never claim redaction that does not exist. |
| D006 | The Phase 0 checklist score is the ONE success metric, reused in Phase 4's repeatable resume test. | One metric end-to-end keeps the product honest. |
| D007 | Phase 0 shipped docs only; code started in Phase 1 with tests. | Placeholder code = fake progress. |
| D008 | Merge safety: `partial: true` snippets never replace content; a full replacement that shrinks content >50% without a version bump is rejected (override: `force: true`); stale declared versions rejected; same-version content conflicts keep stored data + log. | "A partial code snippet must never silently overwrite a complete file" is a hard rule from the brief; every other silent-loss path is closed the same way. |
| D009 | The capsule stores recent message excerpts but the v0.1 handoff prompt renders only the 8 template sections (no chat log). | The template is the product; the prompt must stay short. Excerpts remain available for Phase 3 UX decisions. |
| D010 | No path guessing: a fenced block without a path annotation is "unattributed" and waits for manual assignment in the UI. | A guessed path is a silent overwrite waiting to happen. |
| D011 | Redaction kinds v1: apikey, jwt, bearer, credential (EN+CN labels), email, phone, card (Luhn). Disabled per-call via options; every hit counted and shown. | Deterministic and testable; honest about never being complete. |
| D012 | Vite with three configs (popup ESM / worker ESM / content IIFE single file). Content script intentionally NOT in manifest.json. | MV3 content scripts cannot be ES modules; programmatic injection via activeTab is the permission story. |
| D013 | A leftover draft tree from a previous session (adapters/, side-panel UI, checkpoint prototype using a different schema) was DELETED, not merged. | Two conflicting architectures in one repo is worse than one clean restart; the draft's ideas return in later phases if useful. |
| D014 | ESLint + @types/node wired into package.json with a `lint` script and a CI step; orphaned old-design files (panel.html, stale resume-prompts, unused Prettier configs) deleted; PERMISSIONS/CONTRIBUTING/CHANGELOG rewritten to match the shipped popup v0.1. | A config file that cannot run is a lie; docs that describe code that does not exist are worse. Everything pushed must match reality. |

## Known bugs

None known. One regex bug was found and fixed during development (credential rule's leading-char class prevented bare `password:` from matching) — fixed by restructuring the pattern, covered by tests.

## Waiting on the user

1. Watch the repo's Actions tab after this push: CI should be green (lint + typecheck + 66 tests + build).
2. Phase 0 manual test is still the fastest way to improve the template — 10 minutes with a real half-finished project (docs/phase0/HOW-TO-TEST.md).
3. Phase 3 needs 1–2 saved page-HTML samples (personal data removed) for site adapters; a step-by-step guide comes with Phase 3.

## Honesty notes

- The assistant can push files and read them back, but CANNOT see the user's browser, logged-in AI pages, or local machine, and cannot run the manual test for the user.
- Test counts, build sizes, and exit codes above come from real runs in the dev sandbox (Node v24.23.0, vitest 2.1.x); they will be re-verified by CI on GitHub.
- Site adapters (Phase 3) will be built only from user-saved HTML samples with personal data removed; no invented selectors.
- No test output, benchmark, or screenshot will ever be fabricated. If something cannot be run or seen, it is stated here.
