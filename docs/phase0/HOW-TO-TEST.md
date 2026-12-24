# How to run the Phase 0 test (no coding needed)

You will test the idea behind OpenCarry by hand, one time. Time needed: about 20–30 minutes. You install nothing.

## What you need

- One real half-finished coding project of yours. "Half-finished" means: you built part of it with a free AI and it is not done. Small is fine — even a 2–3 file script.
- The chat with the AI that helped you build it (call this AI #1).
- A DIFFERENT free AI chat (call this AI #2). Example: if AI #1 was Z.ai, make AI #2 Qwen or LM Arena.

## Steps

1. Open the AI #1 chat. Collect: the goal, the decisions you both made, what works, what is broken, any exact error text, and the latest version of every file. (This copying is exactly what the OpenCarry extension will do automatically later — you are doing it once by hand so we can prove the template works.)
2. Open docs/phase0/HANDOFF-TEMPLATE.md on GitHub, click the pencil (Edit) icon, or copy it into any text editor.
3. Fill every `[bracket]`. Paste FULL files, latest version only. Delete any line that says "none" that does not apply.
4. Redact secrets: replace every password, API key, token, and .env value with the word REDACTED.
5. Copy everything between the COPY FROM HERE and COPY TO HERE lines. Paste it as the FIRST message in AI #2. Send no other instructions with it.
6. Watch AI #2's first reply and score it with docs/phase0/CHECKLIST.md.
7. If AI #2 writes code, let it continue one or two more turns and check it stayed on the next step from section 7.
8. Write your scores and notes into docs/phase0/TEST-LOG.md, then tell the assistant the results in this chat.

## Rules for a fair test

- Do not fix or improve anything in the project while testing.
- Do not add extra explanations beyond the template — the template must stand alone.
- If AI #2 asks a question, write the question down. That is a template gap to fix, not a failure of yours.

## What happens with your results

The assistant improves the template to close every gap you report (v0.2), then Phase 1 (the real code) starts. Your scores become the Phase 4 baseline.
