import test from "node:test";
import assert from "node:assert/strict";
import {
  extractLinearMessages,
  conversationToMarkdown,
  conversationToJson,
  conversationToSvg,
  sanitizeFilename
} from "../lib/exporter.js";

const SAMPLE = {
  title: "Rails Lock / Deadlock Fix?",
  conversation_id: "conv-123",
  current_node: "n3",
  mapping: {
    n0: { parent: null, message: { id: "m0", author: { role: "system" }, content: { parts: ["hidden"] } } },
    n1: { parent: "n0", message: { id: "m1", author: { role: "user" }, content: { parts: ["How to prevent deadlock?"] } } },
    n2: { parent: "n1", message: { id: "m2", author: { role: "assistant" }, metadata: { model_slug: "gpt-5" }, content: { parts: ["Sort primary keys before locking."] } } },
    n3: { parent: "n2", message: { id: "m3", author: { role: "user" }, content: { parts: ["Write a Minitest."] } } }
  }
};

test("extractLinearMessages walks current_node chain and filters system messages", () => {
  const msgs = extractLinearMessages(SAMPLE);
  assert.equal(msgs.length, 3);
  assert.deepEqual(msgs.map((m) => m.role), ["user", "assistant", "user"]);
  assert.equal(msgs[1].model, "gpt-5");
});

test("conversationToMarkdown and JSON serialize cleanly", () => {
  const md = conversationToMarkdown(SAMPLE, { exportedAt: "2026-12-15T00:00:00Z" });
  assert.match(md, /^# Rails Lock \/ Deadlock Fix\?/);
  assert.match(md, /## Assistant \(gpt-5\)/);
  assert.match(md, /Sort primary keys before locking\./);

  const parsed = JSON.parse(conversationToJson(SAMPLE, { exportedAt: "2026-12-15T00:00:00Z" }));
  assert.equal(parsed.message_count, 3);
  assert.equal(parsed.conversation_id, "conv-123");
});

test("conversationToSvg escapes XML and produces valid dimensions", () => {
  const { svg, width, height } = conversationToSvg(SAMPLE);
  assert.equal(width, 820);
  assert.ok(height >= 220);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /Pay2GPT Connect/);
  assert.equal(sanitizeFilename("Rails Lock / Deadlock?"), "Rails-Lock-Deadlock");
});
