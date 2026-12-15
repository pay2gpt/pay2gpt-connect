import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

const WARNING_PERMISSIONS = new Set([
  "tabs",
  "cookies",
  "notifications",
  "downloads",
  "history",
  "bookmarks",
  "webNavigation",
  "<all_urls>"
]);

test("manifest v2 uses zero new warning permissions and declares all v2 files", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.match(manifest.version, /^2\.0\.\d+$/);
  assert.ok(manifest.short_name.length <= 12, `short_name exceeds 12 chars: ${manifest.short_name.length}`);

  for (const perm of manifest.permissions) {
    assert.equal(WARNING_PERMISSIONS.has(perm), false, `Disallowed warning permission found: ${perm}`);
  }
  assert.deepEqual(manifest.host_permissions, [
    "https://chatgpt.com/*",
    "https://pay2gpt.com/*",
    "https://ru.pay2gpt.com/*"
  ]);

  const scripts = manifest.content_scripts.flatMap((cs) => cs.js);
  assert.ok(scripts.includes("content.js"));
  assert.ok(scripts.includes("chatgpt-probe.js"));
  assert.ok(scripts.includes("chatgpt-ui.js"));
  for (const rel of ["background.js", "popup.html", "popup.css", "popup.js", ...scripts]) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing file referenced by manifest: ${rel}`);
  }
});

test("all 15 locale files parse cleanly and include required manifest keys", () => {
  const localesDir = path.join(ROOT, "_locales");
  const locales = fs.readdirSync(localesDir).filter((d) => fs.statSync(path.join(localesDir, d)).isDirectory());
  assert.equal(locales.length, 15);

  const en = JSON.parse(fs.readFileSync(path.join(localesDir, "en", "messages.json"), "utf8"));
  const enKeys = Object.keys(en);

  for (const loc of locales) {
    const file = path.join(localesDir, loc, "messages.json");
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const key of enKeys) {
      assert.ok(data[key] && typeof data[key].message === "string" && data[key].message.length > 0,
        `Missing or empty key "${key}" in locale "${loc}"`);
    }

    const nameMsg = data.name.message;
    const descMsg = data.description.message;
    assert.ok([...nameMsg].length <= 45 && nameMsg.length <= 45,
      `Locale "${loc}" name exceeds 45-char CWS target (${nameMsg.length}): ${nameMsg}`);
    assert.ok([...descMsg].length <= 132 && descMsg.length <= 132,
      `Locale "${loc}" description exceeds 132-char CWS hard limit (${descMsg.length}): ${descMsg}`);
    assert.equal(/[\r\n<>]/.test(nameMsg) || /[\r\n<>]/.test(descMsg), false,
      `Locale "${loc}" name/description must be single-line plain text`);
  }
});

test("popup.html i18n attributes all exist in en and zh_CN", () => {
  const html = fs.readFileSync(path.join(ROOT, "popup.html"), "utf8");
  const en = JSON.parse(fs.readFileSync(path.join(ROOT, "_locales/en/messages.json"), "utf8"));
  const zh = JSON.parse(fs.readFileSync(path.join(ROOT, "_locales/zh_CN/messages.json"), "utf8"));

  const keys = Array.from(html.matchAll(/data-i18n="([^"]+)"/g), (m) => m[1]);
  assert.ok(keys.length > 0);
  for (const key of keys) {
    assert.ok(en[key]?.message, `popup.html key "${key}" missing in en`);
    assert.ok(zh[key]?.message, `popup.html key "${key}" missing in zh_CN`);
  }
});

test("content scripts on chatgpt.com contain no ES module import/export syntax", () => {
  for (const file of ["chatgpt-probe.js", "chatgpt-ui.js", "content.js"]) {
    const src = fs.readFileSync(path.join(ROOT, file), "utf8");
    assert.equal(/^\s*(import|export)\s/m.test(src), false, `${file} must be a classic script without top-level import/export`);
  }
});
