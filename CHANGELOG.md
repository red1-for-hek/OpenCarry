# Changelog

All notable changes to OpenCarry. Format loosely follows Keep a Changelog; versions are semver-ish while pre-1.0.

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
