import test from "node:test";
import assert from "node:assert/strict";
import {
  parseAccountSnapshot,
  parseUsageSnapshot,
  evaluateDegrade,
  computeBadge,
  choosePrimaryAction,
  formatCountdown,
  normalizeVault,
  isWorkspaceSession,
  findPersonalAccountId
} from "../lib/domain.js";

test("parseAccountSnapshot extracts personal Plus subscription without retaining tokens", () => {
  const now = Date.parse("2026-12-15T00:00:00Z");
  const snap = parseAccountSnapshot({
    sessionData: {
      accessToken: "secret-access",
      sessionToken: "secret-session",
      user: { email: "alice@example.com" },
      account: { id: "acct-1" }
    },
    accountsMap: {
      "acct-1": {
        account: { account_id: "acct-1", plan_type: "plus", structure: "personal" },
        entitlement: { has_active_subscription: true, expires_at: "2026-12-17T12:00:00Z" },
        last_active_subscription: { purchase_origin_platform: "chatgpt_web", will_renew: false }
      }
    },
    subscriptionData: { active_until: "2026-12-17T12:00:00Z", will_renew: false },
    nowMs: now
  });

  assert.equal(snap.state, "ready");
  assert.equal(snap.email, "alice@example.com");
  assert.equal(snap.avatarInitials, "AL");
  assert.equal(snap.plan, "plus");
  assert.equal(snap.active, true);
  assert.equal(snap.daysLeft, 3);
  assert.equal(snap.willRenew, false);
  assert.equal(snap.source, "web");
  assert.equal("accessToken" in snap, false);
  assert.equal("sessionToken" in snap, false);
});

test("parseAccountSnapshot detects iOS purchase channel and signed_out", () => {
  const signedOut = parseAccountSnapshot({ sessionData: {} });
  assert.equal(signedOut.state, "signed_out");

  const ios = parseAccountSnapshot({
    sessionData: { user: { email: "bob@example.com" }, account: { id: "acct-2" } },
    accountsMap: {
      "acct-2": {
        account: { account_id: "acct-2", plan_type: "plus", structure: "personal" },
        entitlement: { has_active_subscription: true, expires_at: "2026-12-25T00:00:00Z" },
        last_active_subscription: { purchase_origin_platform: "chatgpt_mobile_ios", will_renew: true }
      }
    },
    nowMs: Date.parse("2026-12-15T00:00:00Z")
  });
  assert.equal(ios.source, "ios");
  assert.equal(choosePrimaryAction({ account: ios, usage: null }), "ios_blocked");
});

test("parseUsageSnapshot parses 5h, weekly, credits, and reset credits", () => {
  const usage = parseUsageSnapshot({
    accounts: [
      {
        rate_limit: {
          allowed: true,
          limit_reached: false,
          windows: [
            { name: "5-hour", used_percent: 42, left_percent: 58, window_seconds: 18000, resets_at: "2026-12-15T12:00:00Z" },
            { name: "weekly", used_percent: 19, left_percent: 81, window_seconds: 604800, resets_at: "2026-12-20T07:00:00Z" }
          ]
        },
        credits: { has_credits: true, unlimited: false, balance: "140" },
        rate_limit_reset_credits: {
          available_count: 1,
          credits: [{ id: "cr_1", expires_at: "2026-12-28T17:00:00Z" }]
        }
      }
    ]
  });

  assert.equal(usage.available, true);
  assert.equal(usage.window5h.usedPct, 42);
  assert.equal(usage.window5h.leftPct, 58);
  assert.equal(usage.window7d.usedPct, 19);
  assert.equal(usage.credits.balance, 140);
  assert.equal(usage.resetCredits.count, 1);
  assert.equal(usage.resetCredits.nextExpiresAt, "2026-12-28T17:00:00.000Z");
});

test("evaluateDegrade scores higher PoW targets as clean and flags harsh PoW or silent downgrades", () => {
  const cleanNormal = evaluateDegrade({ powDifficulty: "07a120", reqModel: "auto", runModel: "gpt-6" });
  assert.equal(cleanNormal.status, "clean");
  assert.equal(cleanNormal.powHexLen, 5);
  assert.equal(cleanNormal.powValue, 500000);
  assert.equal(cleanNormal.modelMatch, "match");

  const cleanEasy = evaluateDegrade({ powDifficulty: "0fffff", reqModel: "gpt-5", runModel: "gpt-5-2026-10" });
  assert.equal(cleanEasy.status, "clean");
  assert.equal(cleanEasy.powHexLen, 5);
  assert.equal(cleanEasy.modelMatch, "match");

  const cleanFourHex = evaluateDegrade({ powDifficulty: "0x00ffff", reqModel: "gpt-5", runModel: "gpt-5.2" });
  assert.equal(cleanFourHex.status, "clean");
  assert.equal(cleanFourHex.powDifficulty, "00ffff");
  assert.equal(cleanFourHex.powHexLen, 4);
  assert.equal(cleanFourHex.modelMatch, "match");

  const warnPow = evaluateDegrade({ powDifficulty: "000fff", reqModel: "gpt-5", runModel: "gpt-5" });
  assert.equal(warnPow.status, "warn");
  assert.equal(warnPow.powHexLen, 3);
  assert.equal(warnPow.modelMatch, "match");

  const dirtyIp = evaluateDegrade({ powDifficulty: "000032", reqModel: "gpt-5", runModel: "gpt-5" });
  assert.equal(dirtyIp.status, "degraded");
  assert.equal(dirtyIp.powHexLen, 2);
  assert.equal(dirtyIp.powValue, 50);

  const autoDowngraded = evaluateDegrade({ powDifficulty: "07a120", reqModel: "auto", runModel: "gpt-5-mini" });
  assert.equal(autoDowngraded.status, "degraded");
  assert.equal(autoDowngraded.modelMatch, "routed");

  const routed = evaluateDegrade({ powDifficulty: "07a120", reqModel: "gpt-5", runModel: "gpt-5-mini" });
  assert.equal(routed.status, "degraded");
  assert.equal(routed.modelMatch, "routed");

  const explicitMini = evaluateDegrade({ powDifficulty: "07a120", reqModel: "gpt-5-mini", runModel: "gpt-5-mini" });
  assert.equal(explicitMini.status, "clean");
  assert.equal(explicitMini.modelMatch, "match");
});

test("computeBadge follows deterministic priority table", () => {
  const accountOk = { state: "ready", active: true, daysLeft: 20, source: "web", delinquent: false };
  const usageNormal = { available: true, limitReached: false, window5h: { usedPct: 42, leftPct: 58 }, window7d: { usedPct: 10, leftPct: 90 } };
  const degradeClean = { status: "clean" };

  assert.deepEqual(
    computeBadge({ account: accountOk, usage: usageNormal, degrade: degradeClean, locale: "zh-CN" }),
    { text: "58%", color: "#16a34a" }
  );

  // Degraded overrides everything
  assert.deepEqual(
    computeBadge({ account: accountOk, usage: usageNormal, degrade: { status: "degraded" }, locale: "zh-CN" }),
    { text: "降", color: "#dc2626" }
  );

  // Expiring soon overrides normal quota
  assert.deepEqual(
    computeBadge({ account: { ...accountOk, daysLeft: 2 }, usage: usageNormal, degrade: degradeClean, locale: "zh-CN" }),
    { text: "2d", color: "#d97706" }
  );

  // Limit reached overrides expiring
  assert.deepEqual(
    computeBadge({ account: { ...accountOk, daysLeft: 2 }, usage: { ...usageNormal, limitReached: true }, degrade: degradeClean, locale: "en" }),
    { text: "MAX", color: "#dc2626" }
  );
});

test("formatCountdown and normalizeVault behave predictably", () => {
  const now = Date.parse("2026-12-15T10:00:00Z");
  assert.equal(formatCountdown("2026-12-15T12:30:00Z", now, true), "2小时30分");
  assert.equal(formatCountdown("2026-12-15T12:30:00Z", now, false), "2h 30m");

  const vault = normalizeVault({
    folders: [
      { id: "f1", name: "  Work  ", chatIds: ["a", "a", "b", 123] },
      { id: "f2", name: "   " }
    ]
  });
  assert.equal(vault.folders.length, 1);
  assert.deepEqual(vault.folders[0].chatIds, ["a", "b"]);
});

test("isWorkspaceSession detects Team/Business/Enterprise workspace sessions and accepts Personal", () => {
  assert.equal(isWorkspaceSession({ account: { id: "c1cc2213-5a3b-409d-b8f6-82cf4264a638", planType: "team", structure: "workspace" } }), true);
  assert.equal(isWorkspaceSession({ account: { id: "c1cc2213-5a3b-409d-b8f6-82cf4264a638", planType: "enterprise" } }), true);
  assert.equal(isWorkspaceSession({ account: { id: "c37a9365-7397-4cba-a635-adb87ff393f4", planType: "free", structure: "personal" } }), false);
  assert.equal(isWorkspaceSession({ account: { id: "c37a9365-7397-4cba-a635-adb87ff393f4", planType: "plus", structure: "personal" } }), false);
  assert.equal(isWorkspaceSession(null), false);
});

test("findPersonalAccountId locates the active personal UUID alongside a deactivated workspace", () => {
  const accountsMap = {
    "c1cc2213-5a3b-409d-b8f6-82cf4264a638": {
      account: { account_id: "c1cc2213-5a3b-409d-b8f6-82cf4264a638", structure: "workspace", plan_type: "team", is_deactivated: true }
    },
    "c37a9365-7397-4cba-a635-adb87ff393f4": {
      account: { account_id: "c37a9365-7397-4cba-a635-adb87ff393f4", structure: "personal", plan_type: "free", is_deactivated: false }
    },
    default: {
      account: { account_id: "c37a9365-7397-4cba-a635-adb87ff393f4", structure: "personal", plan_type: "free", is_deactivated: false }
    }
  };
  assert.equal(findPersonalAccountId(accountsMap), "c37a9365-7397-4cba-a635-adb87ff393f4");

  assert.equal(findPersonalAccountId({
    "c1cc2213-5a3b-409d-b8f6-82cf4264a638": {
      account: { account_id: "c1cc2213-5a3b-409d-b8f6-82cf4264a638", structure: "workspace", plan_type: "team", is_deactivated: false }
    }
  }), null);
  assert.equal(findPersonalAccountId({
    default: { account: { account_id: "c37a9365-7397-4cba-a635-adb87ff393f4", structure: "personal", is_deactivated: true } }
  }), null);
});
