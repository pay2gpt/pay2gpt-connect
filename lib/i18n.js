// Safe i18n and Pay2GPT URL helper shared by popup.js and background.js.

export function getUiLanguage() {
  try {
    return chrome.i18n.getUILanguage() || "en";
  } catch {
    return "en";
  }
}

export function isZhLocale(lang = getUiLanguage()) {
  return String(lang || "").toLowerCase().startsWith("zh");
}

export function msg(key, subs, fallback = "") {
  try {
    const out = chrome.i18n.getMessage(key, subs);
    if (out) return out;
  } catch {
    // ignore outside extension runtime
  }
  return fallback;
}

export function getSiteBase() {
  return msg("site", undefined, "https://pay2gpt.com") || "https://pay2gpt.com";
}

export function buildPay2GptUrl(action) {
  const base = getSiteBase().replace(/\/+$/, "");
  switch (action) {
    case "topup_codex":
      return `${base}/codex-credits`;
    case "open_orders":
      return `${base}/orders`;
    case "renew_plan":
    case "open_plus":
    case "upgrade_plus":
    default:
      return `${base}/`;
  }
}
