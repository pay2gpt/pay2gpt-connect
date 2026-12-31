#!/usr/bin/env node
// Pay2GPT Connect Chrome Web Store API v2 Release CLI.
// Usage:
//   ./scripts/cws.mjs status [--json]
//   ./scripts/cws.mjs upload [zipPath] [--no-build] [--no-test]
//   ./scripts/cws.mjs publish [--staged] [--percent 100] [--skip-review]
//   ./scripts/cws.mjs release [patch|minor|major|X.Y.Z] [--staged] [--percent 100] [--no-git] [--dry-run] [--force]
//   ./scripts/cws.mjs cancel

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import {
  DEFAULTS,
  CwsClient,
  bumpVersion,
  compareSemver,
  extractPublishedVersion,
  extractSubmittedInfo,
  formatStatusSummary,
  parseCliArgs,
  resolveAccessToken
} from "./cws_lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const MANIFEST_PATH = path.join(ROOT, "manifest.json");

const HELP = `Pay2GPT Connect — Chrome Web Store API v2 Release CLI

Commands:
  status [--json]                     Fetch live published & review status
  upload [zipPath] [--no-build] [--no-test]
                                      Test, build, upload ZIP, and wait for processing
  publish [--staged] [--percent N] [--skip-review]
                                      Submit current uploaded draft for review
  release [patch|minor|major|X.Y.Z] [--staged] [--percent N] [--skip-review] [--no-git] [--dry-run] [--force]
                                      End-to-end release: test -> bump -> build -> git tag/push -> upload -> publish
  cancel                              Cancel the currently pending review submission

Auth (auto-resolved in order):
  1. CWS_ACCESS_TOKEN                 Pre-minted OAuth bearer token
  2. CWS_SERVICE_ACCOUNT_JSON / CWS_SERVICE_ACCOUNT_FILE
                                      Google Service Account JSON (signed locally via RS256)
  3. gcloud impersonation (default)   ${DEFAULTS.impersonateServiceAccount} (project: ${DEFAULTS.gcpProject})

Config overrides:
  CWS_PUBLISHER_ID (default: ${DEFAULTS.publisherId})
  CWS_ITEM_ID      (default: ${DEFAULTS.itemId})
`;

function run(cmd, args, { capture = false } = {}) {
  return execFileSync(cmd, args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit"
  });
}

function readManifest() {
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
}

function writeManifestVersion(version) {
  const manifest = readManifest();
  manifest.version = version;
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n");
}

function runChecksAndTests() {
  console.log("==> Running JS syntax checks and unit tests...");
  for (const rel of ["lib/domain.js", "lib/exporter.js", "lib/i18n.js", "background.js", "chatgpt-ui.js", "content.js", "popup.js", "scripts/cws_lib.mjs", "scripts/cws.mjs"]) {
    run(process.execPath, ["--check", rel]);
  }
  const tests = fs
    .readdirSync(path.join(ROOT, "test"))
    .filter((f) => f.endsWith(".test.js"))
    .sort()
    .map((f) => path.join("test", f));
  run(process.execPath, ["--test", ...tests]);
}

function buildPackage() {
  console.log("==> Building Chrome Web Store zip...");
  run(path.join(ROOT, "scripts/build.sh"), []);
  const { version } = readManifest();
  const zipPath = path.join(ROOT, "dist", `pay2gpt-connect-${version}.zip`);
  if (!fs.existsSync(zipPath)) throw new Error(`Expected zip not found: ${zipPath}`);
  return { version, zipPath };
}

function ensureCleanMainBranch() {
  const branch = run("git", ["branch", "--show-current"], { capture: true }).trim();
  if (branch !== "main") {
    throw new Error(`Refusing to tag/push from branch "${branch}" (switch to "main" or pass --no-git)`);
  }
  const dirty = run("git", ["status", "--porcelain"], { capture: true }).trim();
  if (dirty) {
    throw new Error("Working tree has uncommitted changes (commit/stash first or pass --no-git)");
  }
}

async function makeClient() {
  const token = await resolveAccessToken();
  return new CwsClient({
    publisherId: process.env.CWS_PUBLISHER_ID || DEFAULTS.publisherId,
    itemId: process.env.CWS_ITEM_ID || DEFAULTS.itemId,
    token
  });
}

async function cmdStatus(flags) {
  const client = await makeClient();
  const status = await client.fetchStatus();
  if (flags.json) {
    console.log(JSON.stringify(status, null, 2));
  } else {
    console.log(formatStatusSummary(status));
  }
}

async function cmdUpload(args, flags) {
  if (!flags.noTest) runChecksAndTests();
  let zipPath = args[0] ? path.resolve(args[0]) : null;
  if (!zipPath) {
    if (!flags.noBuild) {
      zipPath = buildPackage().zipPath;
    } else {
      const { version } = readManifest();
      zipPath = path.join(ROOT, "dist", `pay2gpt-connect-${version}.zip`);
    }
  }
  if (!fs.existsSync(zipPath)) throw new Error(`ZIP file not found: ${zipPath}`);

  const client = await makeClient();
  console.log(`==> Uploading ${path.relative(ROOT, zipPath)} (${fs.statSync(zipPath).size} bytes)...`);
  const res = await client.uploadZip(fs.readFileSync(zipPath));
  console.log(`Upload response: crxVersion=${res.crxVersion || "?"} state=${res.uploadState || "?"}`);
  if (res.uploadState && res.uploadState !== "SUCCEEDED") {
    console.log("==> Waiting for async upload processing...");
    const done = await client.waitForUpload({ initialState: res.uploadState });
    console.log(`Upload processing finished: ${done.lastAsyncUploadState || done.uploadState}`);
  }
}

async function cmdPublish(flags) {
  const client = await makeClient();
  console.log(`==> Submitting for review (${flags.staged ? "STAGED_PUBLISH" : "DEFAULT_PUBLISH"}${flags.percent != null ? `, ${flags.percent}%` : ""})...`);
  const res = await client.publish({
    staged: flags.staged,
    percent: flags.percent,
    skipReview: flags.skipReview
  });
  console.log(JSON.stringify(res, null, 2));
  const status = await client.fetchStatus();
  console.log("\n" + formatStatusSummary(status));
}

async function cmdCancel() {
  const client = await makeClient();
  console.log("==> Canceling pending submission...");
  const res = await client.cancelSubmission();
  console.log(JSON.stringify(res, null, 2));
}

async function cmdRelease(args, flags) {
  const bumpSpec = args[0] || null;
  const currentVersion = readManifest().version;
  const targetVersion = bumpSpec ? bumpVersion(currentVersion, bumpSpec) : currentVersion;
  const willBump = targetVersion !== currentVersion;

  if (!flags.noGit && !flags.dryRun) ensureCleanMainBranch();

  const client = await makeClient();
  const before = await client.fetchStatus();
  console.log("==> Current Chrome Web Store status:");
  console.log(formatStatusSummary(before));

  const publishedVer = extractPublishedVersion(before);
  const submitted = extractSubmittedInfo(before);

  if (!flags.force) {
    if (submitted?.state === "PENDING_REVIEW") {
      throw new Error(
        `Item already has a PENDING_REVIEW submission (${submitted.crxVersion || "?"}). Run "./scripts/cws.mjs cancel" first or pass --force.`
      );
    }
    if (publishedVer && compareSemver(targetVersion, publishedVer) <= 0) {
      throw new Error(
        `Target version ${targetVersion} is not newer than published version ${publishedVer}. Pass "patch" (e.g. ./scripts/cws.mjs release patch) or --force.`
      );
    }
  }

  if (flags.dryRun) {
    console.log("\n[dry-run] Release plan:");
    console.log(`  Version: ${currentVersion}${willBump ? ` -> ${targetVersion}` : " (unchanged)"}`);
    console.log(`  Git:     ${flags.noGit ? "skip" : `commit (if bumped), tag v${targetVersion}, push origin main + tag`}`);
    console.log(`  Upload:  dist/pay2gpt-connect-${targetVersion}.zip`);
    console.log(`  Publish: ${flags.staged ? "STAGED_PUBLISH" : "DEFAULT_PUBLISH"}${flags.percent != null ? ` (${flags.percent}%)` : ""}`);
    if (!flags.noTest) runChecksAndTests();
    return;
  }

  if (willBump) {
    console.log(`==> Bumping manifest.json version: ${currentVersion} -> ${targetVersion}`);
    writeManifestVersion(targetVersion);
  }

  try {
    if (!flags.noTest) runChecksAndTests();
    const { zipPath } = buildPackage();

    if (!flags.noGit) {
      if (willBump) {
        run("git", ["add", "manifest.json"]);
        run("git", ["commit", "-m", `chore(release): bump version to v${targetVersion}`]);
      }
      const existingTag = run("git", ["tag", "-l", `v${targetVersion}`], { capture: true }).trim();
      if (!existingTag) {
        run("git", ["tag", `v${targetVersion}`]);
      }
      run("git", ["push", "origin", "main", `v${targetVersion}`]);
    }

    console.log(`==> Uploading ${path.relative(ROOT, zipPath)}...`);
    const uploadRes = await client.uploadZip(fs.readFileSync(zipPath));
    console.log(`Upload response: crxVersion=${uploadRes.crxVersion || "?"} state=${uploadRes.uploadState || "?"}`);
    if (uploadRes.uploadState && uploadRes.uploadState !== "SUCCEEDED") {
      console.log("==> Waiting for async upload processing...");
      await client.waitForUpload({ initialState: uploadRes.uploadState });
    }

    console.log(`==> Submitting v${targetVersion} for Chrome Web Store review...`);
    const pubRes = await client.publish({
      staged: flags.staged,
      percent: flags.percent,
      skipReview: flags.skipReview
    });
    console.log(`Publish response: state=${pubRes.state || "?"}`);

    const after = await client.fetchStatus();
    console.log("\n==> Updated Chrome Web Store status:");
    console.log(formatStatusSummary(after));
  } catch (err) {
    if (willBump && !flags.noGit) {
      console.error(`Release failed after bumping version to ${targetVersion}. Check git status before retrying.`);
    }
    throw err;
  }
}

async function main() {
  const { command, args, flags } = parseCliArgs(process.argv.slice(2));
  if (flags.help || command === "help") {
    console.log(HELP);
    return;
  }

  switch (command) {
    case "status":
      await cmdStatus(flags);
      break;
    case "upload":
      await cmdUpload(args, flags);
      break;
    case "publish":
      await cmdPublish(flags);
      break;
    case "release":
      await cmdRelease(args, flags);
      break;
    case "cancel":
      await cmdCancel();
      break;
    default:
      console.error(`Unknown command: ${command}\n`);
      console.log(HELP);
      process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exitCode = 1;
});
