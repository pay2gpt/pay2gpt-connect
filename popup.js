// Pay2GPT Connect v2 Popup Controller (ES Module).
// Fixed pay2gpt.com light theme: 3 tabs (Status & Quota, Web Clipper, Chat Tools) + collapsible Telegram Session drawer.

import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  choosePrimaryAction,
  evaluateDegrade,
  formatCountdown,
  normalizeVault
} from "./lib/domain.js";
import { buildPay2GptUrl, getSiteBase, getUiLanguage, isZhLocale, msg } from "./lib/i18n.js";

const $ = (id) => document.getElementById(id);
const t = (key, subs, fallback = "") => msg(key, subs, fallback);

const BOT_URL = "https://t.me/Pay2GPTBot";
const CHATGPT_URL = "https://chatgpt.com/";
const SITE = getSiteBase().replace(/\/+$/, "");
const IS_ZH = isZhLocale();

const ICONS = {
  loading: '<span class="spin" aria-hidden="true"></span>',
  success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.01"/></svg>'
};

const state = {
  account: null,
  usage: null,
  degrade: null,
  vault: normalizeVault(null),
  settings: { ...DEFAULT_SETTINGS },
  primaryCtaUrl: CHATGPT_URL,
  session: null
};

// --- Bootstrap i18n & static links ---

function initI18n() {
  document.documentElement.lang = getUiLanguage();
  try {
    document.documentElement.dir = chrome.i18n.getMessage("@@bidi_dir") || "ltr";
  } catch {
    document.documentElement.dir = "ltr";
  }

  document.querySelectorAll("[data-i18n]").forEach((node) => {
    const translated = t(node.dataset.i18n);
    if (translated) node.textContent = translated;
  });

  document.querySelectorAll("[data-i18n-title]").forEach((node) => {
    const translated = t(node.dataset.i18nTitle);
    if (translated) {
      node.title = translated;
      node.setAttribute("aria-label", translated);
    }
  });

  const host = (() => {
    try {
      return new URL(SITE).host;
    } catch {
      return "pay2gpt.com";
    }
  })();

  document.querySelectorAll("[data-site]").forEach((link) => {
    link.href = `${SITE}/`;
  });
  document.querySelectorAll("[data-host]").forEach((node) => {
    node.textContent = host;
  });
  document.querySelectorAll("[data-orders]").forEach((link) => {
    link.href = `${SITE}/orders`;
  });
}

// --- Status banner helper ---

function setStatus(prefix, kind, text) {
  const box = $(prefix);
  const icon = $(`${prefix}Icon`);
  const label = $(`${prefix}Text`);
  if (!box || !icon || !label) return;
  box.className = kind ? `status show ${kind}` : "status";
  icon.innerHTML = kind ? ICONS[kind] : "";
  label.textContent = text || "";
}

// --- Tab navigation ---

function initTabs() {
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const panels = Array.from(document.querySelectorAll('[role="tabpanel"]'));

  function activate(tabName) {
    tabs.forEach((tab) => {
      const selected = tab.dataset.tab === tabName;
      tab.classList.toggle("active", selected);
      tab.setAttribute("aria-selected", String(selected));
    });
    panels.forEach((panel) => {
      panel.hidden = panel.id !== `panel-${tabName}`;
    });
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activate(tab.dataset.tab));
    tab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const nextIndex = event.key === "ArrowRight"
        ? (index + 1) % tabs.length
        : (index - 1 + tabs.length) % tabs.length;
      tabs[nextIndex].focus();
      activate(tabs[nextIndex].dataset.tab);
    });
  });
}

// --- Rendering: Tab 1 (Account, Radar, Quota, Primary CTA) ---

function planLabel(plan) {
  return t(`plan_${plan || "unknown"}`, undefined, String(plan || "Unknown").toUpperCase());
}

function sourceLabel(source) {
  if (source === "web") return t("source_web", undefined, "Web");
  if (source === "ios") return t("source_ios", undefined, "App Store (iOS)");
  if (source === "android") return t("source_android", undefined, "Google Play");
  if (source === "none") return t("source_none", undefined, "No active plan");
  return "";
}

function renderAccount() {
  const account = state.account;
  const avatar = $("avatar");
  const emailEl = $("accountEmail");
  const subEl = $("accountSub");
  const pill = $("planPill");
  const meter = $("accountMeter");

  if (!account || account.state === "signed_out") {
    avatar.textContent = "?";
    emailEl.textContent = t("account_signed_out", undefined, "Not signed in to ChatGPT");
    subEl.textContent = t("account_signed_out_sub", undefined, "Sign in at chatgpt.com to check plan & quota");
    pill.textContent = planLabel("unknown");
    pill.className = "plan-pill is-muted";
    meter.hidden = true;
    return;
  }

  if (account.state === "challenge") {
    avatar.textContent = account.avatarInitials || "!";
    emailEl.textContent = account.email || t("account_challenge", undefined, "Verification needed");
    subEl.textContent = t("account_challenge_sub", undefined, "Complete the check on chatgpt.com");
    pill.textContent = t("account_challenge", undefined, "Verify");
    pill.className = "plan-pill is-warn";
    meter.hidden = true;
    return;
  }

  avatar.textContent = account.avatarInitials || "?";
  emailEl.textContent = account.email || "";

  const isMobileStore = account.active && (account.source === "ios" || account.source === "android");
  const basePlan = planLabel(account.plan);
  let pillText = basePlan;
  let pillClass = "is-muted";

  if (account.delinquent) {
    pillText = `${basePlan} · ${t("delinquent_badge", undefined, "Past due")}`;
    pillClass = "is-bad";
  } else if (isMobileStore) {
    pillText = account.source === "ios" ? `${basePlan} · ${t("plan_ios", undefined, "iOS")}` : `${basePlan} · Android`;
    pillClass = "is-bad";
  } else if (account.plan === "pro") {
    pillClass = "is-ink";
  } else if (account.plan === "plus") {
    pillClass = "is-gpt";
  } else if (account.plan === "team" || account.plan === "enterprise") {
    pillClass = "is-brand";
  } else if (account.plan === "go") {
    pillClass = "is-ok";
  }

  pill.textContent = pillText;
  pill.className = `plan-pill ${pillClass}`;

  const channel = sourceLabel(account.source);
  const renew = typeof account.willRenew === "boolean"
    ? t(account.willRenew ? "renew_on" : "renew_off")
    : "";
  subEl.textContent = [channel, renew].filter(Boolean).join(" · ") || basePlan;

  const showMeter = Boolean(account.active || account.expiresAt || account.delinquent);
  meter.hidden = !showMeter;
  if (!showMeter) return;

  const dateText = account.expiresAt ? account.expiresAt.slice(0, 10) : "";
  $("expiryLabel").textContent = dateText
    ? t("expires_on", [dateText], `Expires ${dateText}`)
    : (account.delinquent ? t("delinquent_badge", undefined, "Past due") : basePlan);

  const days = typeof account.daysLeft === "number" ? account.daysLeft : null;
  let daysText = "";
  let tone = "ok";

  if (account.delinquent) {
    daysText = t("delinquent_badge", undefined, "Past due");
    tone = "bad";
  } else if (isMobileStore) {
    daysText = days !== null
      ? (days <= 0 ? t("expired_today", undefined, "Expires today") : t("days_left", [String(days)], `${days}d left`))
      : t("source_ios", undefined, "App Store (iOS)");
    tone = "bad";
  } else if (days !== null) {
    daysText = days <= 0 ? t("expired_today", undefined, "Expires today") : t("days_left", [String(days)], `${days}d left`);
    if (days <= 0) tone = "bad";
    else if (days <= 3) tone = "warn";
  }

  const daysEl = $("daysLeftLabel");
  daysEl.textContent = daysText;
  daysEl.className = `meter-val is-${tone}-text`;

  const bar = $("expiryBar");
  const pct = days === null ? 100 : Math.min(100, Math.max(4, Math.round((days / 30) * 100)));
  bar.style.width = `${pct}%`;
  bar.className = `bar-fill is-${tone}`;

  $("channelLabel").textContent = channel || basePlan;
  $("renewLabel").textContent = renew;
}

function statusTone(level) {
  if (level === "clean") return "ok";
  if (level === "warn") return "warn";
  if (level === "degraded") return "bad";
  return "muted";
}

function renderRadar() {
  const rawDegrade = state.degrade;
  const degrade = rawDegrade && typeof rawDegrade === "object"
    ? evaluateDegrade({
        powDifficulty: rawDegrade.powDifficulty ?? null,
        reqModel: rawDegrade.reqModel ?? null,
        runModel: rawDegrade.runModel ?? null,
        persona: rawDegrade.persona ?? null,
        updatedAt: rawDegrade.updatedAt ?? Date.now()
      })
    : null;
  const overall = degrade?.status || "unknown";
  const overallTone = statusTone(overall);

  const badge = $("radarBadge");
  badge.textContent = t(`radar_status_${overall}`, undefined, overall);
  badge.className = `badge is-${overallTone}`;

  // PoW tile
  if (degrade?.powDifficulty) {
    const powEval = evaluateDegrade({ powDifficulty: degrade.powDifficulty });
    const powLevel = powEval.status;
    $("powDot").className = `dot is-${statusTone(powLevel)}`;
    $("powText").textContent = t(`radar_status_${powLevel}`, undefined, powLevel);
    const powValText = typeof powEval.powValue === "number" ? formatCreditsNumber(powEval.powValue) : "";
    $("powSub").textContent = powValText ? `${powEval.powDifficulty} · ${powValText}` : powEval.powDifficulty;
  } else {
    $("powDot").className = "dot is-muted";
    $("powText").textContent = t("radar_status_unknown", undefined, "Waiting");
    $("powSub").textContent = t("radar_waiting_hint", undefined, "Send a message on chatgpt.com");
  }

  // Model check tile
  if (degrade?.modelMatch === "match") {
    $("modelDot").className = "dot is-ok";
    $("modelText").textContent = t("radar_model_match", undefined, "MATCH");
    $("modelSub").textContent = degrade.reqModel && degrade.runModel && degrade.reqModel !== degrade.runModel
      ? `${degrade.reqModel} → ${degrade.runModel}`
      : (degrade.runModel || degrade.reqModel || "—");
  } else if (degrade?.modelMatch === "routed") {
    $("modelDot").className = "dot is-bad";
    $("modelText").textContent = t("radar_model_routed", undefined, "ROUTED");
    $("modelSub").textContent = `${degrade.reqModel || "?"} → ${degrade.runModel || "?"}`;
  } else {
    $("modelDot").className = "dot is-muted";
    $("modelText").textContent = "—";
    $("modelSub").textContent = t("radar_model_waiting", undefined, "Waiting for reply");
  }
}

function renderQuotaWindow(win, pctId, barId, resetId) {
  const pctEl = $(pctId);
  const barEl = $(barId);
  const resetEl = $(resetId);

  if (!win) {
    pctEl.textContent = "—";
    barEl.style.width = "0%";
    barEl.className = "bar-fill is-ok";
    resetEl.textContent = "—";
    return;
  }

  pctEl.textContent = `${win.usedPct}%`;
  const tone = win.usedPct >= 90 ? "bad" : win.usedPct >= 70 ? "warn" : "ok";
  barEl.style.width = `${Math.max(2, win.usedPct)}%`;
  barEl.className = `bar-fill is-${tone}`;

  const cd = formatCountdown(win.resetsAt, Date.now(), IS_ZH);
  resetEl.textContent = cd ? t("quota_reset_in", [cd], cd) : t("quota_used", undefined, "used");
}

function formatCreditsNumber(value) {
  try {
    return new Intl.NumberFormat(getUiLanguage(), { maximumFractionDigits: 2 }).format(value);
  } catch {
    return String(value);
  }
}

function renderQuota() {
  const usage = state.usage;
  const limitBadge = $("quotaLimitBadge");
  const gridWrap = $("quotaGridWrap");
  const emptyHint = $("quotaEmptyHint");

  limitBadge.hidden = !usage?.limitReached;

  if (!usage?.available) {
    gridWrap.hidden = true;
    emptyHint.hidden = false;
    return;
  }

  gridWrap.hidden = false;
  emptyHint.hidden = true;

  renderQuotaWindow(usage.window5h, "q5Pct", "q5Bar", "q5Reset");
  renderQuotaWindow(usage.window7d, "q7Pct", "q7Bar", "q7Reset");

  const credits = usage.credits || {};
  const resetCount = Number(usage.resetCredits?.count) || 0;
  const hasCreditInfo = Boolean(credits.unlimited || credits.balance !== null || credits.hasCredits || resetCount > 0);
  const creditsRow = $("creditsRow");
  creditsRow.hidden = !hasCreditInfo;

  if (hasCreditInfo) {
    if (credits.unlimited) {
      $("creditsVal").textContent = t("quota_unlimited", undefined, "Unlimited");
    } else if (credits.balance !== null && credits.balance !== undefined) {
      $("creditsVal").textContent = formatCreditsNumber(credits.balance);
    } else {
      $("creditsVal").textContent = credits.hasCredits ? "Active" : "0";
    }

    const resetBadge = $("resetCreditsBadge");
    resetBadge.hidden = resetCount <= 0;
    if (resetCount > 0) {
      resetBadge.textContent = t("quota_reset_credits", [String(resetCount)], `+${resetCount}`);
    }
  }
}

function renderPrimaryCta() {
  const action = choosePrimaryAction({ account: state.account, usage: state.usage });
  const iosWarning = $("iosWarning");
  const btn = $("primaryCta");
  const textEl = $("primaryCtaText");

  iosWarning.hidden = action !== "ios_blocked";

  let url = CHATGPT_URL;
  let labelKey = "cta_login_chatgpt";
  let btnVariant = "btn-dark";

  switch (action) {
    case "login_chatgpt":
      url = CHATGPT_URL;
      labelKey = "cta_login_chatgpt";
      btnVariant = "btn-dark";
      break;
    case "open_chatgpt_challenge":
      url = CHATGPT_URL;
      labelKey = "cta_open_chatgpt_challenge";
      btnVariant = "btn-dark";
      break;
    case "topup_codex":
      url = buildPay2GptUrl("topup_codex");
      labelKey = "cta_topup_codex";
      btnVariant = "btn-brand";
      break;
    case "renew_plan":
      url = buildPay2GptUrl("renew_plan");
      labelKey = "cta_renew_plan";
      btnVariant = "btn-brand";
      break;
    case "open_plus":
      url = buildPay2GptUrl("open_plus");
      labelKey = "cta_open_plus";
      btnVariant = "btn-brand";
      break;
    case "upgrade_plus":
      url = buildPay2GptUrl("upgrade_plus");
      labelKey = "cta_upgrade_plus";
      btnVariant = "btn-brand";
      break;
    case "ios_blocked":
    case "open_orders":
    default:
      url = buildPay2GptUrl("open_orders");
      labelKey = "cta_open_orders";
      btnVariant = "btn-dark";
      break;
  }

  state.primaryCtaUrl = url;
  textEl.textContent = t(labelKey, undefined, labelKey);
  btn.className = `btn ${btnVariant}`;
}

// --- Rendering: Tab 3 (Vault & Settings) ---

function renderVaultAndSettings() {
  const count = state.vault?.folders?.length || 0;
  $("folderCountBadge").textContent = t("vault_folder_count", [String(count)], `${count}`);

  document.querySelectorAll("[data-setting]").forEach((input) => {
    const key = input.dataset.setting;
    input.checked = Boolean(state.settings[key]);
  });
}

function renderAll() {
  renderAccount();
  renderRadar();
  renderQuota();
  renderPrimaryCta();
  renderVaultAndSettings();
}

// --- State Sync ---

function applyBundle(bundle) {
  if (!bundle || typeof bundle !== "object") return;
  if (bundle.account !== undefined) state.account = bundle.account;
  if (bundle.usage !== undefined) state.usage = bundle.usage;
  if (bundle.degrade !== undefined) state.degrade = bundle.degrade;
  if (bundle.vault !== undefined) state.vault = normalizeVault(bundle.vault);
  if (bundle.settings !== undefined) state.settings = { ...DEFAULT_SETTINGS, ...(bundle.settings || {}) };
  renderAll();
}

async function hydrateFromStorage() {
  try {
    const stored = await chrome.storage.local.get([
      STORAGE_KEYS.ACCOUNT,
      STORAGE_KEYS.USAGE,
      STORAGE_KEYS.DEGRADE,
      STORAGE_KEYS.VAULT,
      STORAGE_KEYS.SETTINGS
    ]);
    applyBundle({
      account: stored[STORAGE_KEYS.ACCOUNT] || null,
      usage: stored[STORAGE_KEYS.USAGE] || null,
      degrade: stored[STORAGE_KEYS.DEGRADE] || null,
      vault: stored[STORAGE_KEYS.VAULT] || null,
      settings: stored[STORAGE_KEYS.SETTINGS] || null
    });
  } catch {
    renderAll();
  }
}

async function fetchDashboard({ refresh = false, allowBackgroundTab = false } = {}) {
  const btn = $("refreshBtn");
  if (refresh) btn.classList.add("is-spinning");
  try {
    const res = await chrome.runtime.sendMessage({
      type: "dashboard:get",
      refresh,
      allowBackgroundTab
    });
    if (res?.ok) applyBundle(res);
  } catch {
    // ignore; storage state remains rendered
  } finally {
    btn.classList.remove("is-spinning");
  }
}

function watchStorageChanges() {
  if (!chrome.storage?.onChanged) return;
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    const patch = {};
    if (changes[STORAGE_KEYS.ACCOUNT]) patch.account = changes[STORAGE_KEYS.ACCOUNT].newValue || null;
    if (changes[STORAGE_KEYS.USAGE]) patch.usage = changes[STORAGE_KEYS.USAGE].newValue || null;
    if (changes[STORAGE_KEYS.DEGRADE]) patch.degrade = changes[STORAGE_KEYS.DEGRADE].newValue || null;
    if (changes[STORAGE_KEYS.VAULT]) patch.vault = changes[STORAGE_KEYS.VAULT].newValue || null;
    if (changes[STORAGE_KEYS.SETTINGS]) patch.settings = changes[STORAGE_KEYS.SETTINGS].newValue || null;
    if (Object.keys(patch).length > 0) applyBundle(patch);
  });
}

// --- Event Listeners: Primary CTA & Refresh ---

function initHeaderAndCta() {
  $("refreshBtn").addEventListener("click", () => {
    fetchDashboard({ refresh: true, allowBackgroundTab: true });
  });

  $("primaryCta").addEventListener("click", () => {
    chrome.tabs.create({ url: state.primaryCtaUrl });
  });
}

// --- Event Listeners: Telegram / Manual Session Drawer ---

function setSteps(active) {
  ["s1", "s2", "s3"].forEach((id, index) => {
    $(id).classList.toggle("done", index + 1 < active);
    $(id).classList.toggle("active", index + 1 === active);
  });
}

function initSessionDrawer() {
  setSteps(1);

  $("get").addEventListener("click", async () => {
    $("get").disabled = true;
    setStatus("status", "loading", t("getting"));
    const answer = await chrome.runtime.sendMessage({ type: "session:get" }).catch(() => ({ ok: false, error: "failed" }));
    $("get").disabled = false;

    if (!answer?.ok) {
      setSteps(answer?.error === "signed_out" ? 1 : 2);
      setStatus("status", "error", t(`error_${answer?.error || "failed"}`) || t("error_failed"));
      return;
    }

    state.session = answer.session;
    setSteps(3);
    setStatus("status", "success", t("got", [answer.email]));
    $("keyValue").textContent = "•".repeat(48);
    $("keyValue").classList.add("masked");
    $("reveal").setAttribute("aria-pressed", "false");
    $("revealText").textContent = t("show");
    $("key").classList.add("show");
    $("get").hidden = true;
    $("after").classList.add("show");
  });

  $("reveal").addEventListener("click", () => {
    if (!state.session) return;
    const shown = $("reveal").getAttribute("aria-pressed") !== "true";
    $("reveal").setAttribute("aria-pressed", String(shown));
    $("revealText").textContent = t(shown ? "hide" : "show");
    $("keyValue").classList.toggle("masked", !shown);
    $("keyValue").textContent = shown ? state.session : "•".repeat(48);
  });

  async function copySession() {
    if (!state.session) return;
    await navigator.clipboard.writeText(state.session);
  }

  $("bot").addEventListener("click", async () => {
    await copySession();
    setStatus("status", "success", t("copiedForBot"));
    chrome.tabs.create({ url: BOT_URL });
  });

  $("copy").addEventListener("click", async () => {
    await copySession();
    setStatus("status", "success", t("copied"));
  });

  $("download").addEventListener("click", () => {
    if (!state.session) return;
    const url = URL.createObjectURL(new Blob([state.session], { type: "text/plain" }));
    Object.assign(document.createElement("a"), { href: url, download: "chatgpt-session.txt" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("status", "success", t("saved"));
  });
}

// --- Event Listeners: Tab 2 (Web Clipper) ---

function mapClipError(code, mode) {
  if (code === "unsupported_page") return t("error_unsupported_page");
  if (code === "no_transcript") return t("error_no_transcript");
  if (code === "empty_content" || code === "no_content") {
    return mode === "summarize-yt" ? t("error_no_transcript") : t("error_no_content");
  }
  return t(`error_${code || "failed"}`) || t("error_failed");
}

function initWebClipper() {
  const buttons = Array.from(document.querySelectorAll("[data-clip]"));
  buttons.forEach((btn) => {
    btn.addEventListener("click", async () => {
      const mode = btn.dataset.clip;
      buttons.forEach((b) => { b.disabled = true; });
      setStatus("clipStatus", "loading", t("clip_running"));

      const res = await chrome.runtime
        .sendMessage({ type: "clip:run", mode })
        .catch(() => ({ ok: false, error: "failed" }));

      buttons.forEach((b) => { b.disabled = false; });

      if (!res?.ok) {
        setStatus("clipStatus", "error", mapClipError(res?.error, mode));
        return;
      }

      setStatus("clipStatus", "success", t("clip_sent"));
    });
  });
}

// --- Event Listeners: Tab 3 (Chat Tools & Settings) ---

function mapVaultError(code) {
  if (code === "no_chatgpt_tab" || code === "tab_unreachable") return t("error_no_chatgpt_tab");
  if (code === "empty") return t("error_no_content");
  return t(`error_${code || "failed"}`) || t("error_failed");
}

function initChatTools() {
  const exportButtons = Array.from(document.querySelectorAll("[data-export]"));
  exportButtons.forEach((btn) => {
    btn.addEventListener("click", async () => {
      const format = btn.dataset.export;
      exportButtons.forEach((b) => { b.disabled = true; });
      setStatus("vaultStatus", "loading", t("export_running"));

      const res = await chrome.runtime
        .sendMessage({ type: "chat:export", format })
        .catch(() => ({ ok: false, error: "failed" }));

      exportButtons.forEach((b) => { b.disabled = false; });

      if (!res?.ok) {
        setStatus("vaultStatus", "error", mapVaultError(res?.error));
        return;
      }

      setStatus("vaultStatus", "success", t("export_done"));
    });
  });

  $("openVaultBtn").addEventListener("click", async () => {
    const btn = $("openVaultBtn");
    btn.disabled = true;
    const res = await chrome.runtime
      .sendMessage({ type: "chat:toggle-vault" })
      .catch(() => ({ ok: false, error: "failed" }));
    btn.disabled = false;

    if (!res?.ok) {
      setStatus("vaultStatus", "error", mapVaultError(res?.error));
      return;
    }

    setStatus("vaultStatus", "success", t("vault_drawer_opened"));
  });

  document.querySelectorAll("[data-setting]").forEach((input) => {
    input.addEventListener("change", async () => {
      const key = input.dataset.setting;
      const value = input.checked;
      state.settings = { ...state.settings, [key]: value };
      const res = await chrome.runtime
        .sendMessage({ type: "settings:update", patch: { [key]: value } })
        .catch(() => null);
      if (res?.ok && res.settings) {
        state.settings = { ...DEFAULT_SETTINGS, ...res.settings };
      } else {
        await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: state.settings }).catch(() => {});
      }
    });
  });
}

// --- Init ---

initI18n();
initTabs();
initHeaderAndCta();
initSessionDrawer();
initWebClipper();
initChatTools();
watchStorageChanges();

await hydrateFromStorage();
fetchDashboard({ refresh: false, allowBackgroundTab: false });
