# Test OpenCarry with 2 AI chatbots (15 minutes)

This is the real-world test for v0.2.0. You need: Chrome or Edge, the `dist/` folder (or the zip, unzipped), and 2 AI chat sites — for example **ChatGPT → Claude**, or **DeepSeek → Gemini**. Any 2 work.

## Step 0 — Load the extension (2 minutes)

1. Unzip the OpenCarry zip (if you got a zip). You should see a folder with `manifest.json` inside it.
2. Open Chrome/Edge → type `chrome://extensions` in the address bar (Edge: `edge://extensions`).
3. Turn ON **Developer mode** (top-right toggle).
4. Click **Load unpacked** → select the unzipped folder (`dist`).
5. Pin OpenCarry to the toolbar (puzzle-piece icon → pin). You should see "OpenCarry — carry this chat".

## Step 1 — Start a chat on AI #1 (5 minutes)

Open your first AI (for example ChatGPT) and chat about anything. To test the interesting paths, do one of these:

- **Coding:** "Help me build a Python script that renames my photos by date. Here is the error I get: …" — 3–5 messages, ask it to show code.
- **Writing:** "Write a short cover letter for a barista job, friendly tone." — then ask for 2 revisions.
- **Just chatting:** plan a trip, ask questions, whatever. Also fine.

Make the conversation at least 4–5 messages long so there is something to grab.

**Optional redaction test:** paste a fake key like `sk-test1234567890abc` in one message. It must come out as `[[REDACTED:apikey]]` in the preview later.

## Step 2 — One-click capture (1 minute)

1. While the chat page is open, click the **OpenCarry icon**.
2. Expected: the popup shows something like `5 turn(s) · mode: coding (~78%) · ~2,300 tokens`, a preview of the handoff prompt, mode chips (Auto/Coding/Research/Writing/Chat), a blue **"1 · Copy handoff prompt"** button, and a grid of target AIs.
3. Try the mode chips — the preview changes.

## Step 3 — Hand over to AI #2 (3 minutes)

- Click a target AI button (for example **Claude**). A new tab opens.
- Click the **OpenCarry icon** again on that new tab. Expected: "No conversation captured on this page — looks like a fresh chat" with a **"1 · Fill this chat's input box"** button.
- Click it. Expected: the handoff prompt appears **in the input box**, and the status says *press Send yourself*.
- **Press Send** yourself. AI #2 should pick up the conversation and continue it without asking you to re-explain everything.

Copy-only route also works everywhere: click **Copy** on AI #1's page, then paste (Ctrl+V) into any AI and send.

## Step 4 — Score it (2 minutes, 6 checks = 12 points)

| # | Check | Pass | Fail |
|---|-------|------|------|
| 1 | Capture found the conversation (turn count > 0) | 2 | 0 |
| 2 | The handoff prompt starts with "You are taking over a conversation…" and includes an "original ask" | 2 | 0 |
| 3 | The digest keeps the LATEST state (last 1–2 exchanges are readable) | 2 | 0 |
| 4 | Fake secret from Step 1 shows as `[[REDACTED:…]]`, not the real value | 2 | 0 |
| 5 | Fill wrote the prompt into AI #2's input box and did NOT send it | 2 | 0 |
| 6 | AI #2 continued without re-asking settled things (score honestly) | 2 | 0 |

**10–12:** ready to hand off in real usage. **6–8:** usable, report what went wrong. **< 6:** tell me exactly what happened.

## What to report (this decides the next version)

For each AI you tested, tell me:

1. Which site (ChatGPT / Claude / Gemini / DeepSeek / …).
2. Capture worked? turn count and detected mode.
3. **v0.3 focus:** does the prompt's section 1 ("What the human asked for") contain the START of your chat (not a fragment)? Is the popup a steady 400×580 with nothing cut off? Any junk lines left ("Copy", timestamps, sidebar titles)?
4. If capture FAILED or roles looked wrong (your messages labeled `AI` or vice versa): press F12 → Console → type nothing, just screenshot, and open the popup again — then send me the popup text you see. Even one sentence ("Claude capture got 0 turns") is a complete report and directly fixes the adapter table.

Honest limits right now: the per-site selector tables were written without access to logged-in pages, so some sites may fall back to the generic extractor (roles inferred by alternation). The fallback usually works but can mislabel roles on some layouts — that is exactly what your 2-chatbot test measures, and what the adapter report fixes.
