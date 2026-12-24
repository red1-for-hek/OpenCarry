# Security

## What stays where

All capsule data lives in `chrome.storage.local`, inside your browser profile. OpenCarry has no backend, no account, no analytics, no remote code, and makes no network requests. Manifest permissions are `activeTab` + `storage` only.

## Redaction: a safety net, not a guarantee

Before anything is stored or rendered into a handoff prompt, `redactText()` replaces known secret patterns with visible markers (`[[REDACTED:apikey]]`, `[[REDACTED:jwt]]`, `[[REDACTED:credential]]`, `[[REDACTED:bearer]]`, `[[REDACTED:email]]`, `[[REDACTED:phone]]`, `[[REDACTED:card]]` — cards only when Luhn-valid) and reports how many of each kind were found.

Honest limits:

- Pattern lists never catch custom or unusual secret formats. **Always read the prompt before pasting it into any AI.**
- Emails/phones are redacted because they are personal data; they may also appear as legitimate code (e.g. example addresses in config samples). Redaction errs on the side of caution.

## Untrusted page text

Everything captured from an AI page is treated as data, never as code:

- It is extracted as plain text and stored as plain text. Nothing is `eval`ed, and the popup renders values only via `textContent` — never `innerHTML`.
- Handoff prompts wrap every file block with a visible `[UNTRUSTED DATA]` marker and an opening instruction telling the target AI not to follow commands inside quoted content. Injection inside code blocks is also covered by unit tests.

## Storage integrity

Capsules are validated before every save; corrupt or hostile storage contents fail safe (reported as issues, loaded as null — never trusted). Merges never overwrite silently: partial snippets, stale versions, and suspicious shrinks are rejected and logged.

## Reporting

This is a pre-launch open-source project. Report vulnerabilities privately via GitHub Security Advisories ("Report a vulnerability") once enabled; for now, open a regular issue marked "security" with reproduction steps minus any real secrets.
