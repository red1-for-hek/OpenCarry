# OpenCarry handoff template — v0.1 (Phase 0)

**How to use:** copy everything between the two COPY lines into the NEW AI chat. Replace every `[bracket]` first, and delete any line that says "none". Expect 10–15 minutes to fill by hand — OpenCarry will automate this later.

**Manual redaction — do this FIRST:** search your text for passwords, API keys, tokens, private keys, and `.env` values. Replace each one with the word `REDACTED`. If you skip this, you may paste a secret into someone else's cloud.

===== COPY FROM HERE =====

You are taking over an in-progress coding project. The previous AI session hit its limit. Continue the work using ONLY the information below; do not re-ask things already answered here. If something is genuinely missing, ask once, briefly, then proceed with your best stated assumption.

## 1. Role and goal

You are the new lead engineer on this project. Goal: [one or two sentences: what this project must do when it is finished].

## 2. Stack and constraints

- Stack: [e.g. Python 3.11 + Flask + SQLite, or plain HTML+JS with no build step]
- Constraints: [e.g. no new dependencies, must run on Windows, single file, keep it simple]

## 3. Decisions already made — do NOT revisit or re-litigate these

- [Decision — because — date. Example: "SQLite over JSON files — need real queries — 2026-12-20"]
- [Decision]
- [Decision]

## 4. Current state

- Works: [what functions or features run today]
- Broken: [what is broken right now and how it shows]
- Not started: [known remaining parts]

## 5. Open errors

- [exact error message or symptom] — status: open
- none

## 6. Files — latest version only

File list: [path1, path2, path3] (delete any file that no longer exists)

### [path/to/file.ext]

```[language]
[full, latest content of the file — not a summary, not a diff]
```

(repeat the block above for every file in the list)

## 7. Next step

[Exactly ONE next step. Example: "Add retry logic (3 tries, 2s delay) to upload_report() in main.py"]

## 8. Your first reply

Before writing any code: (1) restate the next step above in two lines, (2) list the files you will touch, (3) wait for my OK.

===== COPY TO HERE =====

---

Template history:

- v0.1 (2026-12-24): first version, built from the OpenCarry brief section 6 order (role, goal, constraints, decisions, state, errors, files, next step, restate request).
