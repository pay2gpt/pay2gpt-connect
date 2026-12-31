import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  DEFAULTS,
  CwsClient,
  bumpVersion,
  compareSemver,
  createServiceAccountJwt,
  extractPublishedVersion,
  extractSubmittedInfo,
  formatStatusSummary,
  parseCliArgs,
  resolveAccessToken
} from "../scripts/cws_lib.mjs";

test("semver comparison and version bumping handle patch/minor/major and explicit versions", () => {
  assert.equal(bumpVersion("2.0.3", "patch"), "2.0.4");
  assert.equal(bumpVersion("2.0.3", "minor"), "2.1.0");
  assert.equal(bumpVersion("2.0.3", "major"), "3.0.0");
  assert.equal(bumpVersion("2.0.3", "2.0.9"), "2.0.9");
  assert.equal(compareSemver("2.0.3", "2.0.2") > 0, true);
  assert.equal(compareSemver("2.0.3", "2.0.3"), 0);
  assert.throws(() => bumpVersion("2.0.3", "bad-ver"), /Invalid semver/);
});

test("parseCliArgs parses commands, positional args, and flags", () => {
  const parsed = parseCliArgs(["release", "patch", "--staged", "--percent", "25", "--dry-run"]);
  assert.equal(parsed.command, "release");
  assert.deepEqual(parsed.args, ["patch"]);
  assert.equal(parsed.flags.staged, true);
  assert.equal(parsed.flags.percent, 25);
  assert.equal(parsed.flags.dryRun, true);

  assert.throws(() => parseCliArgs(["publish", "--percent", "0"]), /between 1 and 100/);
  assert.throws(() => parseCliArgs(["status", "--nope"]), /Unknown flag/);
});

test("createServiceAccountJwt signs a valid RS256 JWT assertion", () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" });
  const jwt = createServiceAccountJwt(
    { client_email: "cws-publisher@example.iam.gserviceaccount.com", private_key: pem },
    { nowSec: 1_700_000_000 }
  );
  const [h, p, s] = jwt.split(".");
  const payload = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
  assert.equal(payload.iss, "cws-publisher@example.iam.gserviceaccount.com");
  assert.equal(payload.scope, DEFAULTS.scope);
  assert.equal(payload.exp, 1_700_003_600);

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${h}.${p}`);
  assert.equal(verifier.verify(publicKey, Buffer.from(s, "base64url")), true);
});

test("resolveAccessToken prefers CWS_ACCESS_TOKEN and falls back to gcloud impersonation", async () => {
  const direct = await resolveAccessToken({ env: { CWS_ACCESS_TOKEN: "tok-direct" } });
  assert.equal(direct, "tok-direct");

  const calls = [];
  const viaGcloud = await resolveAccessToken({
    env: {},
    execFileSyncImpl: (cmd, args) => {
      calls.push([cmd, args]);
      return "tok-impersonated\n";
    }
  });
  assert.equal(viaGcloud, "tok-impersonated");
  assert.equal(calls[0][0], "gcloud");
  assert.ok(calls[0][1].includes(`--impersonate-service-account=${DEFAULTS.impersonateServiceAccount}`));
});

test("CwsClient calls v2 fetchStatus, upload, poll, publish, and cancel endpoints with Bearer auth", async () => {
  const seen = [];
  let pollCount = 0;
  const mockFetch = async (url, init) => {
    seen.push({ url, method: init.method, headers: init.headers, body: init.body });
    if (url.endsWith(":upload")) {
      return new Response(JSON.stringify({ crxVersion: "2.0.4", uploadState: "IN_PROGRESS" }), { status: 200 });
    }
    if (url.endsWith(":fetchStatus")) {
      pollCount += 1;
      return new Response(
        JSON.stringify({
          itemId: DEFAULTS.itemId,
          lastAsyncUploadState: pollCount >= 2 ? "SUCCEEDED" : "IN_PROGRESS",
          publishedItemRevisionStatus: {
            state: "PUBLISHED",
            distributionChannels: [{ crxVersion: "2.0.3", deployPercentage: 100 }]
          },
          submittedItemRevisionStatus: {
            state: "PENDING_REVIEW",
            distributionChannels: [{ crxVersion: "2.0.4", deployPercentage: 100 }]
          }
        }),
        { status: 200 }
      );
    }
    if (url.endsWith(":publish")) {
      return new Response(JSON.stringify({ state: "PENDING_REVIEW" }), { status: 200 });
    }
    return new Response(JSON.stringify({}), { status: 200 });
  };

  const client = new CwsClient({ token: "test-token", fetchImpl: mockFetch });
  const up = await client.uploadZip(Buffer.from("PK\x03\x04fake"));
  assert.equal(up.uploadState, "IN_PROGRESS");

  const finalStatus = await client.waitForUpload({
    initialState: up.uploadState,
    pollMs: 1,
    sleepImpl: async () => {}
  });
  assert.equal(finalStatus.lastAsyncUploadState, "SUCCEEDED");
  assert.equal(extractPublishedVersion(finalStatus), "2.0.3");
  assert.deepEqual(extractSubmittedInfo(finalStatus), {
    state: "PENDING_REVIEW",
    crxVersion: "2.0.4",
    deployPercentage: 100
  });
  assert.match(formatStatusSummary(finalStatus), /Published:\s+2\.0\.3 \(PUBLISHED, 100%\)/);
  assert.match(formatStatusSummary(finalStatus), /Submitted:\s+2\.0\.4 \(PENDING_REVIEW, 100%\)/);

  const pub = await client.publish({ staged: true, percent: 50 });
  assert.equal(pub.state, "PENDING_REVIEW");
  const pubReq = seen.find((r) => r.url.endsWith(":publish"));
  assert.deepEqual(JSON.parse(pubReq.body), {
    publishType: "STAGED_PUBLISH",
    skipReview: false,
    deployInfos: [{ deployPercentage: 50 }]
  });
  assert.equal(pubReq.headers.authorization, "Bearer test-token");
});
