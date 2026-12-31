// Pure domain models, boundary parsers, and deterministic priority tables for Pay2GPT Connect v2.
// No Chrome APIs or DOM globals here so every rule can be verified directly with `node --test`.

export const DEFAULT_SETTINGS = Object.freeze({
  hudVisible: true,
  vaultVisible: true,
  queueEnabled: true,
  badgeMode: "smart" // "smart" | "quota" | "off"
});

export const STORAGE_KEYS = Object.freeze({
  ACCOUNT: "p2g_account_v2",
  USAGE: "p2g_usage_v2",
  DEGRADE: "p2g_degrade_v2",
  VAULT: "p2g_vault_v2",
  SETTINGS: "p2g_settings_v2",
  PENDING_CLIP: "p2g_pending_clip_v2"
});

const PLAN_ALIASES = Object.freeze({
  free: "free",
  go: "go",
  plus: "plus",
  pro: "pro",
  team: "team",
  business: "team",
  enterprise: "enterprise",
  edu: "enterprise"
});

const SOURCE_ALIASES = Object.freeze({
  chatgpt_web: "web",
  web: "web",
  stripe: "web",
  chatgpt_mobile_ios: "ios",
  ios: "ios",
  apple: "ios",
  app_store: "ios",
  chatgpt_mobile_android: "android",
  google_play: "android",
  android: "android"
});

export function normalizePlan(raw) {
  if (typeof raw !== "string") return "unknown";
  const key = raw.trim().toLowerCase();
  if (PLAN_ALIASES[key]) return PLAN_ALIASES[key];
  if (key.includes("pro")) return "pro";
  if (key.includes("plus")) return "plus";
  if (key.includes("team") || key.includes("business")) return "team";
  if (key.includes("enterprise") || key.includes("edu")) return "enterprise";
  if (key.includes("go")) return "go";
  if (key.includes("free")) return "free";
  return "unknown";
}

export function normalizeSource(platform) {
  if (typeof platform !== "string" || !platform.trim()) return null;
  const key = platform.trim().toLowerCase();
  if (SOURCE_ALIASES[key]) return SOURCE_ALIASES[key];
  if (key.includes("ios") || key.includes("apple")) return "ios";
  if (key.includes("android") || key.includes("google")) return "android";
  if (key.includes("web") || key.includes("stripe")) return "web";
  return null;
}

export function initialsFromEmail(email) {
  if (typeof email !== "string" || !email.trim()) return "?";
  const local = email.trim().split("@")[0] || email.trim();
  return local.slice(0, 2).toUpperCase();
}

export function parseIsoDate(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export function computeDaysLeft(expiresAtIso, nowMs = Date.now()) {
  if (!expiresAtIso) return null;
  const endMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(endMs)) return null;
  const diff = endMs - nowMs;
  if (diff <= 0) return 0;
  return Math.ceil(diff / 86400000);
}

// Selects the exact account entry matching the Session's account.id when given, mirroring pay2gpt.com's SubscriptionCheck.
export function selectAccountEntry(accountsMap, requestedId) {
  if (!accountsMap || typeof accountsMap !== "object") return null;
  let entry = requestedId ? accountsMap[requestedId] : accountsMap.default;
  if (!entry && !requestedId) {
    const personal = Object.entries(accountsMap)
      .filter(([key, val]) => key !== "default" && val && typeof val === "object" && val.account?.structure === "personal")
      .map(([, val]) => val);
    if (personal.length === 1) entry = personal[0];
  }
  return entry && typeof entry === "object" ? entry : null;
}

const WORKSPACE_PLANS = new Set(["team", "enterprise"]);
const ACCOUNT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Returns true when the Session JSON is scoped to a Team/Business/Enterprise workspace rather than Personal space.
export function isWorkspaceSession(sessionData) {
  if (!sessionData || typeof sessionData !== "object") return false;
  const account = sessionData.account && typeof sessionData.account === "object" ? sessionData.account : null;
  if (!account) return false;
  const structure = typeof account.structure === "string" ? account.structure.trim().toLowerCase() : "";
  if (structure && structure !== "personal") return true;
  const plan = normalizePlan(account.planType ?? account.plan_type);
  return WORKSPACE_PLANS.has(plan);
}

// Finds the user's non-deactivated Personal account UUID from /backend-api/accounts/check/v4 so origin-side
// context switching can offer a safe 1-click return to Personal space inside the user's own browser.
export function findPersonalAccountId(accountsMap) {
  if (!accountsMap || typeof accountsMap !== "object") return null;
  const validPersonalId = (entry) => {
    if (!entry || typeof entry !== "object") return null;
    const acc = entry.account && typeof entry.account === "object" ? entry.account : null;
    if (!acc || acc.structure !== "personal" || acc.is_deactivated === true) return null;
    const id = typeof acc.account_id === "string" ? acc.account_id.trim() : "";
    return ACCOUNT_ID_RE.test(id) ? id : null;
  };
  const fromDefault = validPersonalId(accountsMap.default);
  if (fromDefault) return fromDefault;

  const candidates = [];
  for (const [key, val] of Object.entries(accountsMap)) {
    if (key === "default") continue;
    const id = validPersonalId(val);
    if (id && !candidates.includes(id)) candidates.push(id);
  }
  return candidates.length === 1 ? candidates[0] : null;
}

// Parses non-sensitive account metadata from ChatGPT's session + /accounts/check + /subscriptions responses.
// Never retains accessToken or sessionToken.
export function parseAccountSnapshot({ sessionData, accountsMap, subscriptionData, nowMs = Date.now() }) {
  const email = typeof sessionData?.user?.email === "string" ? sessionData.user.email.trim() : null;
  if (!email) {
    return {
      state: "signed_out",
      email: null,
      avatarInitials: "?",
      plan: "unknown",
      active: false,
      expiresAt: null,
      daysLeft: null,
      willRenew: null,
      source: null,
      workspace: false,
      delinquent: false,
      checkedAt: nowMs
    };
  }

  const requestedId = sessionData?.account?.id || null;
  const entry = selectAccountEntry(accountsMap, requestedId);
  const rawPlan = entry?.account?.plan_type ?? sessionData?.account?.planType ?? "free";
  const plan = normalizePlan(rawPlan);
  const active = Boolean(entry?.entitlement?.has_active_subscription ?? (plan !== "free" && plan !== "unknown"));
  const lastSub = entry?.last_active_subscription && typeof entry.last_active_subscription === "object"
    ? entry.last_active_subscription
    : {};

  const expiresAt = parseIsoDate(subscriptionData?.active_until) || (active ? parseIsoDate(entry?.entitlement?.expires_at) : null);
  const daysLeft = computeDaysLeft(expiresAt, nowMs);

  let willRenew = null;
  if (typeof subscriptionData?.will_renew === "boolean") willRenew = subscriptionData.will_renew;
  else if (active && typeof lastSub.will_renew === "boolean") willRenew = lastSub.will_renew;

  const source = Object.keys(lastSub).length === 0
    ? (plan === "free" && !active ? "none" : null)
    : normalizeSource(lastSub.purchase_origin_platform);

  const structure = entry?.account?.structure;
  const workspace = typeof structure === "string" ? structure !== "personal" : false;
  const delinquent = sessionData?.account?.isDelinquent === true;

  return {
    state: "ready",
    email,
    avatarInitials: initialsFromEmail(email),
    plan,
    active,
    expiresAt,
    daysLeft,
    willRenew,
    source,
    workspace,
    delinquent,
    checkedAt: nowMs
  };
}

function clampPct(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function normalizeWindow(raw) {
  if (!raw || typeof raw !== "object") return null;
  const usedPct = clampPct(raw.used_percent ?? raw.usedPercent);
  if (usedPct === null) return null;
  const leftPct = clampPct(raw.left_percent ?? raw.leftPercent ?? (100 - usedPct));
  const rawReset = raw.resets_at ?? raw.reset_at ?? raw.reset_after_seconds;
  let resetsAt = null;
  if (typeof rawReset === "string") resetsAt = parseIsoDate(rawReset);
  else if (typeof rawReset === "number" && Number.isFinite(rawReset)) {
    const ms = rawReset > 1e12 ? rawReset : rawReset > 1e9 ? rawReset * 1000 : Date.now() + rawReset * 1000;
    resetsAt = new Date(ms).toISOString();
  }
  const windowSeconds = Number(raw.window_seconds ?? raw.limit_window_seconds) || null;
  return { usedPct, leftPct, resetsAt, windowSeconds };
}

// Parses GET https://chatgpt.com/backend-api/wham/usage (supports both single-object and accounts[] shapes).
export function parseUsageSnapshot(raw, nowMs = Date.now()) {
  if (!raw || typeof raw !== "object") {
    return {
      available: false,
      allowed: true,
      limitReached: false,
      window5h: null,
      window7d: null,
      credits: { hasCredits: false, unlimited: false, balance: null },
      resetCredits: { count: 0, nextExpiresAt: null },
      checkedAt: nowMs
    };
  }

  const root = Array.isArray(raw.accounts) && raw.accounts[0] ? raw.accounts[0] : raw;
  const rl = root.rate_limit && typeof root.rate_limit === "object" ? root.rate_limit : {};

  let window5h = null;
  let window7d = null;

  if (Array.isArray(rl.windows)) {
    for (const w of rl.windows) {
      const name = String(w?.name || "").toLowerCase();
      const secs = Number(w?.window_seconds) || 0;
      if (name.includes("5") || name.includes("hour") || (secs > 0 && secs <= 21600)) {
        window5h = normalizeWindow(w);
      } else if (name.includes("week") || name.includes("7") || secs >= 86400) {
        window7d = normalizeWindow(w);
      }
    }
  }
  if (!window5h && rl.primary_window) window5h = normalizeWindow(rl.primary_window);
  if (!window7d && rl.secondary_window) window7d = normalizeWindow(rl.secondary_window);

  const cr = root.credits && typeof root.credits === "object" ? root.credits : {};
  const parsedBalance = cr.balance !== undefined && cr.balance !== null && cr.balance !== ""
    ? Number(cr.balance)
    : null;
  const credits = {
    hasCredits: Boolean(cr.has_credits),
    unlimited: Boolean(cr.unlimited),
    balance: Number.isFinite(parsedBalance) ? parsedBalance : null
  };

  const rc = root.rate_limit_reset_credits && typeof root.rate_limit_reset_credits === "object"
    ? root.rate_limit_reset_credits
    : {};
  const rcList = Array.isArray(rc.credits) ? rc.credits : [];
  const rcCount = Number.isFinite(Number(rc.available_count)) ? Number(rc.available_count) : rcList.length;
  const nextExpiresAt = rcList.map((c) => parseIsoDate(c?.expires_at)).filter(Boolean).sort()[0] || null;

  const available = Boolean(window5h || window7d || credits.balance !== null || credits.hasCredits || rcCount > 0);
  const limitReached = Boolean(rl.limit_reached || rl.allowed === false);

  return {
    available,
    allowed: rl.allowed !== false,
    limitReached,
    window5h,
    window7d,
    credits,
    resetCredits: { count: Math.max(0, rcCount), nextExpiresAt },
    checkedAt: nowMs
  };
}

// Evaluates OpenAI PoW difficulty (hex upper bound) and requested vs actual model slug.
// Community consensus (zetaloop/chatgpt-checker-next, lroolle/chatgpt-degraded, KoriIku/chatgpt-degrade-checker):
// OpenAI Sentinel checks `hash <= difficulty`, so a LARGER hex target (more significant hex digits after stripping
// leading zeros, e.g. "07a120" -> 5 digits / 500,000 or "0fffff" -> 5 digits) means lighter PoW and a cleaner IP;
// a SMALLER hex target (<= 2 significant hex digits, e.g. "000032" -> 2 digits / 50) means heavy PoW risk/degradation.
const LIGHTWEIGHT_MODEL_RE = /(?:^|[-_])(mini|nano|free)(?:$|[-_])/;

export function evaluateDegrade({
  powDifficulty = null,
  reqModel = null,
  runModel = null,
  persona = null,
  updatedAt = Date.now()
}) {
  const rawDiff = typeof powDifficulty === "string" ? powDifficulty.trim().toLowerCase() : null;
  const diff = rawDiff ? rawDiff.replace(/^0x/, "") : null;
  let powZeros = null;
  let powHexLen = null;
  let powValue = null;
  let powLevel = "unknown";

  if (diff && /^[0-9a-f]+$/.test(diff)) {
    const match = diff.match(/^0*/);
    powZeros = match ? match[0].length : 0;
    const significant = diff.replace(/^0+/, "");
    powHexLen = significant.length;
    const parsedVal = Number.parseInt(diff, 16);
    powValue = Number.isSafeInteger(parsedVal) ? parsedVal : null;

    if (powHexLen <= 2) powLevel = "degraded";
    else if (powHexLen === 3) powLevel = "warn";
    else powLevel = "clean";
  }

  const req = typeof reqModel === "string" && reqModel.trim() ? reqModel.trim().toLowerCase() : null;
  const run = typeof runModel === "string" && runModel.trim() ? runModel.trim().toLowerCase() : null;
  const cleanPersona = typeof persona === "string" && persona.trim() ? persona.trim() : null;

  let modelMatch = "unknown";
  if (req && run) {
    const isAuto = req === "auto" || req.startsWith("auto-") || req === "gpt-auto";
    if (isAuto) {
      // Auto mode is expected to route to a standard/flagship model (e.g. auto -> gpt-6).
      // Only flag as routed when silently downgraded to mini/nano/free.
      modelMatch = LIGHTWEIGHT_MODEL_RE.test(run) ? "routed" : "match";
    } else {
      // Allow minor dated/point-release suffix variants of the same family (e.g. gpt-5 vs gpt-5-2026-10),
      // but flag downgrades to mini/nano/free when a full tier was requested.
      const sameBase = req === run || run.startsWith(`${req}-`) || run.startsWith(`${req}.`) || req.startsWith(`${run}-`);
      const silentDowngrade = !LIGHTWEIGHT_MODEL_RE.test(req) && LIGHTWEIGHT_MODEL_RE.test(run);
      modelMatch = sameBase && !silentDowngrade ? "match" : "routed";
    }
  }

  let status = "unknown";
  if (modelMatch === "routed" || powLevel === "degraded") status = "degraded";
  else if (powLevel === "warn") status = "warn";
  else if (powLevel === "clean" || modelMatch === "match") status = "clean";

  return {
    status,
    powDifficulty: diff,
    powZeros,
    powHexLen,
    powValue,
    reqModel: req,
    runModel: run,
    persona: cleanPersona,
    modelMatch,
    updatedAt
  };
}

// Single priority table governing Chrome's toolbar badge.
export function computeBadge({ account, usage, degrade, settings = DEFAULT_SETTINGS, locale = "en" }) {
  if (settings?.badgeMode === "off") return { text: "", color: "#16a34a" };

  const isZh = String(locale || "").toLowerCase().startsWith("zh");

  if (degrade?.status === "degraded") {
    return { text: isZh ? "降" : "LOW", color: "#dc2626" };
  }

  if (usage?.limitReached || (usage?.window5h && usage.window5h.usedPct >= 95) || (usage?.window7d && usage.window7d.usedPct >= 95)) {
    return { text: isZh ? "满" : "MAX", color: "#dc2626" };
  }

  if (account?.state === "ready" && account.active && account.daysLeft !== null && account.daysLeft <= 3) {
    return { text: account.daysLeft <= 0 ? "!" : `${account.daysLeft}d`, color: "#d97706" };
  }

  if (account?.state === "ready" && (account.delinquent || (account.active && (account.source === "ios" || account.source === "android")))) {
    return { text: "!", color: "#dc2626" };
  }

  if (usage?.available && usage.window5h) {
    const color = usage.window5h.usedPct >= 80 ? "#d97706" : "#16a34a";
    return { text: `${usage.window5h.leftPct}%`, color };
  }

  if (degrade?.status === "warn") {
    return { text: "!", color: "#d97706" };
  }

  return { text: "", color: "#16a34a" };
}

export function formatCountdown(iso, nowMs = Date.now(), isZh = false) {
  if (!iso) return "";
  const diffMs = Date.parse(iso) - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return isZh ? "即将重置" : "resetting";
  const totalMins = Math.ceil(diffMs / 60000);
  const days = Math.floor(totalMins / 1440);
  const hours = Math.floor((totalMins % 1440) / 60);
  const mins = totalMins % 60;
  if (days > 0) return isZh ? `${days}天${hours}小时` : `${days}d ${hours}h`;
  if (hours > 0) return isZh ? `${hours}小时${mins}分` : `${hours}h ${mins}m`;
  return isZh ? `${mins}分钟` : `${mins}m`;
}

// Normalizes local folder vault stored in chrome.storage.local.
export function normalizeVault(raw) {
  const folders = Array.isArray(raw?.folders)
    ? raw.folders
        .filter((f) => f && typeof f.id === "string" && typeof f.name === "string" && f.name.trim())
        .map((f) => ({
          id: f.id,
          name: f.name.trim().slice(0, 40),
          color: typeof f.color === "string" ? f.color : "#2b7de0",
          chatIds: Array.from(new Set(Array.isArray(f.chatIds) ? f.chatIds.filter((id) => typeof id === "string") : []))
        }))
    : [];
  const chatMeta = raw?.chatMeta && typeof raw.chatMeta === "object" ? raw.chatMeta : {};
  return { folders, chatMeta };
}

// Evaluates what primary CTA the popup should highlight for the current account + usage state.
export function choosePrimaryAction({ account, usage }) {
  if (!account || account.state === "signed_out") return "login_chatgpt";
  if (account.state === "challenge") return "open_chatgpt_challenge";
  if (usage?.limitReached || (usage?.window5h?.usedPct >= 90) || (usage?.window7d?.usedPct >= 90)) {
    if (account.plan === "plus" || account.plan === "pro") return "topup_codex";
    return "upgrade_plus";
  }
  if (account.active && (account.source === "ios" || account.source === "android")) return "ios_blocked";
  if (account.active && account.daysLeft !== null && account.daysLeft <= 3) return "renew_plan";
  if (!account.active || account.plan === "free") return "open_plus";
  if (account.plan === "plus" || account.plan === "pro") return "topup_codex";
  return "open_orders";
}
