# Permissions — why each one exists

OpenCarry asks for as little as possible. The v0.1 manifest requests exactly two permissions and no host access:

| Permission | Why |
|---|---|
| `storage` | Saves your project capsule in `chrome.storage.local`. Nothing else. |
| `activeTab` | Reserved for Phase 3's capture flow: reading the conversation text of the tab YOU are looking at, only after you click the OpenCarry icon. It is not used by the v0.1 popup itself. |

## What we deliberately do NOT ask for (v0.1)

- `<all_urls>` / any host permission — never. Capture works through `activeTab` on the tab you clicked.
- `scripting` — will be added in Phase 3 only if programmatic injection turns out to require it, and only for the active tab on your click.
- `tabs`, `downloads`, `cookies`, `history`, `identity`, `nativeMessaging` — not needed.
- Network access — the extension makes zero network requests. There is no server to talk to.

## Verify it yourself

1. `chrome://extensions` → OpenCarry → Details → Permissions.
2. You should see only storage-related access; "Site access" stays empty in v0.1.

When Phase 3 adds page capture, this file is updated first, with the reason for every new permission.
