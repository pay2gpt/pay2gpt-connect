# Pay2GPT Connect — Privacy Policy

Last updated: 2026-12-15

Pay2GPT Connect is a local-first Chrome extension for connecting your ChatGPT account to Pay2GPT orders and enhancing daily ChatGPT usage.

## What the extension reads and why

- **One-click order connection**: When you click **Connect ChatGPT in one click** on `pay2gpt.com` (or **Get Session** in the popup's Telegram drawer), the extension reads your signed-in ChatGPT Session from `chatgpt.com/api/auth/session` and hands it directly to the requesting `pay2gpt.com` page or your clipboard.
- **Local account status, quota, and degradation radar**: Inside your browser's `chatgpt.com` session, the extension reads non-sensitive plan metadata (`/backend-api/accounts/check`, `/backend-api/subscriptions`, `/backend-api/wham/usage`) and observes response metadata (PoW difficulty and `model_slug`) locally to show expiry dates, 5h/7d rate limits, Codex credits balance, and silent model-routing alerts.
- **On-demand page / YouTube clipper (`activeTab` + `contextMenus`)**: Only when you explicitly click a clipper button in the popup or choose a Pay2GPT right-click menu item, the extension extracts visible text or YouTube captions from the active tab and pastes it into your own `chatgpt.com` tab.
- **Local chat management**: Folder tags, preferences, and queued prompts are stored exclusively in `chrome.storage.local` on your device. Conversation exports (Markdown, JSON, PNG) and bulk archive/delete actions run directly between your browser and `chatgpt.com`.

## What it does not do

- It **never** stores `accessToken`, `sessionToken`, or passwords on disk or in `chrome.storage`.
- It **never** sends your chat content, clipped web pages, quota data, or telemetry to Pay2GPT servers or any third party.
- It runs no analytics, no ads, and no remote code.
- It does not use or transfer data for advertising, creditworthiness, or any purpose unrelated to the extension's features.

Contact: support@pay2gpt.com
