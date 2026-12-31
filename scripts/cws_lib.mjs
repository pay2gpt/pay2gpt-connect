// Chrome Web Store API v2 client, auth resolvers, version helpers, and CLI arg parser.
// Zero external dependencies (pure Node.js >= 20 built-ins). Never ships inside dist/store.

import crypto from "node:crypto";
import fs from "node:fs";
import { execFileSync } from "node:child_process";

export const DEFAULTS = Object.freeze({
  publisherId: "0d57a06e-25f8-42fb-ac34-4e2632aa6f87",
  itemId: "aghmjckmichlalkaaaakkcljdmilhmdj",
  impersonateServiceAccount: "cws-publisher@bytecozy-ci-2026.iam.gserviceaccount.com",
  gcpProject: "bytecozy-ci-2026",
  scope: "https://www.googleapis.com/auth/chromewebstore",
  apiBase: "https://chromewebstore.googleapis.com"
});

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;

export function parseSemver(version) {
  const m = String(version || "").trim().match(SEMVER_RE);
  if (!m) throw new Error(`Invalid semver version: ${JSON.stringify(version)}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

export function bumpVersion(current, spec) {
  if (!spec) return current;
  const [maj, min, pat] = parseSemver(current);
  switch (spec) {
    case "patch":
      return `${maj}.${min}.${pat + 1}`;
    case "minor":
      return `${maj}.${min + 1}.0`;
    case "major":
      return `${maj + 1}.0.0`;
    default:
      parseSemver(spec);
      return spec;
  }
}

export function parseCliArgs(argv) {
  const positional = [];
  const flags = {
    json: false,
    staged: false,
    skipReview: false,
    dryRun: false,
    noBuild: false,
    noTest: false,
    noGit: false,
    force: false,
    help: false,
    percent: null
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") flags.help = true;
    else if (arg === "--json") flags.json = true;
    else if (arg === "--staged") flags.staged = true;
    else if (arg === "--skip-review") flags.skipReview = true;
    else if (arg === "--dry-run") flags.dryRun = true;
    else if (arg === "--no-build") flags.noBuild = true;
    else if (arg === "--no-test") flags.noTest = true;
    else if (arg === "--no-git") flags.noGit = true;
    else if (arg === "--force") flags.force = true;
    else if (arg === "--percent") {
      const next = argv[++i];
      const n = Number(next);
      if (!Number.isInteger(n) || n < 1 || n > 100) {
        throw new Error(`--percent must be an integer between 1 and 100 (got ${JSON.stringify(next)})`);
      }
      flags.percent = n;
    } else if (arg.startsWith("--percent=")) {
      const val = arg.slice("--percent=".length);
      const n = Number(val);
      if (!Number.isInteger(n) || n < 1 || n > 100) {
        throw new Error(`--percent must be an integer between 1 and 100 (got ${JSON.stringify(val)})`);
      }
      flags.percent = n;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown flag: ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  return { command: positional[0] || "help", args: positional.slice(1), flags };
}

function base64Url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

// Signs an OAuth 2.0 JWT assertion for a Google Service Account JSON using Node's built-in crypto.
export function createServiceAccountJwt(sa, { scope = DEFAULTS.scope, nowSec = Math.floor(Date.now() / 1000) } = {}) {
  if (!sa?.client_email || !sa?.private_key) {
    throw new Error("Service account JSON must contain client_email and private_key");
  }
  const tokenUri = sa.token_uri || "https://oauth2.googleapis.com/token";
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope,
      aud: tokenUri,
      iat: nowSec,
      exp: nowSec + 3600
    })
  );
  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = base64Url(signer.sign(sa.private_key));
  return `${signingInput}.${signature}`;
}

export async function exchangeServiceAccountToken(sa, { scope = DEFAULTS.scope, fetchImpl = fetch } = {}) {
  const tokenUri = sa.token_uri || "https://oauth2.googleapis.com/token";
  const assertion = createServiceAccountJwt(sa, { scope });
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion
  });
  const res = await fetchImpl(tokenUri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString()
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(`OAuth token exchange failed (HTTP ${res.status}): ${data.error_description || data.error || "unknown error"}`);
  }
  return data.access_token;
}

export async function resolveAccessToken({
  env = process.env,
  fetchImpl = fetch,
  execFileSyncImpl = execFileSync,
  readFileSyncImpl = fs.readFileSync
} = {}) {
  if (env.CWS_ACCESS_TOKEN?.trim()) {
    return env.CWS_ACCESS_TOKEN.trim();
  }

  const scope = env.CWS_SCOPE?.trim() || DEFAULTS.scope;
  if (env.CWS_SERVICE_ACCOUNT_JSON?.trim()) {
    const sa = JSON.parse(env.CWS_SERVICE_ACCOUNT_JSON);
    return exchangeServiceAccountToken(sa, { scope, fetchImpl });
  }

  if (env.CWS_SERVICE_ACCOUNT_FILE?.trim()) {
    const sa = JSON.parse(readFileSyncImpl(env.CWS_SERVICE_ACCOUNT_FILE.trim(), "utf8"));
    return exchangeServiceAccountToken(sa, { scope, fetchImpl });
  }

  const saEmail = env.CWS_IMPERSONATE_SA?.trim() || DEFAULTS.impersonateServiceAccount;
  const project = env.CWS_GCP_PROJECT?.trim() || DEFAULTS.gcpProject;
  const token = execFileSyncImpl(
    "gcloud",
    [
      "auth",
      "print-access-token",
      `--project=${project}`,
      `--impersonate-service-account=${saEmail}`,
      `--scopes=${scope}`,
      "--quiet"
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
  ).trim();

  if (!token) throw new Error("gcloud returned an empty access token");
  return token;
}

export class CwsClient {
  constructor({
    publisherId = DEFAULTS.publisherId,
    itemId = DEFAULTS.itemId,
    apiBase = DEFAULTS.apiBase,
    token,
    fetchImpl = fetch
  }) {
    if (!token) throw new Error("CwsClient requires an access token");
    this.publisherId = publisherId;
    this.itemId = itemId;
    this.apiBase = apiBase.replace(/\/+$/, "");
    this.token = token;
    this.fetchImpl = fetchImpl;
  }

  get itemPath() {
    return `publishers/${encodeURIComponent(this.publisherId)}/items/${encodeURIComponent(this.itemId)}`;
  }

  async request(url, { method = "GET", headers = {}, body } = {}) {
    const res = await this.fetchImpl(url, {
      method,
      headers: {
        authorization: `Bearer ${this.token}`,
        ...headers
      },
      body
    });
    const text = await res.text();
    let data = {};
    if (text.trim()) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { raw: text };
      }
    }
    if (!res.ok) {
      const msg = data?.error?.message || data?.message || text.slice(0, 300) || `HTTP ${res.status}`;
      const err = new Error(`CWS API ${method} ${url} failed (HTTP ${res.status}): ${msg}`);
      err.httpStatus = res.status;
      err.response = data;
      throw err;
    }
    return data;
  }

  fetchStatus() {
    return this.request(`${this.apiBase}/v2/${this.itemPath}:fetchStatus`, { method: "GET" });
  }

  uploadZip(zipBytes) {
    return this.request(`${this.apiBase}/upload/v2/${this.itemPath}:upload`, {
      method: "POST",
      headers: {
        "content-type": "application/zip",
        "x-goog-upload-protocol": "raw"
      },
      body: zipBytes
    });
  }

  publish({ staged = false, percent = null, skipReview = false } = {}) {
    const payload = {
      publishType: staged ? "STAGED_PUBLISH" : "DEFAULT_PUBLISH",
      skipReview: Boolean(skipReview)
    };
    if (percent !== null && percent !== undefined) {
      payload.deployInfos = [{ deployPercentage: percent }];
    }
    return this.request(`${this.apiBase}/v2/${this.itemPath}:publish`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    });
  }

  cancelSubmission() {
    return this.request(`${this.apiBase}/v2/${this.itemPath}:cancelSubmission`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}"
    });
  }

  async waitForUpload({ initialState = "IN_PROGRESS", pollMs = 2000, timeoutMs = 120_000, sleepImpl } = {}) {
    const sleep = sleepImpl || ((ms) => new Promise((r) => setTimeout(r, ms)));
    let state = String(initialState || "");
    if (state === "SUCCEEDED") return { uploadState: "SUCCEEDED" };
    if (state === "FAILED") throw new Error("Upload reported FAILED immediately");

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await sleep(pollMs);
      const status = await this.fetchStatus();
      state = String(status.lastAsyncUploadState || status.uploadState || "");
      if (state === "SUCCEEDED") return status;
      if (state === "FAILED") {
        throw new Error(`Async upload failed: ${JSON.stringify(status)}`);
      }
    }
    throw new Error(`Timed out waiting for CWS upload to finish (last state: ${state || "unknown"})`);
  }
}

export function extractPublishedVersion(status) {
  const rev = status?.publishedItemRevisionStatus;
  if (!rev || typeof rev !== "object") return null;
  if (typeof rev.crxVersion === "string" && rev.crxVersion) return rev.crxVersion;
  const firstChannel = Array.isArray(rev.distributionChannels) ? rev.distributionChannels[0] : null;
  return typeof firstChannel?.crxVersion === "string" ? firstChannel.crxVersion : null;
}

export function extractSubmittedInfo(status) {
  const rev = status?.submittedItemRevisionStatus;
  if (!rev || typeof rev !== "object") return null;
  const firstChannel = Array.isArray(rev.distributionChannels) ? rev.distributionChannels[0] : null;
  return {
    state: rev.state || null,
    crxVersion: rev.crxVersion || firstChannel?.crxVersion || null,
    deployPercentage: firstChannel?.deployPercentage ?? null
  };
}

export function formatStatusSummary(status) {
  const pubRev = status?.publishedItemRevisionStatus || {};
  const pubChannel = Array.isArray(pubRev.distributionChannels) ? pubRev.distributionChannels[0] : null;
  const sub = extractSubmittedInfo(status);
  const lines = [
    `Item:       ${status?.itemId || DEFAULTS.itemId}`,
    `Published:  ${extractPublishedVersion(status) || "—"} (${pubRev.state || "NONE"}${pubChannel?.deployPercentage != null ? `, ${pubChannel.deployPercentage}%` : ""})`
  ];
  if (sub && (sub.state || sub.crxVersion)) {
    lines.push(
      `Submitted:  ${sub.crxVersion || "—"} (${sub.state || "UNKNOWN"}${sub.deployPercentage != null ? `, ${sub.deployPercentage}%` : ""})`
    );
  } else {
    lines.push("Submitted:  none");
  }
  if (status?.lastAsyncUploadState) {
    lines.push(`LastUpload: ${status.lastAsyncUploadState}`);
  }
  if (status?.warned) lines.push("Warning:    item has active warnings");
  if (status?.takenDown) lines.push("Warning:    item is taken down");
  return lines.join("\n");
}
