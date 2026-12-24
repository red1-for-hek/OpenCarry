# OpenCarry — STATUS.md

Single source of truth for project state. Any agent or human reads this file first before touching anything.

- Updated: 2026-12-24
- Current phase: **Phase 0 of 5 — IN PROGRESS** (waiting for the user's manual test results)
- Owner: red1-for-hek (solo developer, no budget)
- Assistant: lead engineer role, works phase by phase, stops after each phase

## Done

- [x] Repo initialized: LICENSE (Apache-2.0), README, this STATUS.md
- [x] Phase 0 handoff template v0.1: docs/phase0/HANDOFF-TEMPLATE.md
- [x] Phase 0 checklist (scored, reusable for the Phase 4 resume test): docs/phase0/CHECKLIST.md
- [x] Step-by-step test guide for a non-coder: docs/phase0/HOW-TO-TEST.md
- [x] Results log for the manual test: docs/phase0/TEST-LOG.md

## Next (in order)

1. User runs the Phase 0 manual test once on a real half-finished project and reports checklist scores plus notes.
2. Assistant improves the template from those results (v0.2).
3. Phase 1 (core, pure functions + unit tests): schema, merge rules, extraction, redaction, budget, prompt builder.

## Decisions log

| # | Decision | Why |
|---|----------|-----|
| D001 | Browser extension (Manifest V3) is the primary tool, but Phase 0 is a plain-text template that works on ANY AI site with no install. | The user asked for something usable "in every way". The template IS the product; the extension later automates filling it. Phase 0 must need no code, no money, no install. |
| D002 | UI: vanilla DOM, no framework. Preact dropped for now. | Fewer dependencies and a smaller build for a solo maintainer. Revisit only if the side panel UI outgrows it. |
| D003 | Permissions: activeTab + storage + optional host permissions only. No `<all_urls>`. | Privacy is the product promise; fewer permissions means easier store review and less user fear. |
| D004 | Chrome and Edge first; Firefox after launch. | Brief's order; Firefox needs separate side panel API work. |
| D005 | Phase 0 redaction is MANUAL (the template warns the user to remove secrets). Automated redaction arrives in Phase 1 as a pure, tested function. | No code exists yet, so there is nothing to automate with. Never claim redaction that does not exist. |
| D006 | The Phase 0 checklist score is the project's one success metric, reused unchanged in Phase 4's repeatable resume test. | One metric end to end keeps the product honest and comparable over time. |
| D007 | Phase 0 ships docs only; no src/ folders yet. | Empty folders and placeholder code would be fake progress. Code starts in Phase 1 with tests. |

## Known bugs

None — no code exists yet.

## Waiting on the user

- Run the Phase 0 test once (docs/phase0/HOW-TO-TEST.md) and report the checklist scores and notes.
- Nothing else is blocking.

## Honesty notes

- The assistant can push files to this repo and read them back, but CANNOT see the user's browser, logged-in AI pages, or local machine, and cannot run the manual test for the user.
- Site adapters (Phase 3) will be built only from user-saved HTML samples with personal data removed; no invented selectors.
- No test output, benchmark, or screenshot will ever be fabricated. If something cannot be run or seen, it will be stated here.
