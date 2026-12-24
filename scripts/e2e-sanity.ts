/**
 * E2E sanity check (not a test file — run via: npx tsx scripts/e2e-sanity.ts)
 * Builds a handoff from a realistic noisy conversation and prints the result.
 */
import { buildAutoHandoff } from '../src/core/handoff';

const turns = [
  { role: 'user', text: 'Help me build a small browser extension called ClipStash. It must be local-only (no backend, no account, no analytics), store everything in chrome.storage.local, and never auto-send anything on my behalf — copy fallback always. Use TypeScript strict + Manifest V3. I am not a programmer, so keep the build to one command.' },
  { role: 'assistant', text: 'Understood. Plan: (1) manifest + shell, (2) clip model + storage layer, (3) popup UI with save/search, (4) tests. Decisions: vanilla DOM for UI, Vitest for tests. Nothing sends anywhere.' },
  { role: 'user', text: 'Wrote 3 files，Ran 2 commands' },
  { role: 'assistant', text: 'Shell is up. Copy / Regenerate / Share buttons render fine. 14:32' },
  { role: 'user', text: 'looks good. IMPORTANT RULE: snippets must never overwrite a full file silently — always show a diff first.' },
  { role: 'assistant', text: 'Noted — diff-first merge is now a hard rule (rule 5). Next step: storage layer with schema migration.' },
  { role: 'user', text: 'ok continue. also my api key for testing is sk-abcdef1234567890abcdef — do not put this in the repo' },
  { role: 'assistant', text: 'The key stays out of the repo; tests use a fake token. Storage layer done: 12/12 tests green.' },
  { role: 'user', text: 'Wrote 1 files，Ran 1 command' },
  { role: 'assistant', text: 'Popup UI is functional. Remaining: search filtering and the export button. The export must write a JSON file the user downloads manually.' },
  { role: 'user', text: 'search filter keeps dropping items with special chars like C++ — fix that next please' }
];

const res = buildAutoHandoff(turns);
console.log('=== MODE:', res.mode, '| keyFacts:', res.keyFacts.length, '| promptChars:', res.promptChars, '| warnings:', res.warnings.length);
console.log('--- PROMPT START ---');
console.log(res.prompt);
console.log('--- PROMPT END ---');
