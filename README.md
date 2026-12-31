# Pay2GPT Connect

> Pay2GPT is an independent service, not affiliated with OpenAI. ChatGPT is a trademark of OpenAI.

Local-first Chrome companion for [Pay2GPT](https://pay2gpt.com) orders and daily ChatGPT workflows.

一键连接 ChatGPT 账号到 Pay2GPT 订单，并在本地提供降智检测、实时额度与 Codex Credits 仪表盘、全网网页/YouTube 一键总结，以及 ChatGPT 文件夹、批量清理、导出与消息排队。

## Features (v2.0.0)

- **One-click Pay2GPT order connect + auto-resume**: Connects your signed-in `chatgpt.com` account to `pay2gpt.com` orders without copying JSON. If `chatgpt.com` asks for login or Cloudflare verification, the extension resumes and returns to your order page automatically once completed.
- **Degradation & IP Purity Radar**: Observes ChatGPT PoW difficulty and requested vs. executed `model_slug` (`MATCH` / `ROUTED`) locally, with a toolbar status badge.
- **5h / 7d Quota & Codex Credits Meter**: Reads `/backend-api/wham/usage` locally to show rolling rate-limit windows, reset countdowns, Codex Credits balance, and available reset credits.
- **Web & YouTube Clipper (zero-warning `activeTab`)**: Summarize the current article, extract YouTube transcripts, or right-click selected text to ask your own ChatGPT Plus/Pro account directly.
- **Local ChatGPT Vault & Prompt Queue**: Local folders, bulk archive/delete, local Markdown / JSON / PNG long-image export, and follow-up message queuing while ChatGPT is generating.
- **Telegram Bot Drawer**: One-click Session copy or `.txt` export for `@Pay2GPTBot` buyers.

## Privacy & Permissions

All permissions are Manifest V3 zero-warning permissions beyond the existing `chatgpt.com` and `pay2gpt.com` host permissions. No `accessToken` or `sessionToken` is ever stored on disk, and no chat content or analytics leave your browser. See [PRIVACY.md](PRIVACY.md).

| Permission | Why |
|---|---|
| `https://chatgpt.com/*` | Read Session on request, check local plan/quota, observe PoW/model metadata, and provide local chat management |
| `https://pay2gpt.com/*`, `https://ru.pay2gpt.com/*` | Offer one-click connect and auto-resume on order pages |
| `scripting` | Execute same-origin requests in `chatgpt.com` and extract active tab text on explicit clip actions |
| `clipboardWrite` | Copy Session for `@Pay2GPTBot` or exported Markdown |
| `storage` | Persist local folders, UI preferences, and non-sensitive display cache (never tokens) |
| `alarms` | Periodic local refresh of quota/expiry badge when a `chatgpt.com` tab is open |
| `activeTab` + `contextMenus` | On-demand summarize/translate/explain of the active webpage or YouTube video without `<all_urls>` |

## Develop, Test & Release

```sh
node --test test/*.test.js   # run pure domain, exporter, manifest, locale & release CLI tests
scripts/build.sh             # build dist/pay2gpt-connect-<version>.zip and dist/dev
```

Load `dist/dev` from `chrome://extensions` -> Developer mode -> Load unpacked. Never upload `dist/dev`.

### Chrome Web Store CLI (`scripts/cws.mjs`)

Uses Chrome Web Store API v2 with zero static keys via `gcloud` Service Account impersonation (`cws-publisher@bytecozy-ci-2026.iam.gserviceaccount.com`), or `CWS_SERVICE_ACCOUNT_JSON` / `CWS_SERVICE_ACCOUNT_FILE` in CI:

```sh
./scripts/cws.mjs status                 # check live published & review status
./scripts/cws.mjs release patch --dry-run # preview next patch release
./scripts/cws.mjs release patch          # test -> bump -> build -> git tag/push -> upload -> submit
./scripts/cws.mjs cancel                 # cancel a pending review submission
```

## License

MIT
