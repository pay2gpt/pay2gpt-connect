# Chrome Web Store submission

Item `aghmjckmichlalkaaaakkcljdmilhmdj` (publisher Pay2GPT, dev@pay2gpt.com).
Store page: https://chromewebstore.google.com/detail/aghmjckmichlalkaaaakkcljdmilhmdj

Upload `dist/pay2gpt-connect-<version>.zip` from `scripts/build.sh` (never `dist/dev`).

## Single purpose (v2.0.0)

Local-first ChatGPT account and productivity companion for Pay2GPT users: connect signed-in ChatGPT accounts to Pay2GPT orders in one click (with auto-resume), monitor local account status, rate-limit quotas, and IP/model degradation, clip web pages or YouTube transcripts into the user's own ChatGPT tab on demand, and organize or export local ChatGPT conversations.

## Permission justifications

| Permission | Justification |
|---|---|
| `host_permissions: https://chatgpt.com/*` | Read `/api/auth/session` when the user initiates Connect/Get Session, read local plan/usage metadata (`/backend-api/accounts/check`, `/backend-api/subscriptions`, `/backend-api/wham/usage`), observe PoW/model response metadata, and run local conversation export/folder tools. |
| `host_permissions: https://pay2gpt.com/*, https://ru.pay2gpt.com/*` | Display the one-click connect button on Pay2GPT order pages and resume connection automatically after login or Cloudflare check. |
| `scripting` | Execute same-origin fetches inside `chatgpt.com` and extract page/caption text on the active tab when the user invokes the clipper. |
| `clipboardWrite` | Copy the Session for `@Pay2GPTBot` or copy exported Markdown. |
| `storage` | Store local folder assignments, UI toggles, and non-sensitive display metadata (plan, expiry, quota percentages). Authentication tokens are never persisted. |
| `alarms` | Periodically refresh the toolbar badge while a `chatgpt.com` tab is open. |
| `activeTab` | Grant temporary access to the active tab only when the user clicks a clipper action or context menu item, avoiding broad host permissions. |
| `contextMenus` | Provide right-click actions to explain, translate, or summarize selected text or the active page in the user's own ChatGPT tab. |

## Privacy practices tab

- **Remote code**: No, all code is bundled in the package.
- **Data usage**: Collects Authentication information (ChatGPT Session) ephemerally only when the user clicks Connect or Get Session, strictly to pass it to the user's `pay2gpt.com` order page or clipboard. Never stored, never sold, never sent to third parties.
