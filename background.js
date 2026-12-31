// Pay2GPT Connect v2 service worker (ES module).
// Coordinates one-click Session reading + auto-resume, sanitized ChatGPT account/usage dashboard refresh,
// degrade probe updates, local folder vault storage, toolbar badge state, web/YouTube clipper, and chat controls.
// Security invariant: accessToken and sessionToken are NEVER persisted to chrome.storage.

import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  parseAccountSnapshot,
  parseUsageSnapshot,
  evaluateDegrade,
  computeBadge,
  normalizeVault,
  isWorkspaceSession,
  findPersonalAccountId
} from "./lib/domain.js";
import { getUiLanguage, isZhLocale, msg } from "./lib/i18n.js";

const CHATGPT = "https://chatgpt.com/";
const CHATGPT_CLIP_URL = "https://chatgpt.com/?p2g_clip=1";
const LOAD_TIMEOUT_MS = 20000;
const REFRESH_ALARM = "p2g_refresh";
const REFRESH_PERIOD_MINUTES = 15;
const DASHBOARD_STALE_MS = 2 * 60 * 1000;
const AUTO_RESUME_TIMEOUT_MS = 3 * 60 * 1000;
const AUTO_RESUME_POLL_MS = 2500;
const CLIP_MAX_CHARS = 12000;
const CLIP_MAX_AGE_MS = 2 * 60 * 1000;

const CONTEXT_MENU_MODE = Object.freeze({
  "pay2gpt-explain": "explain",
  "pay2gpt-translate": "translate",
  "pay2gpt-summarize-page": "summarize-page",
  "pay2gpt-summarize-yt": "summarize-yt"
});

const YOUTUBE_URL_PATTERNS = [
  "https://www.youtube.com/*",
  "https://m.youtube.com/*",
  "https://youtu.be/*"
];

let autoResumeState = null;

// Content scripts reach only pages loaded after install, so an order page open while the extension is installed or
// updated gets content.js now; its one-click button then shows without a reload. After an update the copy already in
// the page has lost its runtime and stays silent (content.js). A browser update leaves that copy working: no second one.
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await registerContextMenus();
  await ensureRefreshAlarm();
  await updateToolbarBadge();

  if (reason !== "install" && reason !== "update") return;
  const matches = chrome.runtime.getManifest().content_scripts[0].matches;
  const tabs = await chrome.tabs.query({ url: matches });
  await Promise.all(
    tabs.map((tab) =>
      chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] }).catch(() => {})
    )
  );
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureRefreshAlarm();
  await updateToolbarBadge();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm?.name !== REFRESH_ALARM) return;
  // Passive heartbeat: refresh ONLY if a chatgpt.com tab is already open; never pop open background tabs.
  refreshDashboard({ allowBackgroundTab: false }).catch(() => {});
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const mode = CONTEXT_MENU_MODE[info.menuItemId];
  if (!mode) return;
  runClip({ mode, tabId: tab?.id, selectionText: info.selectionText || "" }).catch(() => {});
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Only our own popup, content scripts, and extension pages may ask.
  if (sender.id !== chrome.runtime.id) return false;
  const type = message?.type;
  if (!type) return false;

  const handler = getMessageHandler(type);
  if (!handler) return false;

  handler(message, sender)
    .then(sendResponse)
    .catch((error) => sendResponse({ ok: false, error: "failed", detail: String(error?.message || error) }));
  return true;
});

function getMessageHandler(type) {
  switch (type) {
    case "session:get":
      return (message, sender) =>
        getSession({
          autoResume: Boolean(message.autoResume),
          requestId: message.requestId || null,
          orderTabId: sender.tab?.id ?? null
        });
    case "dashboard:get":
      return (message) =>
        getDashboard({
          refresh: Boolean(message.refresh),
          allowBackgroundTab: Boolean(message.allowBackgroundTab)
        });
    case "probe:update":
      return (message) => updateProbe(message);
    case "settings:update":
      return (message) => updateSettings(message.patch || message.settings || {});
    case "vault:get":
      return () => getVault();
    case "vault:save":
      return (message) => saveVault(message.vault);
    case "clip:run":
      return (message) =>
        runClip({
          mode: message.mode,
          tabId: message.tabId,
          selectionText: message.selectionText
        });
    case "clip:consume":
      return () => consumeClip();
    case "chat:export":
      return (message) => forwardToChatgptUi({ type: "chat:export", format: message.format });
    case "chat:toggle-vault":
      return (message) => forwardToChatgptUi({ type: "chat:toggle-vault", open: message.open });
    default:
      return null;
  }
}

async function ensureRefreshAlarm() {
  try {
    const existing = await chrome.alarms.get(REFRESH_ALARM);
    if (!existing) {
      await chrome.alarms.create(REFRESH_ALARM, { periodInMinutes: REFRESH_PERIOD_MINUTES });
    }
  } catch {
    // ignore
  }
}

async function registerContextMenus() {
  const zh = isZhLocale();
  await new Promise((resolve) => chrome.contextMenus.removeAll(() => resolve()));

  const items = [
    {
      id: "pay2gpt-explain",
      title: msg("menu_explain", undefined, zh ? "用 ChatGPT 解释选中内容" : "Explain selection with ChatGPT"),
      contexts: ["selection"]
    },
    {
      id: "pay2gpt-translate",
      title: msg("menu_translate", undefined, zh ? "用 ChatGPT 翻译选中内容" : "Translate selection with ChatGPT"),
      contexts: ["selection"]
    },
    {
      id: "pay2gpt-summarize-page",
      title: msg("menu_summarize_page", undefined, zh ? "用 ChatGPT 总结此网页" : "Summarize this page with ChatGPT"),
      contexts: ["page", "frame"]
    },
    {
      id: "pay2gpt-summarize-yt",
      title: msg("menu_summarize_yt", undefined, zh ? "用 ChatGPT 总结此 YouTube 视频" : "Summarize this YouTube video with ChatGPT"),
      contexts: ["page", "video"],
      documentUrlPatterns: YOUTUBE_URL_PATTERNS
    }
  ];

  for (const item of items) {
    try {
      chrome.contextMenus.create(item, () => {
        void chrome.runtime.lastError;
      });
    } catch {
      // ignore
    }
  }
}

// --- One-click Session reading + auto-resume ---

// { ok: true, session: "<JSON>", email } or { ok: false, error: "signed_out" | "workspace" | "incomplete" | "challenge" | "failed", autoResuming?: true, personalAccountId?: string | null }.
async function getSession({ autoResume = false, requestId = null, orderTabId = null } = {}) {
  const { tab, created } = await chatgptTab();
  try {
    const answer = await readSession(tab.id);
    if (answer.error === "challenge" || answer.error === "signed_out" || answer.error === "workspace") {
      // The buyer has to do something on chatgpt.com: pass the check, sign in, or switch back to Personal space.
      await showChatgpt(tab);
      if (answer.error === "workspace") {
        chrome.tabs
          .sendMessage(tab.id, {
            type: "workspace:prompt",
            personalAccountId: answer.personalAccountId || null,
            autoResume: Boolean(autoResume && orderTabId)
          })
          .catch(() => {});
      }
      if (autoResume && orderTabId) {
        armAutoResume({ orderTabId, chatgptTabId: tab.id, requestId, workspacePrompted: answer.error === "workspace" });
        return { ...answer, autoResuming: true };
      }
      return answer;
    }

    if (answer.ok) {
      chrome.tabs.sendMessage(tab.id, { type: "workspace:dismiss" }).catch(() => {});
      const refreshPromise = refreshDashboard({ allowBackgroundTab: false, preferredTabId: tab.id }).catch(() => {});
      if (created) {
        refreshPromise.finally(() => chrome.tabs.remove(tab.id).catch(() => {}));
      }
      return answer;
    }

    if (created) await chrome.tabs.remove(tab.id).catch(() => {});
    return answer;
  } catch (error) {
    if (created) await chrome.tabs.remove(tab.id).catch(() => {});
    return { ok: false, error: "failed", detail: String(error?.message || error) };
  }
}

function armAutoResume({ orderTabId, chatgptTabId, requestId, workspacePrompted = false }) {
  clearAutoResume();

  const state = {
    orderTabId,
    chatgptTabId,
    requestId,
    workspacePrompted,
    startedAt: Date.now(),
    checking: false,
    intervalId: null,
    timeoutId: null,
    onUpdated: null,
    onRemoved: null
  };

  state.onUpdated = (tabId, changeInfo) => {
    if (tabId !== chatgptTabId) return;
    if (changeInfo.status === "complete" || changeInfo.url) {
      checkAutoResume();
    }
  };

  state.onRemoved = (tabId) => {
    if (tabId === chatgptTabId || tabId === orderTabId) {
      clearAutoResume();
    }
  };

  chrome.tabs.onUpdated.addListener(state.onUpdated);
  chrome.tabs.onRemoved.addListener(state.onRemoved);
  state.intervalId = setInterval(checkAutoResume, AUTO_RESUME_POLL_MS);
  state.timeoutId = setTimeout(clearAutoResume, AUTO_RESUME_TIMEOUT_MS);

  autoResumeState = state;
}

function clearAutoResume() {
  const state = autoResumeState;
  if (!state) return;
  autoResumeState = null;
  if (state.onUpdated) chrome.tabs.onUpdated.removeListener(state.onUpdated);
  if (state.onRemoved) chrome.tabs.onRemoved.removeListener(state.onRemoved);
  if (state.intervalId !== null) clearInterval(state.intervalId);
  if (state.timeoutId !== null) clearTimeout(state.timeoutId);
}

async function checkAutoResume() {
  const state = autoResumeState;
  if (!state || state.checking) return;

  if (Date.now() - state.startedAt > AUTO_RESUME_TIMEOUT_MS) {
    clearAutoResume();
    return;
  }

  state.checking = true;
  try {
    const answer = await readSession(state.chatgptTabId);
    if (autoResumeState !== state) return;
    if (answer?.error === "workspace") {
      if (!state.workspacePrompted) {
        state.workspacePrompted = true;
        chrome.tabs
          .sendMessage(state.chatgptTabId, {
            type: "workspace:prompt",
            personalAccountId: answer.personalAccountId || null,
            autoResume: true
          })
          .catch(() => {});
      }
      return;
    }
    if (!answer?.ok || !answer.session) return;

    const { orderTabId, chatgptTabId, requestId } = state;
    clearAutoResume();

    chrome.tabs.sendMessage(chatgptTabId, { type: "workspace:dismiss" }).catch(() => {});
    await chrome.tabs
      .sendMessage(orderTabId, {
        type: "session:resumed",
        id: requestId,
        ok: true,
        session: answer.session,
        email: answer.email
      })
      .catch(() => {});

    await focusTabById(orderTabId);
    refreshDashboard({ allowBackgroundTab: false, preferredTabId: chatgptTabId }).catch(() => {});
  } catch {
    // Tab may be mid-navigation; next onUpdated or poll will retry.
  } finally {
    if (autoResumeState === state) state.checking = false;
  }
}

async function findChatgptTab() {
  const tabs = await chrome.tabs.query({ url: "https://chatgpt.com/*" });
  if (!tabs.length) return null;
  const activeCurrent = tabs.find((tab) => tab.active && tab.status === "complete");
  if (activeCurrent) return activeCurrent;
  const activeAny = tabs.find((tab) => tab.active);
  if (activeAny) return activeAny;
  return tabs.find((tab) => tab.status === "complete") || tabs[0];
}

// An open chatgpt.com tab when there is one; otherwise one opened in the background for this read.
async function chatgptTab() {
  const ready = await findChatgptTab();
  if (ready) return { tab: ready, created: false };

  const tab = await chrome.tabs.create({ url: CHATGPT, active: false });
  await loaded(tab.id);
  return { tab, created: true };
}

function loaded(tabId) {
  return new Promise((resolve) => {
    const done = () => {
      chrome.tabs.onUpdated.removeListener(listener);
      clearTimeout(timer);
      resolve();
    };
    const listener = (id, info) => {
      if (id === tabId && info.status === "complete") done();
    };
    const timer = setTimeout(done, LOAD_TIMEOUT_MS);
    chrome.tabs.onUpdated.addListener(listener);
  });
}

async function readSession(tabId) {
  const [result] = await chrome.scripting.executeScript({
    target: { tabId },
    func: async () => {
      try {
        const response = await fetch("/api/auth/session", {
          credentials: "include",
          cache: "no-store",
          headers: { accept: "application/json" }
        });
        const text = await response.text();
        let accountsMap = null;
        const trimmed = text.trim();
        if (trimmed.startsWith("{")) {
          try {
            const parsed = JSON.parse(trimmed);
            const structure = typeof parsed?.account?.structure === "string"
              ? parsed.account.structure.trim().toLowerCase()
              : "";
            const plan = String(parsed?.account?.planType || "").trim().toLowerCase();
            const isWorkspace = (structure && structure !== "personal") || plan === "team" || plan === "business" || plan === "enterprise" || plan === "edu";
            if (isWorkspace && typeof parsed?.accessToken === "string" && parsed.accessToken) {
              const checkRes = await fetch("/backend-api/accounts/check/v4-2023-04-27?timezone_offset_min=0", {
                credentials: "include",
                cache: "no-store",
                headers: { accept: "application/json", authorization: `Bearer ${parsed.accessToken}` }
              }).catch(() => null);
              if (checkRes?.ok) {
                const checkJson = await checkRes.json().catch(() => null);
                if (checkJson?.accounts && typeof checkJson.accounts === "object") {
                  accountsMap = checkJson.accounts;
                }
              }
            }
          } catch {
            // Parsed again below for strict validation.
          }
        }
        return { status: response.status, text, accountsMap };
      } catch (error) {
        return { error: String(error?.message || error) };
      }
    }
  });
  const read = result?.result;
  if (!read || read.error) return { ok: false, error: "failed", detail: read?.error };

  const text = read.text.trim();
  // A Cloudflare check answers with a page, not JSON.
  if (!text.startsWith("{")) return { ok: false, error: "challenge" };

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "failed" };
  }
  const email = data?.user?.email;
  if (!data.accessToken || !email) return { ok: false, error: "signed_out" };
  if (!data.sessionToken) return { ok: false, error: "incomplete" };
  if (isWorkspaceSession(data)) {
    return {
      ok: false,
      error: "workspace",
      email,
      personalAccountId: findPersonalAccountId(read.accountsMap)
    };
  }

  delete data.WARNING_BANNER;
  return { ok: true, session: JSON.stringify(data), email };
}

// Brings the chatgpt.com tab forward as it is, so a conversation the buyer has open stays put.
async function showChatgpt(tab) {
  await chrome.tabs.update(tab.id, { active: true });
  if (tab.windowId !== undefined) {
    await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
  }
}

async function focusTabById(tabId) {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab) return;
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId !== undefined) {
      await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
    }
  } catch {
    // ignore if tab was closed
  }
}

// --- Dashboard / account & usage snapshot (token-free storage) ---

async function readStorageBundle() {
  const stored = await chrome.storage.local.get([
    STORAGE_KEYS.ACCOUNT,
    STORAGE_KEYS.USAGE,
    STORAGE_KEYS.DEGRADE,
    STORAGE_KEYS.SETTINGS,
    STORAGE_KEYS.VAULT
  ]);
  const rawDegrade = stored[STORAGE_KEYS.DEGRADE];
  const degrade = rawDegrade && typeof rawDegrade === "object"
    ? evaluateDegrade({
        powDifficulty: rawDegrade.powDifficulty ?? null,
        reqModel: rawDegrade.reqModel ?? null,
        runModel: rawDegrade.runModel ?? null,
        persona: rawDegrade.persona ?? null,
        updatedAt: rawDegrade.updatedAt ?? Date.now()
      })
    : null;
  return {
    account: stored[STORAGE_KEYS.ACCOUNT] || null,
    usage: stored[STORAGE_KEYS.USAGE] || null,
    degrade,
    settings: { ...DEFAULT_SETTINGS, ...(stored[STORAGE_KEYS.SETTINGS] || {}) },
    vault: normalizeVault(stored[STORAGE_KEYS.VAULT])
  };
}

async function getDashboard({ refresh = false, allowBackgroundTab = false } = {}) {
  const bundle = await readStorageBundle();
  const isStale = !bundle.account?.checkedAt || Date.now() - bundle.account.checkedAt > DASHBOARD_STALE_MS;

  let shouldRefresh = refresh;
  if (!shouldRefresh && isStale) {
    const openTab = await findChatgptTab();
    if (openTab) shouldRefresh = true;
  }

  if (shouldRefresh) {
    const updated = await refreshDashboard({ allowBackgroundTab: refresh ? allowBackgroundTab : false });
    if (updated) {
      if (updated.account !== undefined) bundle.account = updated.account;
      if (updated.usage !== undefined) bundle.usage = updated.usage;
    }
  }

  return { ok: true, ...bundle };
}

async function refreshDashboard({ allowBackgroundTab = false, preferredTabId = null } = {}) {
  let tab = null;
  let created = false;

  if (preferredTabId) {
    tab = await chrome.tabs.get(preferredTabId).catch(() => null);
  }
  if (!tab) {
    tab = await findChatgptTab();
  }
  if (!tab) {
    if (!allowBackgroundTab) return null;
    tab = await chrome.tabs.create({ url: CHATGPT, active: false });
    created = true;
    await loaded(tab.id);
  }

  try {
    const [exec] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: fetchDashboardInTab
    });
    const raw = exec?.result;
    if (!raw || raw.error) return null;

    const nowMs = Date.now();

    if (raw.state === "challenge") {
      const prev = (await chrome.storage.local.get(STORAGE_KEYS.ACCOUNT))[STORAGE_KEYS.ACCOUNT] || {};
      const account = {
        state: "challenge",
        email: typeof prev.email === "string" ? prev.email : null,
        avatarInitials: typeof prev.avatarInitials === "string" ? prev.avatarInitials : "?",
        plan: typeof prev.plan === "string" ? prev.plan : "unknown",
        active: Boolean(prev.active),
        expiresAt: prev.expiresAt || null,
        daysLeft: prev.daysLeft ?? null,
        willRenew: typeof prev.willRenew === "boolean" ? prev.willRenew : null,
        source: prev.source || null,
        workspace: Boolean(prev.workspace),
        delinquent: Boolean(prev.delinquent),
        checkedAt: nowMs
      };
      await chrome.storage.local.set({ [STORAGE_KEYS.ACCOUNT]: account });
      await updateToolbarBadge();
      broadcastToChatgptTabs({ type: "dashboard:updated", account });
      return { account };
    }

    const account = parseAccountSnapshot({
      sessionData: raw.sessionData,
      accountsMap: raw.accountsMap,
      subscriptionData: raw.subscriptionData,
      nowMs
    });
    const usage = parseUsageSnapshot(raw.usageRaw, nowMs);

    await chrome.storage.local.set({
      [STORAGE_KEYS.ACCOUNT]: account,
      [STORAGE_KEYS.USAGE]: usage
    });
    await updateToolbarBadge();
    broadcastToChatgptTabs({ type: "dashboard:updated", account, usage });
    return { account, usage };
  } catch {
    return null;
  } finally {
    if (created) {
      await chrome.tabs.remove(tab.id).catch(() => {});
    }
  }
}

// Executed inside a chatgpt.com tab. Keeps accessToken strictly in local scope and NEVER returns it.
async function fetchDashboardInTab() {
  async function fetchJson(url, headers) {
    try {
      const res = await fetch(url, { credentials: "include", cache: "no-store", headers });
      if (!res.ok) return null;
      const text = (await res.text()).trim();
      if (!text.startsWith("{") && !text.startsWith("[")) return null;
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  try {
    const sessionRes = await fetch("/api/auth/session", {
      credentials: "include",
      cache: "no-store",
      headers: { accept: "application/json" }
    });
    const sessionText = (await sessionRes.text()).trim();
    if (!sessionText.startsWith("{")) {
      return { state: "challenge" };
    }

    let session;
    try {
      session = JSON.parse(sessionText);
    } catch {
      return { error: "invalid_session_json" };
    }

    const accessToken = typeof session?.accessToken === "string" ? session.accessToken : null;
    const safeSessionData = {
      user: session?.user ? { email: session.user.email || null } : null,
      account: session?.account
        ? {
            id: session.account.id || null,
            planType: session.account.planType || null,
            isDelinquent: session.account.isDelinquent === true
          }
        : null
    };

    if (!accessToken || !safeSessionData.user?.email) {
      return { state: "signed_out", sessionData: safeSessionData, accountsMap: null, subscriptionData: null, usageRaw: null };
    }

    const authHeaders = {
      accept: "application/json",
      authorization: `Bearer ${accessToken}`
    };

    const [accountsPayload, usageRaw] = await Promise.all([
      fetchJson("/backend-api/accounts/check/v4-2023-04-27?timezone_offset_min=0", authHeaders),
      fetchJson("/backend-api/wham/usage", authHeaders)
    ]);

    const accountsMap = accountsPayload?.accounts && typeof accountsPayload.accounts === "object"
      ? accountsPayload.accounts
      : null;

    let entry = null;
    const requestedId = safeSessionData.account?.id || null;
    if (accountsMap) {
      entry = requestedId ? accountsMap[requestedId] : accountsMap.default;
      if (!entry && !requestedId) {
        const personal = Object.entries(accountsMap)
          .filter(([key, val]) => key !== "default" && val && typeof val === "object" && val.account?.structure === "personal")
          .map(([, val]) => val);
        if (personal.length === 1) entry = personal[0];
      }
    }

    const accountId = requestedId || entry?.account?.account_id || entry?.account?.id || null;
    const rawPlan = String(entry?.account?.plan_type || safeSessionData.account?.planType || "free").toLowerCase();
    const isActive = Boolean(entry?.entitlement?.has_active_subscription ?? (rawPlan !== "free" && rawPlan !== "unknown"));

    let subscriptionData = null;
    if (isActive && accountId) {
      subscriptionData = await fetchJson(
        `/backend-api/subscriptions?account_id=${encodeURIComponent(accountId)}`,
        authHeaders
      );
    }

    return {
      state: "ready",
      sessionData: safeSessionData,
      accountsMap,
      subscriptionData,
      usageRaw
    };
  } catch (error) {
    return { error: String(error?.message || error) };
  }
}

// --- Probe / Degrade, Settings, Vault, and Toolbar Badge ---

async function updateProbe(message) {
  const payload = message?.data && typeof message.data === "object" ? message.data : message || {};
  const existing = (await chrome.storage.local.get(STORAGE_KEYS.DEGRADE))[STORAGE_KEYS.DEGRADE] || {};

  const powDifficulty = payload.powDifficulty !== undefined && payload.powDifficulty !== null
    ? payload.powDifficulty
    : existing.powDifficulty ?? null;
  const reqModel = payload.reqModel !== undefined && payload.reqModel !== null
    ? payload.reqModel
    : existing.reqModel ?? null;
  const runModel = payload.runModel !== undefined && payload.runModel !== null
    ? payload.runModel
    : existing.runModel ?? null;
  const persona = payload.persona !== undefined && payload.persona !== null
    ? payload.persona
    : existing.persona ?? null;

  const degrade = evaluateDegrade({
    powDifficulty,
    reqModel,
    runModel,
    persona,
    updatedAt: Date.now()
  });

  await chrome.storage.local.set({ [STORAGE_KEYS.DEGRADE]: degrade });
  await updateToolbarBadge();
  return { ok: true, degrade };
}

async function updateSettings(patch) {
  const stored = (await chrome.storage.local.get(STORAGE_KEYS.SETTINGS))[STORAGE_KEYS.SETTINGS] || {};
  const next = { ...DEFAULT_SETTINGS, ...stored };
  if (patch && typeof patch === "object") {
    if (typeof patch.hudVisible === "boolean") next.hudVisible = patch.hudVisible;
    if (typeof patch.vaultVisible === "boolean") next.vaultVisible = patch.vaultVisible;
    if (typeof patch.queueEnabled === "boolean") next.queueEnabled = patch.queueEnabled;
    if (patch.badgeMode === "smart" || patch.badgeMode === "quota" || patch.badgeMode === "off") {
      next.badgeMode = patch.badgeMode;
    }
  }
  await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: next });
  await updateToolbarBadge();
  broadcastToChatgptTabs({ type: "settings:updated", settings: next });
  return { ok: true, settings: next };
}

function broadcastToChatgptTabs(payload) {
  chrome.tabs
    .query({ url: "https://chatgpt.com/*" })
    .then((tabs) => {
      for (const tab of tabs) {
        if (tab.id) chrome.tabs.sendMessage(tab.id, payload).catch(() => {});
      }
    })
    .catch(() => {});
}

async function getVault() {
  const stored = (await chrome.storage.local.get(STORAGE_KEYS.VAULT))[STORAGE_KEYS.VAULT];
  return { ok: true, vault: normalizeVault(stored) };
}

async function saveVault(vault) {
  const normalized = normalizeVault(vault);
  await chrome.storage.local.set({ [STORAGE_KEYS.VAULT]: normalized });
  return { ok: true, vault: normalized };
}

async function updateToolbarBadge() {
  try {
    const { account, usage, degrade, settings } = await readStorageBundle();
    const badge = computeBadge({ account, usage, degrade, settings, locale: getUiLanguage() });
    await chrome.action.setBadgeText({ text: badge.text || "" });
    await chrome.action.setBadgeBackgroundColor({ color: badge.color || "#16a34a" });
    if (typeof chrome.action.setBadgeTextColor === "function") {
      await chrome.action.setBadgeTextColor({ color: "#ffffff" });
    }
  } catch {
    // ignore
  }
}

// --- Web & YouTube Clipper ---

function isUnsupportedClipUrl(url) {
  if (typeof url !== "string" || !url) return true;
  const lower = url.toLowerCase();
  if (
    lower.startsWith("chrome://") ||
    lower.startsWith("edge://") ||
    lower.startsWith("about:") ||
    lower.startsWith("chrome-extension://") ||
    lower.startsWith("moz-extension://") ||
    lower.startsWith("devtools://") ||
    lower.startsWith("view-source:")
  ) {
    return true;
  }
  try {
    const parsed = new URL(url);
    if (
      parsed.hostname === "chromewebstore.google.com" ||
      (parsed.hostname === "chrome.google.com" && parsed.pathname.startsWith("/webstore")) ||
      (parsed.hostname === "microsoftedge.microsoft.com" && parsed.pathname.startsWith("/addons"))
    ) {
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

function normalizeClipMode(rawMode) {
  const key = String(rawMode || "summarize-page").toLowerCase();
  if (key === "explain" || key === "pay2gpt-explain") return "explain";
  if (key === "translate" || key === "pay2gpt-translate") return "translate";
  if (key === "summarize-yt" || key === "summarize_yt" || key === "youtube" || key === "yt" || key === "pay2gpt-summarize-yt") {
    return "summarize-yt";
  }
  return "summarize-page";
}

function isYouTubeUrl(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com");
  } catch {
    return false;
  }
}

async function runClip({ mode, tabId, selectionText = "" } = {}) {
  const normalizedMode = normalizeClipMode(mode);
  let tab = null;
  if (tabId) {
    tab = await chrome.tabs.get(tabId).catch(() => null);
  } else {
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    tab = active || null;
  }

  if (!tab || !tab.id || isUnsupportedClipUrl(tab.url)) {
    return { ok: false, error: "unsupported_page" };
  }

  const zh = isZhLocale();
  const isYt = normalizedMode === "summarize-yt" || (normalizedMode === "summarize-page" && isYouTubeUrl(tab.url));
  const cleanedSelection = typeof selectionText === "string" ? selectionText.trim().slice(0, CLIP_MAX_CHARS) : "";

  let extracted = null;
  if ((normalizedMode === "explain" || normalizedMode === "translate") && cleanedSelection) {
    extracted = {
      title: tab.title || "",
      url: tab.url || "",
      text: cleanedSelection,
      hasCaptions: false
    };
  } else if (isYt) {
    const [exec] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "MAIN",
      func: extractYouTubeInMain,
      args: [zh, CLIP_MAX_CHARS]
    });
    extracted = exec?.result || null;
  } else {
    const preferSelection = normalizedMode === "explain" || normalizedMode === "translate";
    const [exec] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPageContentInTab,
      args: [preferSelection, CLIP_MAX_CHARS]
    });
    extracted = exec?.result || null;
  }

  if (!extracted || !extracted.text) {
    return { ok: false, error: "empty_content" };
  }

  const prompt = buildClipPrompt({
    mode: isYt && normalizedMode === "summarize-page" ? "summarize-yt" : normalizedMode,
    title: extracted.title || tab.title || "",
    url: extracted.url || tab.url || "",
    text: extracted.text,
    hasCaptions: Boolean(extracted.hasCaptions),
    zh
  });

  await chrome.storage.session.set({
    [STORAGE_KEYS.PENDING_CLIP]: {
      prompt,
      title: extracted.title || tab.title || "",
      mode: normalizedMode,
      createdAt: Date.now()
    }
  });

  await openOrFocusClipTab();
  return { ok: true, mode: normalizedMode, title: extracted.title || tab.title || "" };
}

async function consumeClip() {
  const stored = await chrome.storage.session.get(STORAGE_KEYS.PENDING_CLIP);
  const clip = stored?.[STORAGE_KEYS.PENDING_CLIP] || null;
  await chrome.storage.session.remove(STORAGE_KEYS.PENDING_CLIP).catch(() => {});

  if (!clip || typeof clip.prompt !== "string" || !clip.createdAt || Date.now() - clip.createdAt > CLIP_MAX_AGE_MS) {
    return { ok: true, prompt: null };
  }
  return {
    ok: true,
    prompt: clip.prompt,
    title: clip.title || "",
    mode: clip.mode || "summarize-page"
  };
}

async function openOrFocusClipTab() {
  const tabs = await chrome.tabs.query({ url: "https://chatgpt.com/*" });
  // Reuse an idle root ChatGPT tab so ongoing /c/... chats stay untouched.
  const idleRoot = tabs.find((tab) => {
    try {
      const parsed = new URL(tab.url || "");
      return parsed.pathname === "/" || parsed.pathname === "";
    } catch {
      return false;
    }
  });

  if (idleRoot) {
    await chrome.tabs.update(idleRoot.id, { url: CHATGPT_CLIP_URL, active: true });
    if (idleRoot.windowId !== undefined) {
      await chrome.windows.update(idleRoot.windowId, { focused: true }).catch(() => {});
    }
    return idleRoot;
  }

  const created = await chrome.tabs.create({ url: CHATGPT_CLIP_URL, active: true });
  if (created.windowId !== undefined) {
    await chrome.windows.update(created.windowId, { focused: true }).catch(() => {});
  }
  return created;
}

function buildClipPrompt({ mode, title, url, text, hasCaptions, zh }) {
  if (mode === "explain") {
    return zh
      ? `请清晰、通俗地解释以下内容，拆解关键概念、背景逻辑，并给出 1-2 个具体例子：\n\n来源：${title || url}\n\n${text}`
      : `Explain the following clearly and concisely. Break down key concepts, context, and include 1-2 concrete examples:\n\nSource: ${title || url}\n\n${text}`;
  }

  if (mode === "translate") {
    const mostlyZh = (text.match(/[\u4e00-\u9fff]/g) || []).length > text.length * 0.25;
    if (zh) {
      return mostlyZh
        ? `请将以下内容翻译为地道、自然的英文，保留原意和语气，必要时附简短术语说明：\n\n${text}`
        : `请将以下内容翻译为地道、流畅的简体中文，保留原意和专业术语准确性：\n\n${text}`;
    }
    return `Translate the following into natural, idiomatic English while preserving tone and technical accuracy:\n\n${text}`;
  }

  if (mode === "summarize-yt") {
    const labelZh = hasCaptions ? "字幕内容" : "视频简介";
    const labelEn = hasCaptions ? "Transcript" : "Video description";
    return zh
      ? `请总结这个 YouTube 视频的核心观点，按要点提炼关键结论、重要细节与可执行建议：\n\n标题：${title}\n链接：${url}\n\n${labelZh}：\n${text}`
      : `Summarize this YouTube video into key takeaways, main sections, and actionable points:\n\nTitle: ${title}\nURL: ${url}\n\n${labelEn}:\n${text}`;
  }

  return zh
    ? `请总结这篇网页的核心内容，给出 3-5 条关键要点、核心结论以及值得关注的细节：\n\n标题：${title}\n链接：${url}\n\n正文：\n${text}`
    : `Summarize this web page into 3-5 key takeaways, core conclusions, and notable details:\n\nTitle: ${title}\nURL: ${url}\n\nContent:\n${text}`;
}

// Executed inside the target web page to extract clean readable text.
function extractPageContentInTab(preferSelection, maxChars) {
  const cleanText = (raw) =>
    String(raw || "")
      .replace(/\r/g, "")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim()
      .slice(0, maxChars);

  const selection = preferSelection ? cleanText(window.getSelection?.()?.toString() || "") : "";
  if (selection) {
    return { title: document.title || "", url: location.href, text: selection, hasCaptions: false };
  }

  const pickRoot = () => {
    const candidate = document.querySelector("article, main, [role='main']");
    if (candidate) {
      const len = (candidate.innerText || candidate.textContent || "").trim().length;
      if (len >= 200) return candidate;
    }
    return document.body || document.documentElement;
  };

  const root = pickRoot();
  if (!root) {
    return { title: document.title || "", url: location.href, text: "", hasCaptions: false };
  }

  const clone = root.cloneNode(true);
  clone
    .querySelectorAll("script, style, noscript, svg, nav, footer, header, aside, iframe, [aria-hidden='true']")
    .forEach((node) => node.remove());

  const text = cleanText(clone.innerText || clone.textContent || "");
  return { title: document.title || "", url: location.href, text, hasCaptions: false };
}

// Executed in MAIN world on YouTube to extract captions or fall back to title + description.
async function extractYouTubeInMain(preferZh, maxChars) {
  const cleanText = (raw) =>
    String(raw || "")
      .replace(/\r/g, "")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, maxChars);

  const decodeEntities = (str) =>
    String(str || "")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&nbsp;/g, " ");

  const getCurrentVideoId = () => {
    try {
      const u = new URL(location.href);
      if (u.searchParams.get("v")) return u.searchParams.get("v");
      const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/);
      if (m) return m[1];
      if (u.hostname === "youtu.be") return u.pathname.slice(1).split("/")[0] || null;
    } catch {
      // ignore
    }
    return null;
  };

  const currentVideoId = getCurrentVideoId();
  let player = window.ytInitialPlayerResponse || null;

  // Handle YouTube SPA navigation where ytInitialPlayerResponse may still hold the first loaded video.
  if (currentVideoId && player?.videoDetails?.videoId && player.videoDetails.videoId !== currentVideoId) {
    const flexy = document.querySelector("ytd-watch-flexy");
    if (flexy?.playerData?.videoDetails?.videoId === currentVideoId) {
      player = flexy.playerData;
    } else {
      try {
        const html = await fetch(location.href, { credentials: "include" }).then((r) => r.text());
        const match = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\});/s);
        if (match) player = JSON.parse(match[1]);
      } catch {
        // fall back to DOM metadata
      }
    }
  }

  const videoDetails = player?.videoDetails || {};
  const title = videoDetails.title || document.title.replace(/\s*-\s*YouTube$/i, "").trim();
  const description =
    videoDetails.shortDescription ||
    document.querySelector("#description-inline-expander, ytd-text-inline-expander")?.innerText ||
    document.querySelector('meta[name="description"]')?.content ||
    "";

  const tracks = player?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
  let captionText = "";

  if (Array.isArray(tracks) && tracks.length > 0) {
    const scoreTrack = (track) => {
      const lang = String(track?.languageCode || "").toLowerCase();
      const manual = track?.kind !== "asr" ? 10 : 0;
      if (preferZh && lang.startsWith("zh")) return 100 + manual;
      if (!preferZh && lang.startsWith("en")) return 100 + manual;
      if (lang.startsWith("en")) return 60 + manual;
      if (lang.startsWith("zh")) return 50 + manual;
      return manual;
    };
    const chosen = [...tracks].sort((a, b) => scoreTrack(b) - scoreTrack(a))[0];

    if (chosen?.baseUrl) {
      try {
        const jsonUrl = chosen.baseUrl.includes("fmt=")
          ? chosen.baseUrl.replace(/fmt=[^&]+/, "fmt=json3")
          : `${chosen.baseUrl}&fmt=json3`;
        const res = await fetch(jsonUrl, { credentials: "include" });
        if (res.ok) {
          const rawBody = await res.text();
          if (rawBody.trim().startsWith("{")) {
            const parsed = JSON.parse(rawBody);
            const parts = [];
            for (const ev of parsed?.events || []) {
              if (!Array.isArray(ev?.segs)) continue;
              const line = ev.segs.map((s) => s?.utf8 || "").join("").trim();
              if (line) parts.push(line);
            }
            captionText = cleanText(parts.join(" "));
          }
        }
      } catch {
        // try XML fallback below
      }

      if (!captionText) {
        try {
          const xmlRes = await fetch(chosen.baseUrl, { credentials: "include" });
          if (xmlRes.ok) {
            const xml = await xmlRes.text();
            const matches = [...xml.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)];
            if (matches.length) {
              captionText = cleanText(matches.map((m) => decodeEntities(m[1]).replace(/\s+/g, " ").trim()).join(" "));
            }
          }
        } catch {
          // fall back to title + description
        }
      }
    }
  }

  if (captionText) {
    return { title, url: location.href, text: captionText, hasCaptions: true };
  }

  const fallback = cleanText([title, description].filter(Boolean).join("\n\n"));
  return { title, url: location.href, text: fallback, hasCaptions: false };
}

// --- ChatGPT tab UI forwarding (export / vault toggle) ---

async function forwardToChatgptUi(payload) {
  const tab = await findChatgptTab();
  if (!tab) return { ok: false, error: "no_chatgpt_tab" };

  if (!tab.active) {
    await showChatgpt(tab);
  }

  try {
    const response = await chrome.tabs.sendMessage(tab.id, payload);
    return response || { ok: true };
  } catch (error) {
    return { ok: false, error: "tab_unreachable", detail: String(error?.message || error) };
  }
}
