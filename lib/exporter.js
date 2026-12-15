// Pure ChatGPT conversation tree parser and Markdown / JSON / SVG-long-image serializer.
// Works directly on OpenAI's `/backend-api/conversation/<id>` payload with zero DOM fragility.

export function extractLinearMessages(conversation) {
  if (!conversation || typeof conversation !== "object") return [];
  const mapping = conversation.mapping;
  if (!mapping || typeof mapping !== "object") return [];

  const chain = [];
  let cursor = conversation.current_node;
  const seen = new Set();

  while (cursor && mapping[cursor] && !seen.has(cursor)) {
    seen.add(cursor);
    const node = mapping[cursor];
    if (node.message) chain.push(node.message);
    cursor = node.parent;
  }
  chain.reverse();

  const messages = [];
  for (const msg of chain) {
    const role = msg?.author?.role;
    if (role !== "user" && role !== "assistant") continue;
    if (msg?.metadata?.is_visually_hidden_from_conversation) continue;
    const text = serializeContent(msg.content);
    if (!text) continue;
    messages.push({
      id: msg.id || "",
      role,
      model: msg?.metadata?.model_slug || null,
      createdAt: typeof msg.create_time === "number" ? new Date(msg.create_time * 1000).toISOString() : null,
      text
    });
  }
  return messages;
}

function serializeContent(content) {
  if (!content || typeof content !== "object") return "";
  if (Array.isArray(content.parts)) {
    return content.parts
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object") {
          if (typeof part.text === "string") return part.text;
          if (part.content_type === "image_asset_pointer") return "[Image]";
        }
        return "";
      })
      .filter(Boolean)
      .join("\n\n")
      .trim();
  }
  if (typeof content.text === "string") return content.text.trim();
  return "";
}

export function sanitizeFilename(title, fallback = "chatgpt-conversation") {
  const base = String(title || "")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
  return base || fallback;
}

export function conversationToMarkdown(conversation, { exportedAt = new Date().toISOString() } = {}) {
  const title = (typeof conversation?.title === "string" && conversation.title.trim()) || "ChatGPT Conversation";
  const messages = extractLinearMessages(conversation);
  const lines = [
    `# ${title}`,
    "",
    `> Exported locally by Pay2GPT Connect · ${exportedAt.slice(0, 10)}`,
    ""
  ];

  for (const msg of messages) {
    const heading = msg.role === "user" ? "## User" : `## Assistant${msg.model ? ` (${msg.model})` : ""}`;
    lines.push(heading, "", msg.text, "", "---", "");
  }
  return lines.join("\n").trimEnd() + "\n";
}

export function conversationToJson(conversation, { exportedAt = new Date().toISOString() } = {}) {
  const title = (typeof conversation?.title === "string" && conversation.title.trim()) || "ChatGPT Conversation";
  const messages = extractLinearMessages(conversation);
  return JSON.stringify({
    title,
    conversation_id: conversation?.conversation_id || null,
    exported_at: exportedAt,
    message_count: messages.length,
    messages
  }, null, 2);
}

// Wraps lines into an SVG card layout that the browser renders to PNG via canvas (100% local, zero external libs).
export function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wrapText(text, maxChars) {
  const out = [];
  for (const rawLine of String(text).split("\n")) {
    if (!rawLine) {
      out.push("");
      continue;
    }
    let current = "";
    let width = 0;
    for (const ch of rawLine) {
      const w = /[\u2e80-\uffff]/.test(ch) ? 1.85 : 1;
      if (width + w > maxChars && current) {
        out.push(current);
        current = ch;
        width = w;
      } else {
        current += ch;
        width += w;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

export function conversationToSvg(conversation, { width = 820, maxMessages = 40 } = {}) {
  const title = (typeof conversation?.title === "string" && conversation.title.trim()) || "ChatGPT Conversation";
  const messages = extractLinearMessages(conversation).slice(0, maxMessages);
  const pad = 28;
  const lineHeight = 22;
  const blocks = [];
  let y = 84;

  for (const msg of messages) {
    const wrapped = wrapText(msg.text.slice(0, 2200), 66);
    const boxHeight = 36 + wrapped.length * lineHeight + 16;
    blocks.push({ msg, wrapped, y, boxHeight });
    y += boxHeight + 14;
  }

  const totalHeight = Math.max(220, y + 36);
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${totalHeight}" viewBox="0 0 ${width} ${totalHeight}">`,
    `<rect width="100%" height="100%" fill="#fafafa"/>`,
    `<rect x="0" y="0" width="${width}" height="64" fill="#ffffff"/>`,
    `<line x1="0" y1="64" x2="${width}" y2="64" stroke="#e4e4e7" stroke-width="1"/>`,
    `<text x="${pad}" y="38" font-family="-apple-system,BlinkMacSystemFont,PingFang SC,Segoe UI,sans-serif" font-size="18" font-weight="700" fill="#09090b">${escapeXml(title.slice(0, 56))}</text>`,
    `<text x="${width - pad}" y="38" text-anchor="end" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="11" fill="#71717a">Pay2GPT Connect · Local Export</text>`
  ];

  for (const b of blocks) {
    const isUser = b.msg.role === "user";
    const fill = isUser ? "#f4f4f5" : "#ffffff";
    const stroke = isUser ? "#d4d4d8" : "#e4e4e7";
    const label = isUser ? "USER" : `CHATGPT${b.msg.model ? ` · ${b.msg.model}` : ""}`;
    const labelColor = isUser ? "#2b7de0" : "#10a37f";
    parts.push(
      `<rect x="${pad}" y="${b.y}" width="${width - pad * 2}" height="${b.boxHeight}" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`,
      `<text x="${pad + 16}" y="${b.y + 23}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="11" font-weight="700" fill="${labelColor}">${escapeXml(label)}</text>`
    );
    b.wrapped.forEach((line, idx) => {
      const ly = b.y + 46 + idx * lineHeight;
      parts.push(`<text x="${pad + 16}" y="${ly}" font-family="-apple-system,BlinkMacSystemFont,PingFang SC,Segoe UI,sans-serif" font-size="13.5" fill="#18181b">${escapeXml(line)}</text>`);
    });
  }

  parts.push(`</svg>`);
  return { svg: parts.join(""), width, height: totalHeight };
}
