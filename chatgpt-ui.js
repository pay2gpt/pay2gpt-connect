(() => {
  "use strict";

  if (window.__p2gUiInstalled) return;
  window.__p2gUiInstalled = true;

  // ============================================================================
  // 1. Constants, Theme Palette & Bilingual Copy
  // ============================================================================

  const DEFAULT_SETTINGS = Object.freeze({
    hudVisible: true,
    vaultVisible: true,
    queueEnabled: true,
    badgeMode: "smart"
  });

  const FOLDER_COLORS = ["#2b7de0", "#10a37f", "#16a34a", "#d97706", "#dc2626"];

  const IS_ZH = (() => {
    try {
      const lang =
        (typeof chrome !== "undefined" && chrome.i18n && chrome.i18n.getUILanguage && chrome.i18n.getUILanguage()) ||
        navigator.language ||
        "en";
      return String(lang).toLowerCase().startsWith("zh");
    } catch {
      return false;
    }
  })();

  const T = IS_ZH
    ? {
        ipClean: "IP 纯净",
        ipWarn: "疑似风控",
        ipDegraded: "IP 降智",
        ipUnknown: "检测中",
        match: "MATCH",
        routed: "ROUTED",
        vault: "文件夹",
        exportBtn: "导出",
        queue: "排队",
        collapse: "收起 HUD",
        expand: "展开 Pay2GPT HUD",
        dragHint: "拖动位置",
        tipPow: "PoW 难度",
        tipReq: "请求模型",
        tipRun: "实际模型",
        tipReset: "重置倒计时",
        tipPending: "发送一条消息后自动检测",
        expMd: "Markdown (.md)",
        expJson: "JSON (.json)",
        expPng: "PNG 长图 (.png)",
        vaultTitle: "本地文件夹 & 批量管理",
        refresh: "刷新",
        close: "关闭",
        all: "全部",
        uncategorized: "未分类",
        newFolder: "+ 新建",
        folderPlaceholder: "文件夹名称",
        create: "创建",
        cancel: "取消",
        rename: "重命名",
        deleteFolder: "删除文件夹",
        confirmDeleteFolder: "确认删文件夹?",
        searchPlaceholder: "搜索对话标题...",
        selectAll: "全选",
        selectedCount: (n) => `已选 ${n} 项`,
        bulkArchive: "批量归档",
        confirmArchive: (n) => `确认归档 ${n} 项?`,
        bulkDelete: "批量删除",
        confirmDelete: (n) => `确认删除 ${n} 项?`,
        currentChat: "当前对话",
        assignFolder: "移入文件夹",
        noFolder: "未分类",
        loadMore: "加载更多对话",
        loadingChats: "正在读取对话列表...",
        emptyChats: "暂无匹配的对话",
        authError: "请先登录 ChatGPT 账号",
        fetchError: "读取失败，请点击刷新重试",
        queueTitle: "排队发送",
        queueIdle: "就绪",
        queueRunning: "生成中",
        queuePaused: "已暂停",
        queuePlaceholder: "输入提示词，Enter 排入队列（Shift+Enter 换行）",
        enqueue: "排入队列",
        pause: "暂停",
        resume: "继续",
        clear: "清空",
        queueEmpty: "队列为空，可在下方提前排队多条提问",
        toastExported: (fmt) => `已导出 ${fmt.toUpperCase()}`,
        toastExportEmpty: "当前页面未找到可导出的对话内容",
        toastExportFail: "导出失败，请稍后重试",
        toastArchived: (ok, total) => `已归档 ${ok}/${total} 条对话`,
        toastDeleted: (ok, total) => `已删除 ${ok}/${total} 条对话`,
        toastClipSent: "已自动填入剪藏内容并发送",
        toastClipNoBox: "未找到输入框，剪藏内容未能自动发送",
        toastQueueNoBox: "未找到输入框，队列已暂停",
        toastFolderDeleted: "已删除本地文件夹（原对话保留）",
        toastMoved: "已更新对话分组",
        creditsLabel: "CR",
        unlimited: "无限",
        working: "处理中...",
        wsPromptTitle: "Pay2GPT · 当前在工作区",
        wsPromptBodyAuto: "无需换邮箱。切回 Personal（个人空间）后会自动继续连接订单。",
        wsPromptBodyManual: "无需换邮箱。切回 Personal（个人空间）后再点击获取 Session。",
        wsPromptSwitchBtn: "一键切回 Personal 个人空间",
        wsPromptSwitching: "正在切回 Personal…",
        wsPromptFallback: "也可以直接点击页面左下角菜单手动切回 Personal。"
      }
    : {
        ipClean: "Clean IP",
        ipWarn: "Risky IP",
        ipDegraded: "Degraded",
        ipUnknown: "Probing",
        match: "MATCH",
        routed: "ROUTED",
        vault: "Vault",
        exportBtn: "Export",
        queue: "Queue",
        collapse: "Collapse HUD",
        expand: "Expand Pay2GPT HUD",
        dragHint: "Drag to move",
        tipPow: "PoW Difficulty",
        tipReq: "Req Model",
        tipRun: "Run Model",
        tipReset: "Resets in",
        tipPending: "Send a message to probe PoW & model",
        expMd: "Markdown (.md)",
        expJson: "JSON (.json)",
        expPng: "Long Image (.png)",
        vaultTitle: "Local Folder Vault",
        refresh: "Refresh",
        close: "Close",
        all: "All",
        uncategorized: "Uncategorized",
        newFolder: "+ Folder",
        folderPlaceholder: "Folder name",
        create: "Create",
        cancel: "Cancel",
        rename: "Rename",
        deleteFolder: "Delete folder",
        confirmDeleteFolder: "Confirm delete?",
        searchPlaceholder: "Search conversation titles...",
        selectAll: "Select all",
        selectedCount: (n) => `${n} selected`,
        bulkArchive: "Archive",
        confirmArchive: (n) => `Confirm archive ${n}?`,
        bulkDelete: "Delete",
        confirmDelete: (n) => `Confirm delete ${n}?`,
        currentChat: "Current chat",
        assignFolder: "Folder",
        noFolder: "Uncategorized",
        loadMore: "Load more",
        loadingChats: "Loading conversations...",
        emptyChats: "No matching conversations",
        authError: "Please sign in to ChatGPT first",
        fetchError: "Failed to load. Click Refresh to retry.",
        queueTitle: "Prompt Queue",
        queueIdle: "Idle",
        queueRunning: "Generating",
        queuePaused: "Paused",
        queuePlaceholder: "Type a prompt, press Enter to enqueue (Shift+Enter newline)",
        enqueue: "Enqueue",
        pause: "Pause",
        resume: "Resume",
        clear: "Clear",
        queueEmpty: "Queue is empty. Add follow-up prompts below.",
        toastExported: (fmt) => `Exported ${fmt.toUpperCase()}`,
        toastExportEmpty: "No conversation messages found to export",
        toastExportFail: "Export failed. Please try again.",
        toastArchived: (ok, total) => `Archived ${ok}/${total} chats`,
        toastDeleted: (ok, total) => `Deleted ${ok}/${total} chats`,
        toastClipSent: "Clipped prompt auto-filled & sent",
        toastClipNoBox: "Composer not found for clipped prompt",
        toastQueueNoBox: "Composer not found; queue paused",
        toastFolderDeleted: "Local folder deleted (chats kept)",
        toastMoved: "Folder updated",
        creditsLabel: "CR",
        unlimited: "∞",
        working: "Working...",
        wsPromptTitle: "Pay2GPT · Workspace active",
        wsPromptBodyAuto: "No need to change emails. Switch back to Personal space and connection will resume automatically.",
        wsPromptBodyManual: "No need to change emails. Switch back to Personal space, then get your Session again.",
        wsPromptSwitchBtn: "Switch to Personal space",
        wsPromptSwitching: "Switching to Personal…",
        wsPromptFallback: "You can also switch manually via the bottom-left workspace menu."
      };

  // ============================================================================
  // 2. Pure Domain & Exporter Helpers (Self-Contained, Zero Imports)
  // ============================================================================

  const LIGHTWEIGHT_MODEL_RE = /(?:^|[-_])(mini|nano|free)(?:$|[-_])/;

  function evaluateDegrade({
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
      const m = diff.match(/^0*/);
      powZeros = m ? m[0].length : 0;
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
        modelMatch = LIGHTWEIGHT_MODEL_RE.test(run) ? "routed" : "match";
      } else {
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

  function formatCountdown(iso, nowMs = Date.now(), isZh = IS_ZH) {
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

  function normalizeVault(raw) {
    const folders = Array.isArray(raw && raw.folders)
      ? raw.folders
          .filter((f) => f && typeof f.id === "string" && typeof f.name === "string" && f.name.trim())
          .map((f) => ({
            id: f.id,
            name: f.name.trim().slice(0, 40),
            color: typeof f.color === "string" ? f.color : "#2b7de0",
            chatIds: Array.from(new Set(Array.isArray(f.chatIds) ? f.chatIds.filter((id) => typeof id === "string") : []))
          }))
      : [];
    const chatMeta = raw && raw.chatMeta && typeof raw.chatMeta === "object" ? raw.chatMeta : {};
    return { folders, chatMeta };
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

  function extractLinearMessages(conversation) {
    if (!conversation || typeof conversation !== "object") return [];
    if (Array.isArray(conversation.__linearMessages)) return conversation.__linearMessages;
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
      const role = msg && msg.author && msg.author.role;
      if (role !== "user" && role !== "assistant") continue;
      if (msg && msg.metadata && msg.metadata.is_visually_hidden_from_conversation) continue;
      const text = serializeContent(msg.content);
      if (!text) continue;
      messages.push({
        id: msg.id || "",
        role,
        model: (msg.metadata && msg.metadata.model_slug) || null,
        createdAt: typeof msg.create_time === "number" ? new Date(msg.create_time * 1000).toISOString() : null,
        text
      });
    }
    return messages;
  }

  function sanitizeFilename(title, fallback = "chatgpt-conversation") {
    const base = String(title || "")
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 64);
    return base || fallback;
  }

  function conversationToMarkdown(conversation) {
    const exportedAt = new Date().toISOString();
    const title = (typeof (conversation && conversation.title) === "string" && conversation.title.trim()) || "ChatGPT Conversation";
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

  function conversationToJson(conversation) {
    const exportedAt = new Date().toISOString();
    const title = (typeof (conversation && conversation.title) === "string" && conversation.title.trim()) || "ChatGPT Conversation";
    const messages = extractLinearMessages(conversation);
    return JSON.stringify(
      {
        title,
        conversation_id: (conversation && conversation.conversation_id) || null,
        exported_at: exportedAt,
        message_count: messages.length,
        messages
      },
      null,
      2
    );
  }

  function escapeXml(str) {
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

  function conversationToSvg(conversation, { width = 820, maxMessages = 40, maxHeight = 14000 } = {}) {
    const title = (typeof (conversation && conversation.title) === "string" && conversation.title.trim()) || "ChatGPT Conversation";
    const allMessages = extractLinearMessages(conversation);
    const messages = allMessages.slice(0, maxMessages);
    const pad = 28;
    const lineHeight = 22;
    const blocks = [];
    let y = 84;
    let truncated = allMessages.length > maxMessages;

    for (const msg of messages) {
      const wrapped = wrapText(msg.text.slice(0, 2200), 66);
      const boxHeight = 36 + wrapped.length * lineHeight + 16;
      if (y + boxHeight + 60 > maxHeight && blocks.length > 0) {
        truncated = true;
        break;
      }
      blocks.push({ msg, wrapped, y, boxHeight });
      y += boxHeight + 14;
    }

    const footerHeight = truncated ? 44 : 28;
    const totalHeight = Math.max(220, y + footerHeight);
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
        parts.push(
          `<text x="${pad + 16}" y="${ly}" font-family="-apple-system,BlinkMacSystemFont,PingFang SC,Segoe UI,sans-serif" font-size="13.5" fill="#18181b">${escapeXml(line)}</text>`
        );
      });
    }

    if (truncated) {
      parts.push(
        `<text x="${width / 2}" y="${totalHeight - 16}" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,PingFang SC,Segoe UI,sans-serif" font-size="12" fill="#71717a">... additional messages truncated for PNG size limit (export Markdown for full chat) ...</text>`
      );
    }

    parts.push(`</svg>`);
    return { svg: parts.join(""), width, height: totalHeight };
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatRelativeTime(ts) {
    if (!ts) return "";
    const ms = typeof ts === "number" ? (ts > 1e12 ? ts : ts * 1000) : Date.parse(ts);
    if (!Number.isFinite(ms)) return "";
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 60) return IS_ZH ? "刚刚" : "now";
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return IS_ZH ? `${mins}分钟前` : `${mins}m`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return IS_ZH ? `${hours}小时前` : `${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 30) return IS_ZH ? `${days}天前` : `${days}d`;
    return new Date(ms).toISOString().slice(0, 10);
  }

  function formatCredits(credits) {
    if (!credits) return null;
    if (credits.unlimited) return `${T.creditsLabel} ${T.unlimited}`;
    if (typeof credits.balance === "number" && Number.isFinite(credits.balance)) {
      const val = Number.isInteger(credits.balance) ? String(credits.balance) : credits.balance.toFixed(2).replace(/\.00$/, "");
      return `${T.creditsLabel} ${val}`;
    }
    return null;
  }

  // ============================================================================
  // 3. Safe Extension Messaging & In-Memory Auth Token
  // ============================================================================

  function safeSendMessage(message) {
    return new Promise((resolve) => {
      try {
        if (typeof chrome === "undefined" || !chrome.runtime || !chrome.runtime.id) {
          resolve(null);
          return;
        }
        chrome.runtime.sendMessage(message, (res) => {
          if (chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          resolve(res ?? null);
        });
      } catch {
        resolve(null);
      }
    });
  }

  // Access token is kept strictly in memory and never persisted to storage.
  let memAccessToken = null;
  let memTokenFetchedAt = 0;

  async function getAccessToken(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && memAccessToken && now - memTokenFetchedAt < 5 * 60 * 1000) {
      return memAccessToken;
    }
    try {
      const res = await fetch("/api/auth/session", {
        credentials: "include",
        cache: "no-store",
        headers: { accept: "application/json" }
      });
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      if (data && typeof data.accessToken === "string" && data.accessToken.trim()) {
        memAccessToken = data.accessToken.trim();
        memTokenFetchedAt = now;
        return memAccessToken;
      }
    } catch {
      // ignore
    }
    memAccessToken = null;
    return null;
  }

  async function chatgptApiFetch(path, options = {}) {
    let token = await getAccessToken(false);
    if (!token) throw new Error("AUTH_REQUIRED");

    const buildHeaders = (tk) =>
      Object.assign(
        {
          authorization: `Bearer ${tk}`,
          accept: "application/json"
        },
        options.headers || {}
      );

    let res = await fetch(path, Object.assign({}, options, { credentials: "include", headers: buildHeaders(token) }));
    if (res.status === 401) {
      token = await getAccessToken(true);
      if (!token) throw new Error("AUTH_REQUIRED");
      res = await fetch(path, Object.assign({}, options, { credentials: "include", headers: buildHeaders(token) }));
    }
    return res;
  }

  function getCurrentConversationId() {
    const m = location.pathname.match(/\/c\/([0-9a-f-]{8,})/i);
    return m ? m[1] : null;
  }

  // ============================================================================
  // 4. Reactive Local State
  // ============================================================================

  const state = {
    account: null,
    usage: null,
    degrade: evaluateDegrade({}),
    settings: Object.assign({}, DEFAULT_SETTINGS),
    vault: { folders: [], chatMeta: {} },

    hudCollapsed: false,
    hudPos: null, // { top, right } or { top, left }
    exportMenuOpen: false,

    vaultOpen: false,
    vaultLoading: false,
    vaultError: null,
    vaultFilter: "all", // "all" | "uncategorized" | folderId
    vaultSearch: "",
    vaultChats: [],
    vaultTotal: 0,
    vaultOffset: 0,
    selectedIds: new Set(),
    confirmAction: null, // null | "archive" | "delete" | "delete-folder"
    bulkWorking: false,
    creatingFolder: false,
    newFolderColor: FOLDER_COLORS[0],
    renamingFolderId: null,

    queueOpen: false,
    queuePaused: false,
    queueSending: false,
    queue: [], // Array<{ id, text }>

    toastTimer: null,
    lastDashboardRefresh: 0,
    lastPathname: location.pathname
  };

  function applyDashboardPayload(res) {
    const payload = res && res.data && typeof res.data === "object" ? res.data : res;
    if (!payload || typeof payload !== "object") return;
    if (payload.account) state.account = payload.account;
    if (payload.usage) state.usage = payload.usage;
    if (payload.degrade && typeof payload.degrade === "object") {
      const incomingAt = Number(payload.degrade.updatedAt) || 0;
      const localAt = Number(state.degrade && state.degrade.updatedAt) || 0;
      if (!state.degrade || state.degrade.status === "unknown" || incomingAt >= localAt) {
        state.degrade = evaluateDegrade({
          powDifficulty: payload.degrade.powDifficulty ?? null,
          reqModel: payload.degrade.reqModel ?? null,
          runModel: payload.degrade.runModel ?? null,
          persona: payload.degrade.persona ?? null,
          updatedAt: incomingAt || Date.now()
        });
      }
    }
    if (payload.settings && typeof payload.settings === "object") {
      state.settings = Object.assign({}, DEFAULT_SETTINGS, payload.settings);
    }
    if (payload.vault) {
      state.vault = normalizeVault(payload.vault);
    }
    renderHud();
    if (state.vaultOpen) renderVaultContent();
    renderQueue();
  }

  async function refreshDashboard(force = false) {
    const now = Date.now();
    if (!force && now - state.lastDashboardRefresh < 30000) return;
    state.lastDashboardRefresh = now;
    const res = await safeSendMessage({ type: "dashboard:get", refresh: true });
    if (res) applyDashboardPayload(res);
  }

  // ============================================================================
  // 5. Shadow DOM Mount & Fixed Pay2GPT Light Stylesheet
  // ============================================================================

  const host = document.createElement("div");
  host.id = "p2g-connect-root";
  host.style.cssText =
    "all:initial;position:fixed;inset:0;width:0;height:0;z-index:2147483000;pointer-events:none;color-scheme:light;";
  const shadow = host.attachShadow({ mode: "open" });

  const STYLE = `
    :host {
      all: initial;
      color-scheme: light;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", Roboto, sans-serif;
      color: #09090b;
      font-size: 13px;
      line-height: 1.4;
      -webkit-font-smoothing: antialiased;
    }
    *, *::before, *::after {
      box-sizing: border-box;
    }
    button, input, select, textarea {
      font-family: inherit;
      color: #09090b;
    }
    button {
      cursor: pointer;
      border: none;
      background: transparent;
      padding: 0;
    }
    .hidden {
      display: none !important;
    }

    /* HUD Pill */
    .hud-wrap {
      position: fixed;
      top: 12px;
      right: 16px;
      pointer-events: auto;
      z-index: 100;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 6px;
      user-select: none;
    }
    .hud-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: #ffffff;
      border: 1px solid #e4e4e7;
      border-radius: 999px;
      padding: 4px 8px 4px 6px;
      box-shadow: 0 4px 16px rgba(9, 9, 11, 0.08), 0 1px 2px rgba(9, 9, 11, 0.04);
      max-width: calc(100vw - 24px);
    }
    .hud-pill.collapsed {
      padding: 5px 10px;
      gap: 6px;
    }
    .drag-grip {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 22px;
      color: #a1a1aa;
      cursor: grab;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .drag-grip:active {
      cursor: grabbing;
      color: #52525b;
    }
    .status-chip {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 8px;
      border-radius: 999px;
      background: #fafafa;
      border: 1px solid #e4e4e7;
      font-size: 12px;
      font-weight: 600;
      color: #09090b;
      white-space: nowrap;
    }
    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .dot-clean { background: #16a34a; box-shadow: 0 0 0 2px #dcfce7; }
    .dot-warn { background: #d97706; box-shadow: 0 0 0 2px #fef3c7; }
    .dot-degraded { background: #dc2626; box-shadow: 0 0 0 2px #fee2e2; }
    .dot-unknown { background: #71717a; box-shadow: 0 0 0 2px #f4f4f5; }

    .badge-pill {
      display: inline-flex;
      align-items: center;
      padding: 2px 7px;
      border-radius: 999px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.02em;
      white-space: nowrap;
    }
    .badge-match { background: #f0fdf4; color: #16a34a; border: 1px solid #bbf7d0; }
    .badge-routed { background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; }

    .metric-pill {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 2px 7px;
      border-radius: 999px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      font-weight: 600;
      background: #fafafa;
      border: 1px solid #e4e4e7;
      white-space: nowrap;
    }
    .metric-label { color: #71717a; font-weight: 500; }
    .metric-ok { color: #16a34a; }
    .metric-warn { color: #d97706; }
    .metric-danger { color: #dc2626; }
    .metric-cr { color: #2b7de0; background: #eff6ff; border-color: #bfdbfe; }

    .hud-divider {
      width: 1px;
      height: 16px;
      background: #e4e4e7;
      flex-shrink: 0;
    }
    .hud-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 8px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 500;
      color: #27272a;
      background: transparent;
      transition: background 0.12s ease, color 0.12s ease;
      white-space: nowrap;
    }
    .hud-btn:hover {
      background: #f4f4f5;
      color: #09090b;
    }
    .hud-btn.active {
      background: #eff6ff;
      color: #2b7de0;
      font-weight: 600;
    }
    .hud-btn-icon {
      width: 24px;
      height: 24px;
      padding: 0;
      justify-content: center;
      color: #71717a;
    }
    .hud-btn-icon:hover {
      background: #f4f4f5;
      color: #09090b;
    }
    .count-chip {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 16px;
      height: 16px;
      padding: 0 4px;
      border-radius: 999px;
      background: #2b7de0;
      color: #ffffff;
      font-size: 10px;
      font-weight: 700;
    }

    /* Tooltip on IP/PoW hover */
    .hud-tooltip {
      display: none;
      position: absolute;
      top: calc(100% + 8px);
      left: 0;
      min-width: 228px;
      background: #ffffff;
      border: 1px solid #e4e4e7;
      border-radius: 12px;
      padding: 10px 12px;
      box-shadow: 0 10px 28px rgba(9, 9, 11, 0.12);
      z-index: 200;
      font-weight: 400;
      color: #09090b;
      pointer-events: none;
    }
    .status-chip:hover .hud-tooltip {
      display: block;
    }
    .tip-row {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 11.5px;
      padding: 2px 0;
    }
    .tip-k { color: #71717a; }
    .tip-v { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600; color: #09090b; }
    .tip-note { font-size: 11px; color: #71717a; margin-top: 4px; }

    /* Export Popover */
    .export-popover {
      background: #ffffff;
      border: 1px solid #e4e4e7;
      border-radius: 12px;
      padding: 6px;
      box-shadow: 0 10px 28px rgba(9, 9, 11, 0.12);
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 170px;
    }
    .export-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 7px 10px;
      border-radius: 8px;
      font-size: 12.5px;
      font-weight: 500;
      color: #09090b;
      text-align: left;
    }
    .export-item:hover {
      background: #f4f4f5;
      color: #2b7de0;
    }

    /* Vault Drawer */
    .vault-drawer {
      position: fixed;
      top: 62px;
      right: 16px;
      bottom: 16px;
      width: 392px;
      max-width: calc(100vw - 24px);
      background: #fafafa;
      border: 1px solid #e4e4e7;
      border-radius: 16px;
      box-shadow: 0 16px 40px rgba(9, 9, 11, 0.14);
      pointer-events: auto;
      z-index: 90;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .vault-header {
      background: #ffffff;
      border-bottom: 1px solid #e4e4e7;
      padding: 12px 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-shrink: 0;
    }
    .vault-title {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 14px;
      font-weight: 700;
      color: #09090b;
    }
    .brand-dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      background: #10a37f;
    }
    .vault-header-actions {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .btn-ghost {
      padding: 4px 8px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 500;
      color: #52525b;
      border: 1px solid #e4e4e7;
      background: #ffffff;
    }
    .btn-ghost:hover {
      background: #f4f4f5;
      color: #09090b;
    }
    .btn-primary {
      padding: 5px 10px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      color: #ffffff;
      background: #2b7de0;
    }
    .btn-primary:hover { background: #236bc4; }
    .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-warn {
      padding: 5px 9px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      color: #b45309;
      background: #fffbeb;
      border: 1px solid #fde68a;
    }
    .btn-warn:hover { background: #fef3c7; }
    .btn-danger {
      padding: 5px 9px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      color: #dc2626;
      background: #fef2f2;
      border: 1px solid #fecaca;
    }
    .btn-danger:hover { background: #fee2e2; }
    .btn-danger.armed {
      background: #dc2626;
      color: #ffffff;
      border-color: #dc2626;
    }
    .btn-warn.armed {
      background: #d97706;
      color: #ffffff;
      border-color: #d97706;
    }

    .vault-current-bar {
      background: #ffffff;
      border-bottom: 1px solid #e4e4e7;
      padding: 8px 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      flex-shrink: 0;
    }
    .current-label {
      font-size: 11.5px;
      font-weight: 600;
      color: #10a37f;
      white-space: nowrap;
    }
    .current-controls {
      display: flex;
      align-items: center;
      gap: 6px;
      flex: 1;
      justify-content: flex-end;
    }
    .mini-select {
      height: 26px;
      padding: 0 6px;
      border-radius: 7px;
      border: 1px solid #e4e4e7;
      background: #fafafa;
      font-size: 11.5px;
      color: #09090b;
      max-width: 132px;
    }
    .mini-exp-btn {
      height: 26px;
      padding: 0 7px;
      border-radius: 7px;
      border: 1px solid #e4e4e7;
      background: #ffffff;
      font-size: 11px;
      font-weight: 600;
      color: #52525b;
    }
    .mini-exp-btn:hover {
      border-color: #2b7de0;
      color: #2b7de0;
    }

    .vault-folders-section {
      background: #ffffff;
      border-bottom: 1px solid #e4e4e7;
      padding: 10px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      flex-shrink: 0;
    }
    .folder-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      max-height: 92px;
      overflow-y: auto;
    }
    .folder-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 9px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 500;
      background: #fafafa;
      border: 1px solid #e4e4e7;
      color: #27272a;
      max-width: 180px;
    }
    .folder-pill:hover {
      background: #f4f4f5;
    }
    .folder-pill.active {
      background: #eff6ff;
      border-color: #2b7de0;
      color: #2b7de0;
      font-weight: 600;
    }
    .folder-pill-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .folder-pill-count {
      font-size: 10.5px;
      color: #71717a;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .folder-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .folder-form {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      background: #fafafa;
      border: 1px solid #e4e4e7;
      border-radius: 10px;
      padding: 7px 8px;
    }
    .text-input {
      flex: 1;
      min-width: 120px;
      height: 28px;
      padding: 0 9px;
      border-radius: 7px;
      border: 1px solid #d4d4d8;
      background: #ffffff;
      font-size: 12.5px;
      outline: none;
    }
    .text-input:focus {
      border-color: #2b7de0;
      box-shadow: 0 0 0 2px rgba(43, 125, 224, 0.14);
    }
    .color-swatches {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .color-swatch {
      width: 16px;
      height: 16px;
      border-radius: 999px;
      border: 2px solid transparent;
    }
    .color-swatch.selected {
      border-color: #09090b;
      transform: scale(1.1);
    }
    .folder-manage-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding-top: 2px;
      font-size: 11.5px;
    }

    .vault-toolbar {
      padding: 9px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      border-bottom: 1px solid #e4e4e7;
      background: #fafafa;
      flex-shrink: 0;
    }
    .bulk-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      min-height: 28px;
    }
    .check-label {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 500;
      color: #27272a;
      cursor: pointer;
    }
    .bulk-actions {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .vault-list {
      flex: 1;
      overflow-y: auto;
      padding: 8px 12px 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .chat-row {
      background: #ffffff;
      border: 1px solid #e4e4e7;
      border-radius: 10px;
      padding: 8px 10px;
      display: flex;
      align-items: flex-start;
      gap: 8px;
      transition: border-color 0.12s ease;
    }
    .chat-row:hover {
      border-color: #d4d4d8;
    }
    .chat-row.current {
      border-color: #10a37f;
      background: #f0fdf9;
    }
    .chat-row.selected {
      border-color: #2b7de0;
      background: #f8fbff;
    }
    .chat-check {
      margin-top: 2px;
      width: 14px;
      height: 14px;
      accent-color: #2b7de0;
      cursor: pointer;
      flex-shrink: 0;
    }
    .chat-main {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .chat-link {
      font-size: 12.5px;
      font-weight: 600;
      color: #09090b;
      text-decoration: none;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      display: block;
    }
    .chat-link:hover {
      color: #2b7de0;
      text-decoration: underline;
    }
    .chat-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
    }
    .chat-time {
      font-size: 11px;
      color: #71717a;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .chat-folder-tag {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 10.5px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 999px;
      background: #f4f4f5;
      color: #27272a;
    }
    .vault-empty {
      text-align: center;
      padding: 28px 14px;
      color: #71717a;
      font-size: 12.5px;
    }
    .load-more-btn {
      width: 100%;
      padding: 8px;
      border-radius: 9px;
      border: 1px dashed #d4d4d8;
      background: #ffffff;
      font-size: 12px;
      font-weight: 600;
      color: #52525b;
      margin-top: 4px;
    }
    .load-more-btn:hover {
      border-color: #2b7de0;
      color: #2b7de0;
    }

    /* Queue Mini-Tray */
    .queue-tray {
      position: fixed;
      bottom: 20px;
      right: 16px;
      width: 336px;
      max-width: calc(100vw - 24px);
      background: #ffffff;
      border: 1px solid #e4e4e7;
      border-radius: 14px;
      box-shadow: 0 14px 36px rgba(9, 9, 11, 0.14);
      pointer-events: auto;
      z-index: 95;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .queue-header {
      padding: 9px 12px;
      background: #fafafa;
      border-bottom: 1px solid #e4e4e7;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .queue-title-wrap {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12.5px;
      font-weight: 700;
    }
    .queue-status {
      font-size: 10.5px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 999px;
      border: 1px solid #e4e4e7;
      background: #ffffff;
      color: #52525b;
    }
    .queue-status.running { background: #eff6ff; border-color: #bfdbfe; color: #2b7de0; }
    .queue-status.paused { background: #fffbeb; border-color: #fde68a; color: #d97706; }
    .queue-list {
      max-height: 180px;
      overflow-y: auto;
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      background: #fafafa;
    }
    .queue-item {
      background: #ffffff;
      border: 1px solid #e4e4e7;
      border-radius: 9px;
      padding: 6px 8px;
      display: flex;
      align-items: flex-start;
      gap: 7px;
      font-size: 12px;
    }
    .queue-idx {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      font-weight: 700;
      color: #2b7de0;
      flex-shrink: 0;
    }
    .queue-text {
      flex: 1;
      color: #09090b;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      word-break: break-word;
    }
    .queue-del {
      color: #71717a;
      font-size: 14px;
      line-height: 1;
      padding: 0 3px;
    }
    .queue-del:hover { color: #dc2626; }
    .queue-empty {
      font-size: 11.5px;
      color: #71717a;
      text-align: center;
      padding: 10px 6px;
    }
    .queue-input-bar {
      padding: 8px 10px;
      border-top: 1px solid #e4e4e7;
      background: #ffffff;
      display: flex;
      align-items: flex-end;
      gap: 6px;
    }
    .queue-textarea {
      flex: 1;
      min-height: 36px;
      max-height: 88px;
      resize: none;
      padding: 7px 9px;
      border-radius: 8px;
      border: 1px solid #d4d4d8;
      background: #fafafa;
      font-size: 12px;
      line-height: 1.35;
      outline: none;
    }
    .queue-textarea:focus {
      background: #ffffff;
      border-color: #2b7de0;
      box-shadow: 0 0 0 2px rgba(43, 125, 224, 0.14);
    }

    /* Toast */
    .toast {
      position: fixed;
      top: 58px;
      right: 16px;
      background: #09090b;
      color: #ffffff;
      padding: 8px 13px;
      border-radius: 10px;
      font-size: 12px;
      font-weight: 500;
      box-shadow: 0 8px 24px rgba(9, 9, 11, 0.22);
      pointer-events: auto;
      z-index: 300;
      max-width: 320px;
    }
    .toast.error {
      background: #dc2626;
    }

    /* Origin-side workspace -> Personal context switch prompt */
    .ws-prompt {
      position: fixed;
      top: 58px;
      right: 16px;
      width: 316px;
      background: #ffffff;
      color: #09090b;
      border: 1px solid #e4e4e7;
      border-radius: 14px;
      padding: 13px 14px;
      box-shadow: 0 14px 36px rgba(9, 9, 11, 0.16);
      pointer-events: auto;
      z-index: 310;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .ws-prompt-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .ws-prompt-title {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      font-weight: 600;
      color: #09090b;
    }
    .ws-prompt-body {
      margin: 0;
      font-size: 12px;
      line-height: 1.5;
      color: #3f3f46;
    }
    .ws-prompt-hint {
      margin: 0;
      font-size: 11px;
      line-height: 1.45;
      color: #71717a;
    }
    .ws-prompt-btn {
      appearance: none;
      border: 0;
      border-radius: 9px;
      background: #09090b;
      color: #ffffff;
      font-size: 12px;
      font-weight: 600;
      padding: 8px 12px;
      cursor: pointer;
      width: 100%;
    }
    .ws-prompt-btn:hover:not(:disabled) {
      background: #27272a;
    }
    .ws-prompt-btn:disabled {
      opacity: 0.65;
      cursor: default;
    }
    .ws-prompt-close {
      appearance: none;
      border: 0;
      background: transparent;
      color: #71717a;
      font-size: 16px;
      line-height: 1;
      padding: 2px 4px;
      cursor: pointer;
      border-radius: 6px;
    }
    .ws-prompt-close:hover {
      background: #f4f4f5;
      color: #09090b;
    }
  `;

  shadow.innerHTML = `
    <style>${STYLE}</style>
    <div id="hud-wrap" class="hud-wrap"></div>
    <div id="vault-drawer" class="vault-drawer hidden">
      <div class="vault-header">
        <div class="vault-title"><span class="brand-dot"></span><span>${escapeHtml(T.vaultTitle)}</span></div>
        <div class="vault-header-actions">
          <button id="vault-refresh-btn" class="btn-ghost" type="button">${escapeHtml(T.refresh)}</button>
          <button id="vault-close-btn" class="btn-ghost" type="button">${escapeHtml(T.close)}</button>
        </div>
      </div>
      <div id="vault-current-bar" class="vault-current-bar hidden"></div>
      <div id="vault-folders-section" class="vault-folders-section"></div>
      <div class="vault-toolbar">
        <input id="vault-search-input" class="text-input" type="search" placeholder="${escapeHtml(T.searchPlaceholder)}" />
        <div id="vault-bulk-bar" class="bulk-bar"></div>
      </div>
      <div id="vault-list" class="vault-list"></div>
    </div>
    <div id="queue-tray" class="queue-tray hidden">
      <div id="queue-header" class="queue-header"></div>
      <div id="queue-list" class="queue-list"></div>
      <div class="queue-input-bar">
        <textarea id="queue-input" class="queue-textarea" rows="1" placeholder="${escapeHtml(T.queuePlaceholder)}"></textarea>
        <button id="queue-add-btn" class="btn-primary" type="button">${escapeHtml(T.enqueue)}</button>
      </div>
    </div>
    <div id="toast" class="toast hidden"></div>
    <div id="ws-prompt" class="ws-prompt hidden" role="dialog" aria-live="polite">
      <div class="ws-prompt-head">
        <div class="ws-prompt-title"><span class="brand-dot"></span><span>${escapeHtml(T.wsPromptTitle)}</span></div>
        <button id="ws-prompt-close" class="ws-prompt-close" type="button" aria-label="${escapeHtml(T.close)}">×</button>
      </div>
      <p id="ws-prompt-body" class="ws-prompt-body"></p>
      <button id="ws-prompt-switch" class="ws-prompt-btn hidden" type="button">${escapeHtml(T.wsPromptSwitchBtn)}</button>
      <p class="ws-prompt-hint">${escapeHtml(T.wsPromptFallback)}</p>
    </div>
  `;

  const elHudWrap = shadow.getElementById("hud-wrap");
  const elVaultDrawer = shadow.getElementById("vault-drawer");
  const elVaultCurrentBar = shadow.getElementById("vault-current-bar");
  const elVaultFolders = shadow.getElementById("vault-folders-section");
  const elVaultSearch = shadow.getElementById("vault-search-input");
  const elVaultBulkBar = shadow.getElementById("vault-bulk-bar");
  const elVaultList = shadow.getElementById("vault-list");
  const elVaultRefreshBtn = shadow.getElementById("vault-refresh-btn");
  const elVaultCloseBtn = shadow.getElementById("vault-close-btn");
  const elQueueTray = shadow.getElementById("queue-tray");
  const elQueueHeader = shadow.getElementById("queue-header");
  const elQueueList = shadow.getElementById("queue-list");
  const elQueueInput = shadow.getElementById("queue-input");
  const elQueueAddBtn = shadow.getElementById("queue-add-btn");
  const elToast = shadow.getElementById("toast");
  const elWsPrompt = shadow.getElementById("ws-prompt");
  const elWsPromptBody = shadow.getElementById("ws-prompt-body");
  const elWsPromptSwitch = shadow.getElementById("ws-prompt-switch");
  const elWsPromptClose = shadow.getElementById("ws-prompt-close");
  let wsTargetPersonalId = null;

  const ACCOUNT_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  function showWorkspacePrompt({ personalAccountId = null, autoResume = false } = {}) {
    mountHost();
    wsTargetPersonalId =
      typeof personalAccountId === "string" && ACCOUNT_UUID_RE.test(personalAccountId.trim())
        ? personalAccountId.trim()
        : null;
    elWsPromptBody.textContent = autoResume ? T.wsPromptBodyAuto : T.wsPromptBodyManual;
    elWsPromptSwitch.textContent = T.wsPromptSwitchBtn;
    elWsPromptSwitch.disabled = false;
    elWsPromptSwitch.classList.toggle("hidden", !wsTargetPersonalId);
    elWsPrompt.classList.remove("hidden");
  }

  function dismissWorkspacePrompt() {
    wsTargetPersonalId = null;
    elWsPrompt.classList.add("hidden");
  }

  elWsPromptClose.addEventListener("click", dismissWorkspacePrompt);
  elWsPromptSwitch.addEventListener("click", () => {
    if (!wsTargetPersonalId || !ACCOUNT_UUID_RE.test(wsTargetPersonalId)) return;
    elWsPromptSwitch.disabled = true;
    elWsPromptSwitch.textContent = T.wsPromptSwitching;
    // Origin-side context switch inside the user's own browser (same IP, device, and cookie jar).
    const cookieAttrs = "; path=/; SameSite=Lax; Secure";
    document.cookie = `_account=${wsTargetPersonalId}; domain=.chatgpt.com${cookieAttrs}`;
    document.cookie = `_account=${wsTargetPersonalId}${cookieAttrs}`;
    window.location.assign("https://chatgpt.com/");
  });

  function mountHost() {
    if (!host.isConnected && document.documentElement) {
      document.documentElement.appendChild(host);
    }
  }
  mountHost();

  function showToast(message, isError = false) {
    if (state.toastTimer) clearTimeout(state.toastTimer);
    elToast.textContent = message;
    elToast.className = isError ? "toast error" : "toast";
    state.toastTimer = setTimeout(() => {
      elToast.className = "toast hidden";
    }, 3000);
  }

  // ============================================================================
  // 6. HUD Rendering & Dragging
  // ============================================================================

  function metricClass(win, limitReached) {
    if (limitReached || (win && win.usedPct >= 95)) return "metric-danger";
    if (win && win.usedPct >= 80) return "metric-warn";
    return "metric-ok";
  }

  function applyHudPosition() {
    if (!state.hudPos) {
      elHudWrap.style.top = "12px";
      elHudWrap.style.right = "16px";
      elHudWrap.style.left = "auto";
      return;
    }
    const maxLeft = Math.max(8, window.innerWidth - 120);
    const maxTop = Math.max(8, window.innerHeight - 44);
    const clampedLeft = Math.min(Math.max(8, state.hudPos.left), maxLeft);
    const clampedTop = Math.min(Math.max(8, state.hudPos.top), maxTop);
    elHudWrap.style.top = `${clampedTop}px`;
    elHudWrap.style.left = `${clampedLeft}px`;
    elHudWrap.style.right = "auto";
  }

  function renderHud() {
    if (state.settings && state.settings.hudVisible === false) {
      elHudWrap.classList.add("hidden");
      return;
    }
    elHudWrap.classList.remove("hidden");
    applyHudPosition();

    const deg = state.degrade || {};
    const status = deg.status || "unknown";
    const dotClass =
      status === "clean"
        ? "dot-clean"
        : status === "warn"
          ? "dot-warn"
          : status === "degraded"
            ? "dot-degraded"
            : "dot-unknown";
    const statusLabel =
      status === "clean"
        ? T.ipClean
        : status === "warn"
          ? T.ipWarn
          : status === "degraded"
            ? T.ipDegraded
            : T.ipUnknown;

    const usage = state.usage || {};
    const w5 = usage.window5h || null;
    const w7 = usage.window7d || null;
    const creditsText = formatCredits(usage.credits);

    if (state.hudCollapsed) {
      const miniPct = w5 ? `<span class="metric-pill ${metricClass(w5, usage.limitReached)}">5h ${w5.leftPct}%</span>` : "";
      elHudWrap.innerHTML = `
        <div class="hud-pill collapsed">
          <span class="drag-grip" data-action="drag" title="${escapeHtml(T.dragHint)}">⋮⋮</span>
          <span class="status-dot ${dotClass}"></span>
          ${miniPct}
          <button class="hud-btn" data-action="expand" title="${escapeHtml(T.expand)}" type="button">P2G ▾</button>
        </div>
      `;
      return;
    }

    const powLine = deg.powDifficulty
      ? `${deg.powDifficulty}${typeof deg.powValue === "number" ? ` (${deg.powValue.toLocaleString()})` : ""}`
      : "—";
    const reqLine = deg.reqModel || "—";
    const runLine = deg.runModel || "—";
    const hasProbeData = Boolean(deg.powDifficulty || deg.reqModel || deg.runModel);

    const w5Reset = w5 && w5.resetsAt ? formatCountdown(w5.resetsAt, Date.now(), IS_ZH) : "";
    const w7Reset = w7 && w7.resetsAt ? formatCountdown(w7.resetsAt, Date.now(), IS_ZH) : "";

    const tooltipHtml = `
      <div class="hud-tooltip">
        <div class="tip-row"><span class="tip-k">${escapeHtml(T.tipPow)}</span><span class="tip-v">${escapeHtml(powLine)}</span></div>
        <div class="tip-row"><span class="tip-k">${escapeHtml(T.tipReq)}</span><span class="tip-v">${escapeHtml(reqLine)}</span></div>
        <div class="tip-row"><span class="tip-k">${escapeHtml(T.tipRun)}</span><span class="tip-v">${escapeHtml(runLine)}</span></div>
        ${w5Reset ? `<div class="tip-row"><span class="tip-k">5h ${escapeHtml(T.tipReset)}</span><span class="tip-v">${escapeHtml(w5Reset)}</span></div>` : ""}
        ${w7Reset ? `<div class="tip-row"><span class="tip-k">7d ${escapeHtml(T.tipReset)}</span><span class="tip-v">${escapeHtml(w7Reset)}</span></div>` : ""}
        ${!hasProbeData ? `<div class="tip-note">${escapeHtml(T.tipPending)}</div>` : ""}
      </div>
    `;

    const modelBadge =
      deg.modelMatch === "match"
        ? `<span class="badge-pill badge-match">${escapeHtml(T.match)}</span>`
        : deg.modelMatch === "routed"
          ? `<span class="badge-pill badge-routed">${escapeHtml(T.routed)}</span>`
          : "";

    const w5Html = w5
      ? `<span class="metric-pill" title="5h ${escapeHtml(w5Reset)}"><span class="metric-label">5h</span><span class="${metricClass(w5, usage.limitReached)}">${w5.leftPct}%</span></span>`
      : "";
    const w7Html = w7
      ? `<span class="metric-pill" title="7d ${escapeHtml(w7Reset)}"><span class="metric-label">7d</span><span class="${metricClass(w7, usage.limitReached)}">${w7.leftPct}%</span></span>`
      : "";
    const crHtml = creditsText ? `<span class="metric-pill metric-cr">${escapeHtml(creditsText)}</span>` : "";

    const queueBadge = state.queue.length > 0 ? `<span class="count-chip">${state.queue.length}</span>` : "";

    const exportPopover = state.exportMenuOpen
      ? `
        <div class="export-popover">
          <button class="export-item" data-action="export" data-format="markdown" type="button"><span>${escapeHtml(T.expMd)}</span><span>↓</span></button>
          <button class="export-item" data-action="export" data-format="json" type="button"><span>${escapeHtml(T.expJson)}</span><span>↓</span></button>
          <button class="export-item" data-action="export" data-format="png" type="button"><span>${escapeHtml(T.expPng)}</span><span>↓</span></button>
        </div>
      `
      : "";

    elHudWrap.innerHTML = `
      <div class="hud-pill">
        <span class="drag-grip" data-action="drag" title="${escapeHtml(T.dragHint)}">⋮⋮</span>
        <div class="status-chip" title="${escapeHtml(`${statusLabel} | PoW: ${powLine} | Req: ${reqLine} | Run: ${runLine}`)}">
          <span class="status-dot ${dotClass}"></span>
          <span>${escapeHtml(statusLabel)}</span>
          ${tooltipHtml}
        </div>
        ${modelBadge}
        ${w5Html}
        ${w7Html}
        ${crHtml}
        <span class="hud-divider"></span>
        ${state.settings.vaultVisible !== false ? `<button class="hud-btn ${state.vaultOpen ? "active" : ""}" data-action="toggle-vault" type="button">${escapeHtml(T.vault)}</button>` : ""}
        <button class="hud-btn ${state.exportMenuOpen ? "active" : ""}" data-action="toggle-export" type="button">${escapeHtml(T.exportBtn)} ▾</button>
        ${state.settings.queueEnabled !== false ? `<button class="hud-btn ${state.queueOpen ? "active" : ""}" data-action="toggle-queue" type="button">${escapeHtml(T.queue)}${queueBadge}</button>` : ""}
        <button class="hud-btn hud-btn-icon" data-action="collapse" title="${escapeHtml(T.collapse)}" type="button">–</button>
      </div>
      ${exportPopover}
    `;
  }

  // Dragging HUD via pointer events
  let dragState = null;
  elHudWrap.addEventListener("pointerdown", (e) => {
    const grip = e.target.closest('[data-action="drag"]');
    if (!grip) return;
    e.preventDefault();
    const rect = elHudWrap.getBoundingClientRect();
    dragState = {
      pointerId: e.pointerId,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top
    };
    grip.setPointerCapture(e.pointerId);
  });

  elHudWrap.addEventListener("pointermove", (e) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    state.hudPos = {
      left: e.clientX - dragState.offsetX,
      top: e.clientY - dragState.offsetY
    };
    applyHudPosition();
  });

  elHudWrap.addEventListener("pointerup", (e) => {
    if (dragState && e.pointerId === dragState.pointerId) {
      dragState = null;
    }
  });

  elHudWrap.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-action");
    if (action === "collapse") {
      state.hudCollapsed = true;
      state.exportMenuOpen = false;
      renderHud();
    } else if (action === "expand") {
      state.hudCollapsed = false;
      renderHud();
    } else if (action === "toggle-vault") {
      state.exportMenuOpen = false;
      toggleVaultDrawer();
    } else if (action === "toggle-export") {
      state.exportMenuOpen = !state.exportMenuOpen;
      renderHud();
    } else if (action === "export") {
      const fmt = btn.getAttribute("data-format") || "markdown";
      state.exportMenuOpen = false;
      renderHud();
      exportCurrentConversation(fmt);
    } else if (action === "toggle-queue") {
      state.exportMenuOpen = false;
      state.queueOpen = !state.queueOpen;
      renderHud();
      renderQueue();
    }
  });

  window.addEventListener("resize", () => {
    if (state.hudPos) applyHudPosition();
  });

  // Close export popover when clicking outside HUD
  document.addEventListener("click", (e) => {
    if (!state.exportMenuOpen) return;
    const path = e.composedPath ? e.composedPath() : [];
    if (!path.includes(elHudWrap)) {
      state.exportMenuOpen = false;
      renderHud();
    }
  });

  // ============================================================================
  // 7. Local Folder Vault & Bulk Archive / Delete Drawer
  // ============================================================================

  function getFoldersForChat(chatId) {
    return state.vault.folders.filter((f) => f.chatIds.includes(chatId));
  }

  async function loadVaultFromExtension() {
    const res = await safeSendMessage({ type: "vault:get" });
    if (res) {
      const raw = res.vault || res.data || res;
      if (raw && (Array.isArray(raw.folders) || raw.chatMeta)) {
        state.vault = normalizeVault(raw);
      }
    }
  }

  async function saveVaultToExtension() {
    state.vault = normalizeVault(state.vault);
    await safeSendMessage({ type: "vault:save", vault: state.vault });
  }

  async function fetchConversations({ append = false } = {}) {
    state.vaultLoading = true;
    state.vaultError = null;
    if (!append) {
      state.vaultOffset = 0;
      state.selectedIds.clear();
      state.confirmAction = null;
    }
    renderVaultContent();

    try {
      const offset = append ? state.vaultOffset : 0;
      const res = await chatgptApiFetch(`/backend-api/conversations?offset=${offset}&limit=50&order=updated`, {
        method: "GET"
      });
      if (!res.ok) throw new Error(`HTTP_${res.status}`);
      const data = await res.json();
      const items = Array.isArray(data && data.items) ? data.items : [];
      const mapped = items
        .filter((item) => item && typeof item.id === "string" && item.is_visible !== false)
        .map((item) => ({
          id: item.id,
          title: (typeof item.title === "string" && item.title.trim()) || "Untitled",
          updateTime: item.update_time || item.create_time || null
        }));

      if (append) {
        const seen = new Set(state.vaultChats.map((c) => c.id));
        for (const c of mapped) {
          if (!seen.has(c.id)) state.vaultChats.push(c);
        }
      } else {
        state.vaultChats = mapped;
      }

      state.vaultOffset = offset + items.length;
      state.vaultTotal = Number.isFinite(Number(data && data.total)) ? Number(data.total) : state.vaultChats.length;
    } catch (err) {
      state.vaultError = err && err.message === "AUTH_REQUIRED" ? T.authError : T.fetchError;
    } finally {
      state.vaultLoading = false;
      renderVaultContent();
    }
  }

  function getFilteredChats() {
    const query = state.vaultSearch.trim().toLowerCase();
    const assignedSet = new Set();
    for (const f of state.vault.folders) {
      for (const id of f.chatIds) assignedSet.add(id);
    }

    let list = state.vaultChats;
    if (state.vaultFilter === "uncategorized") {
      list = list.filter((c) => !assignedSet.has(c.id));
    } else if (state.vaultFilter !== "all") {
      const folder = state.vault.folders.find((f) => f.id === state.vaultFilter);
      const idSet = new Set(folder ? folder.chatIds : []);
      list = list.filter((c) => idSet.has(c.id));
    }

    if (query) {
      list = list.filter((c) => c.title.toLowerCase().includes(query));
    }
    return list;
  }

  function renderVaultCurrentBar() {
    const currentId = getCurrentConversationId();
    if (!currentId) {
      elVaultCurrentBar.classList.add("hidden");
      return;
    }
    elVaultCurrentBar.classList.remove("hidden");
    const assigned = getFoldersForChat(currentId);
    const activeFolderId = assigned[0] ? assigned[0].id : "";

    const optionsHtml = [
      `<option value="">${escapeHtml(T.noFolder)}</option>`,
      ...state.vault.folders.map(
        (f) => `<option value="${escapeHtml(f.id)}" ${f.id === activeFolderId ? "selected" : ""}>${escapeHtml(f.name)}</option>`
      )
    ].join("");

    elVaultCurrentBar.innerHTML = `
      <span class="current-label">● ${escapeHtml(T.currentChat)}</span>
      <div class="current-controls">
        <select class="mini-select" data-action="assign-current" aria-label="${escapeHtml(T.assignFolder)}">${optionsHtml}</select>
        <button class="mini-exp-btn" data-action="quick-export" data-format="markdown" type="button">MD</button>
        <button class="mini-exp-btn" data-action="quick-export" data-format="json" type="button">JSON</button>
        <button class="mini-exp-btn" data-action="quick-export" data-format="png" type="button">PNG</button>
      </div>
    `;
  }

  function renderVaultFolders() {
    const assignedSet = new Set();
    for (const f of state.vault.folders) {
      for (const id of f.chatIds) assignedSet.add(id);
    }
    const allCount = state.vaultChats.length;
    const uncatCount = state.vaultChats.filter((c) => !assignedSet.has(c.id)).length;
    const chatIdSet = new Set(state.vaultChats.map((c) => c.id));

    const folderPills = state.vault.folders
      .map((f) => {
        const count = f.chatIds.filter((id) => chatIdSet.size === 0 || chatIdSet.has(id)).length;
        return `
          <button class="folder-pill ${state.vaultFilter === f.id ? "active" : ""}" data-action="filter-folder" data-folder-id="${escapeHtml(f.id)}" type="button">
            <span class="folder-dot" style="background:${escapeHtml(f.color)}"></span>
            <span class="folder-pill-name">${escapeHtml(f.name)}</span>
            <span class="folder-pill-count">${count}</span>
          </button>
        `;
      })
      .join("");

    const createFormHtml = state.creatingFolder
      ? `
        <div class="folder-form">
          <input id="new-folder-name" class="text-input" type="text" maxlength="40" placeholder="${escapeHtml(T.folderPlaceholder)}" />
          <div class="color-swatches">
            ${FOLDER_COLORS.map(
              (c) =>
                `<button class="color-swatch ${state.newFolderColor === c ? "selected" : ""}" data-action="pick-color" data-color="${c}" style="background:${c}" type="button"></button>`
            ).join("")}
          </div>
          <button class="btn-primary" data-action="confirm-create-folder" type="button">${escapeHtml(T.create)}</button>
          <button class="btn-ghost" data-action="cancel-create-folder" type="button">${escapeHtml(T.cancel)}</button>
        </div>
      `
      : "";

    const activeFolder =
      state.vaultFilter !== "all" && state.vaultFilter !== "uncategorized"
        ? state.vault.folders.find((f) => f.id === state.vaultFilter)
        : null;

    let manageBarHtml = "";
    if (activeFolder) {
      if (state.renamingFolderId === activeFolder.id) {
        manageBarHtml = `
          <div class="folder-form">
            <input id="rename-folder-input" class="text-input" type="text" maxlength="40" value="${escapeHtml(activeFolder.name)}" />
            <button class="btn-primary" data-action="confirm-rename-folder" data-folder-id="${escapeHtml(activeFolder.id)}" type="button">${escapeHtml(T.rename)}</button>
            <button class="btn-ghost" data-action="cancel-rename-folder" type="button">${escapeHtml(T.cancel)}</button>
          </div>
        `;
      } else {
        const armed = state.confirmAction === "delete-folder";
        manageBarHtml = `
          <div class="folder-manage-bar">
            <span style="font-weight:600;color:#27272a;">${escapeHtml(activeFolder.name)}</span>
            <div style="display:flex;gap:6px;">
              <button class="btn-ghost" data-action="start-rename-folder" data-folder-id="${escapeHtml(activeFolder.id)}" type="button">${escapeHtml(T.rename)}</button>
              <button class="btn-danger ${armed ? "armed" : ""}" data-action="delete-folder" data-folder-id="${escapeHtml(activeFolder.id)}" type="button">${escapeHtml(armed ? T.confirmDeleteFolder : T.deleteFolder)}</button>
            </div>
          </div>
        `;
      }
    }

    elVaultFolders.innerHTML = `
      <div class="folder-pills">
        <button class="folder-pill ${state.vaultFilter === "all" ? "active" : ""}" data-action="filter-folder" data-folder-id="all" type="button">
          <span class="folder-pill-name">${escapeHtml(T.all)}</span>
          <span class="folder-pill-count">${allCount}</span>
        </button>
        <button class="folder-pill ${state.vaultFilter === "uncategorized" ? "active" : ""}" data-action="filter-folder" data-folder-id="uncategorized" type="button">
          <span class="folder-pill-name">${escapeHtml(T.uncategorized)}</span>
          <span class="folder-pill-count">${uncatCount}</span>
        </button>
        ${folderPills}
        <button class="folder-pill" data-action="open-create-folder" type="button" style="color:#2b7de0;border-style:dashed;">${escapeHtml(T.newFolder)}</button>
      </div>
      ${createFormHtml}
      ${manageBarHtml}
    `;
  }

  function renderVaultBulkAndList() {
    const visible = getFilteredChats();
    const visibleIds = visible.map((c) => c.id);
    const allChecked = visibleIds.length > 0 && visibleIds.every((id) => state.selectedIds.has(id));
    const selCount = state.selectedIds.size;

    const archiveArmed = state.confirmAction === "archive";
    const deleteArmed = state.confirmAction === "delete";

    elVaultBulkBar.innerHTML = `
      <label class="check-label">
        <input id="vault-select-all" class="chat-check" type="checkbox" ${allChecked ? "checked" : ""} ${visibleIds.length === 0 || state.bulkWorking ? "disabled" : ""} />
        <span>${selCount > 0 ? escapeHtml(T.selectedCount(selCount)) : escapeHtml(T.selectAll)}</span>
      </label>
      <div class="bulk-actions">
        ${
          selCount > 0
            ? `
              <button class="btn-warn ${archiveArmed ? "armed" : ""}" data-action="bulk-archive" type="button" ${state.bulkWorking ? "disabled" : ""}>${escapeHtml(state.bulkWorking ? T.working : archiveArmed ? T.confirmArchive(selCount) : T.bulkArchive)}</button>
              <button class="btn-danger ${deleteArmed ? "armed" : ""}" data-action="bulk-delete" type="button" ${state.bulkWorking ? "disabled" : ""}>${escapeHtml(state.bulkWorking ? T.working : deleteArmed ? T.confirmDelete(selCount) : T.bulkDelete)}</button>
            `
            : ""
        }
      </div>
    `;

    if (state.vaultLoading && state.vaultChats.length === 0) {
      elVaultList.innerHTML = `<div class="vault-empty">${escapeHtml(T.loadingChats)}</div>`;
      return;
    }

    if (state.vaultError && state.vaultChats.length === 0) {
      elVaultList.innerHTML = `<div class="vault-empty" style="color:#dc2626;">${escapeHtml(state.vaultError)}</div>`;
      return;
    }

    if (visible.length === 0) {
      elVaultList.innerHTML = `<div class="vault-empty">${escapeHtml(T.emptyChats)}</div>`;
      return;
    }

    const currentId = getCurrentConversationId();
    const rowsHtml = visible
      .map((chat) => {
        const isSelected = state.selectedIds.has(chat.id);
        const isCurrent = currentId === chat.id;
        const chatFolders = getFoldersForChat(chat.id);
        const primaryFolderId = chatFolders[0] ? chatFolders[0].id : "";

        const folderTags = chatFolders
          .map(
            (f) =>
              `<span class="chat-folder-tag"><span class="folder-dot" style="background:${escapeHtml(f.color)}"></span>${escapeHtml(f.name)}</span>`
          )
          .join("");

        const selectHtml =
          state.vault.folders.length > 0
            ? `
              <select class="mini-select" data-action="assign-chat" data-chat-id="${escapeHtml(chat.id)}" aria-label="${escapeHtml(T.assignFolder)}">
                <option value="">${escapeHtml(T.noFolder)}</option>
                ${state.vault.folders
                  .map(
                    (f) =>
                      `<option value="${escapeHtml(f.id)}" ${f.id === primaryFolderId ? "selected" : ""}>${escapeHtml(f.name)}</option>`
                  )
                  .join("")}
              </select>
            `
            : "";

        return `
          <div class="chat-row ${isCurrent ? "current" : ""} ${isSelected ? "selected" : ""}">
            <input class="chat-check" type="checkbox" data-action="toggle-select" data-chat-id="${escapeHtml(chat.id)}" ${isSelected ? "checked" : ""} />
            <div class="chat-main">
              <a class="chat-link" href="/c/${escapeHtml(chat.id)}" title="${escapeHtml(chat.title)}">${escapeHtml(chat.title)}</a>
              <div class="chat-meta">
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <span class="chat-time">${escapeHtml(formatRelativeTime(chat.updateTime))}</span>
                  ${folderTags}
                </div>
                ${selectHtml}
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    const canLoadMore = state.vaultChats.length < state.vaultTotal;
    const loadMoreHtml = canLoadMore
      ? `<button class="load-more-btn" data-action="load-more" type="button" ${state.vaultLoading ? "disabled" : ""}>${escapeHtml(state.vaultLoading ? T.working : T.loadMore)}</button>`
      : "";

    elVaultList.innerHTML = rowsHtml + loadMoreHtml;
  }

  function renderVaultContent() {
    if (!state.vaultOpen) {
      elVaultDrawer.classList.add("hidden");
      return;
    }
    elVaultDrawer.classList.remove("hidden");
    renderVaultCurrentBar();
    renderVaultFolders();
    renderVaultBulkAndList();
  }

  async function toggleVaultDrawer(forceOpen) {
    state.vaultOpen = typeof forceOpen === "boolean" ? forceOpen : !state.vaultOpen;
    state.confirmAction = null;
    renderHud();
    if (state.vaultOpen) {
      renderVaultContent();
      await loadVaultFromExtension();
      renderVaultContent();
      if (state.vaultChats.length === 0 && !state.vaultLoading) {
        fetchConversations({ append: false });
      }
    } else {
      elVaultDrawer.classList.add("hidden");
    }
  }

  async function assignChatToFolder(chatId, folderId) {
    if (!chatId) return;
    for (const f of state.vault.folders) {
      f.chatIds = f.chatIds.filter((id) => id !== chatId);
    }
    if (folderId) {
      const target = state.vault.folders.find((f) => f.id === folderId);
      if (target) target.chatIds.push(chatId);
    }
    const chat = state.vaultChats.find((c) => c.id === chatId);
    if (chat) {
      state.vault.chatMeta[chatId] = { title: chat.title, updatedAt: chat.updateTime || Date.now() };
    }
    await saveVaultToExtension();
    renderVaultContent();
    showToast(T.toastMoved);
  }

  async function runBulkPatch(mode) {
    const ids = Array.from(state.selectedIds);
    if (ids.length === 0 || state.bulkWorking) return;

    state.bulkWorking = true;
    state.confirmAction = null;
    renderVaultBulkAndList();

    const bodyPayload = mode === "archive" ? { is_archived: true } : { is_visible: false };
    const succeeded = [];
    const concurrency = 3;
    let cursor = 0;

    async function worker() {
      while (cursor < ids.length) {
        const idx = cursor++;
        const id = ids[idx];
        try {
          const res = await chatgptApiFetch(`/backend-api/conversation/${encodeURIComponent(id)}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(bodyPayload)
          });
          if (res.ok) succeeded.push(id);
        } catch {
          // continue remaining items
        }
      }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, ids.length) }, () => worker()));

    const okSet = new Set(succeeded);
    state.vaultChats = state.vaultChats.filter((c) => !okSet.has(c.id));
    state.vaultTotal = Math.max(0, state.vaultTotal - succeeded.length);
    for (const id of succeeded) state.selectedIds.delete(id);

    if (mode === "delete" && succeeded.length > 0) {
      for (const f of state.vault.folders) {
        f.chatIds = f.chatIds.filter((id) => !okSet.has(id));
      }
      for (const id of succeeded) delete state.vault.chatMeta[id];
      await saveVaultToExtension();
    }

    state.bulkWorking = false;
    renderVaultContent();
    showToast(mode === "archive" ? T.toastArchived(succeeded.length, ids.length) : T.toastDeleted(succeeded.length, ids.length), succeeded.length === 0);
  }

  // Vault Drawer Event Listeners
  elVaultCloseBtn.addEventListener("click", () => toggleVaultDrawer(false));
  elVaultRefreshBtn.addEventListener("click", () => fetchConversations({ append: false }));

  elVaultSearch.addEventListener("input", () => {
    state.vaultSearch = elVaultSearch.value;
    state.confirmAction = null;
    renderVaultBulkAndList();
  });

  elVaultCurrentBar.addEventListener("change", (e) => {
    const sel = e.target.closest('[data-action="assign-current"]');
    if (!sel) return;
    const currentId = getCurrentConversationId();
    if (currentId) assignChatToFolder(currentId, sel.value);
  });

  elVaultCurrentBar.addEventListener("click", (e) => {
    const btn = e.target.closest('[data-action="quick-export"]');
    if (!btn) return;
    exportCurrentConversation(btn.getAttribute("data-format") || "markdown");
  });

  elVaultFolders.addEventListener("click", async (e) => {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const action = el.getAttribute("data-action");

    if (action === "filter-folder") {
      state.vaultFilter = el.getAttribute("data-folder-id") || "all";
      state.renamingFolderId = null;
      state.confirmAction = null;
      renderVaultContent();
    } else if (action === "open-create-folder") {
      state.creatingFolder = true;
      state.confirmAction = null;
      renderVaultFolders();
      const input = shadow.getElementById("new-folder-name");
      if (input) input.focus();
    } else if (action === "cancel-create-folder") {
      state.creatingFolder = false;
      renderVaultFolders();
    } else if (action === "pick-color") {
      state.newFolderColor = el.getAttribute("data-color") || FOLDER_COLORS[0];
      const existingVal = (shadow.getElementById("new-folder-name") || {}).value || "";
      renderVaultFolders();
      const input = shadow.getElementById("new-folder-name");
      if (input) {
        input.value = existingVal;
        input.focus();
      }
    } else if (action === "confirm-create-folder") {
      const input = shadow.getElementById("new-folder-name");
      const name = input ? input.value.trim().slice(0, 40) : "";
      if (!name) return;
      const id = `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      state.vault.folders.push({ id, name, color: state.newFolderColor, chatIds: [] });
      state.creatingFolder = false;
      state.vaultFilter = id;
      await saveVaultToExtension();
      renderVaultContent();
    } else if (action === "start-rename-folder") {
      state.renamingFolderId = el.getAttribute("data-folder-id");
      state.confirmAction = null;
      renderVaultFolders();
      const input = shadow.getElementById("rename-folder-input");
      if (input) {
        input.focus();
        input.select();
      }
    } else if (action === "cancel-rename-folder") {
      state.renamingFolderId = null;
      renderVaultFolders();
    } else if (action === "confirm-rename-folder") {
      const fid = el.getAttribute("data-folder-id");
      const input = shadow.getElementById("rename-folder-input");
      const name = input ? input.value.trim().slice(0, 40) : "";
      const folder = state.vault.folders.find((f) => f.id === fid);
      if (folder && name) {
        folder.name = name;
        state.renamingFolderId = null;
        await saveVaultToExtension();
        renderVaultContent();
      }
    } else if (action === "delete-folder") {
      const fid = el.getAttribute("data-folder-id");
      if (state.confirmAction !== "delete-folder") {
        state.confirmAction = "delete-folder";
        renderVaultFolders();
        return;
      }
      state.vault.folders = state.vault.folders.filter((f) => f.id !== fid);
      state.vaultFilter = "all";
      state.confirmAction = null;
      await saveVaultToExtension();
      renderVaultContent();
      showToast(T.toastFolderDeleted);
    }
  });

  elVaultFolders.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    if (e.target && e.target.id === "new-folder-name") {
      e.preventDefault();
      const btn = elVaultFolders.querySelector('[data-action="confirm-create-folder"]');
      if (btn) btn.click();
    } else if (e.target && e.target.id === "rename-folder-input") {
      e.preventDefault();
      const btn = elVaultFolders.querySelector('[data-action="confirm-rename-folder"]');
      if (btn) btn.click();
    }
  });

  elVaultBulkBar.addEventListener("change", (e) => {
    if (e.target && e.target.id === "vault-select-all") {
      const visible = getFilteredChats();
      if (e.target.checked) {
        for (const c of visible) state.selectedIds.add(c.id);
      } else {
        for (const c of visible) state.selectedIds.delete(c.id);
      }
      state.confirmAction = null;
      renderVaultBulkAndList();
    }
  });

  elVaultBulkBar.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-action");
    if (action === "bulk-archive") {
      if (state.confirmAction !== "archive") {
        state.confirmAction = "archive";
        renderVaultBulkAndList();
      } else {
        runBulkPatch("archive");
      }
    } else if (action === "bulk-delete") {
      if (state.confirmAction !== "delete") {
        state.confirmAction = "delete";
        renderVaultBulkAndList();
      } else {
        runBulkPatch("delete");
      }
    }
  });

  elVaultList.addEventListener("change", (e) => {
    const cb = e.target.closest('[data-action="toggle-select"]');
    if (cb) {
      const id = cb.getAttribute("data-chat-id");
      if (cb.checked) state.selectedIds.add(id);
      else state.selectedIds.delete(id);
      state.confirmAction = null;
      renderVaultBulkAndList();
      return;
    }
    const sel = e.target.closest('[data-action="assign-chat"]');
    if (sel) {
      const id = sel.getAttribute("data-chat-id");
      assignChatToFolder(id, sel.value);
    }
  });

  elVaultList.addEventListener("click", (e) => {
    const btn = e.target.closest('[data-action="load-more"]');
    if (btn) {
      fetchConversations({ append: true });
    }
  });

  // ============================================================================
  // 8. Conversation Export (Markdown / JSON / PNG Long Image + DOM Fallback)
  // ============================================================================

  function scrapeConversationFromDom() {
    const nodes = Array.from(document.querySelectorAll("[data-message-author-role]"));
    const messages = [];
    for (const el of nodes) {
      const role = el.getAttribute("data-message-author-role");
      if (role !== "user" && role !== "assistant") continue;
      const text = (el.innerText || el.textContent || "").trim();
      if (!text) continue;
      messages.push({
        id: el.getAttribute("data-message-id") || "",
        role,
        model: el.getAttribute("data-message-model-slug") || null,
        createdAt: null,
        text
      });
    }
    const rawTitle = (document.title || "").replace(/\s*[-|·]\s*ChatGPT\s*$/i, "").trim();
    return {
      title: rawTitle || "ChatGPT Conversation",
      conversation_id: getCurrentConversationId(),
      __linearMessages: messages
    };
  }

  async function loadCurrentConversationPayload() {
    const id = getCurrentConversationId();
    if (id) {
      try {
        const res = await chatgptApiFetch(`/backend-api/conversation/${encodeURIComponent(id)}`, { method: "GET" });
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data === "object" && data.mapping) {
            if (!data.conversation_id) data.conversation_id = id;
            return data;
          }
        }
      } catch {
        // fall through to DOM fallback
      }
    }
    return scrapeConversationFromDom();
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1500);
  }

  function svgToPngBlob(svg, width, height) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const scale = height * 2 <= 14000 ? 2 : 1;
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(width * scale);
          canvas.height = Math.round(height * scale);
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Canvas context unavailable"));
            return;
          }
          ctx.fillStyle = "#fafafa";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error("PNG encoding failed"));
          }, "image/png");
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error("SVG image load failed"));
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    });
  }

  async function exportCurrentConversation(format = "markdown") {
    const fmt = String(format || "markdown").toLowerCase();
    try {
      const conversation = await loadCurrentConversationPayload();
      const msgs = extractLinearMessages(conversation);
      if (msgs.length === 0) {
        showToast(T.toastExportEmpty, true);
        return { ok: false, error: "empty" };
      }

      const base = sanitizeFilename(conversation && conversation.title);

      if (fmt === "json") {
        const json = conversationToJson(conversation);
        triggerDownload(new Blob([json], { type: "application/json;charset=utf-8" }), `${base}.json`);
        showToast(T.toastExported("json"));
        return { ok: true };
      }

      if (fmt === "png") {
        const { svg, width, height } = conversationToSvg(conversation);
        const blob = await svgToPngBlob(svg, width, height);
        triggerDownload(blob, `${base}.png`);
        showToast(T.toastExported("png"));
        return { ok: true };
      }

      const md = conversationToMarkdown(conversation);
      triggerDownload(new Blob([md], { type: "text/markdown;charset=utf-8" }), `${base}.md`);
      showToast(T.toastExported("markdown"));
      return { ok: true };
    } catch {
      showToast(T.toastExportFail, true);
      return { ok: false, error: "failed" };
    }
  }

  // ============================================================================
  // 9. ChatGPT Composer Interaction (Shared by Message Queue & Web Clipper)
  // ============================================================================

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function isChatGptGenerating() {
    const stopBtn = document.querySelector(
      '[data-testid="stop-button"], form button[aria-label*="Stop"], main button[aria-label*="Stop generating"], main button[aria-label*="Stop streaming"], form button[aria-label*="停止"]'
    );
    return Boolean(stopBtn && stopBtn.offsetParent !== null);
  }

  function findComposer() {
    return (
      document.querySelector("#prompt-textarea") ||
      document.querySelector('div[contenteditable="true"][id="prompt-textarea"]') ||
      document.querySelector('textarea[name="prompt-textarea"]') ||
      document.querySelector('form [contenteditable="true"]')
    );
  }

  function findSendButton() {
    const candidates = [
      '[data-testid="send-button"]',
      'form button[data-testid="send-button"]',
      'form button[aria-label*="Send"]',
      'form button[aria-label*="发送"]',
      'form button[type="submit"]'
    ];
    for (const sel of candidates) {
      const btn = document.querySelector(sel);
      if (btn && !btn.disabled && btn.getAttribute("aria-disabled") !== "true") {
        return btn;
      }
    }
    return null;
  }

  function setComposerText(composer, text) {
    composer.focus();

    if (composer.tagName === "TEXTAREA" || composer.tagName === "INPUT") {
      const proto = composer.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (setter) setter.call(composer, text);
      else composer.value = text;
      composer.dispatchEvent(new Event("input", { bubbles: true }));
      composer.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }

    // ProseMirror / contenteditable composer
    composer.innerHTML = "";
    const lines = String(text).split("\n");
    for (const line of lines) {
      const p = document.createElement("p");
      if (line.length === 0) {
        p.appendChild(document.createElement("br"));
      } else {
        p.textContent = line;
      }
      composer.appendChild(p);
    }

    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(composer);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    } catch {
      // ignore selection failures
    }

    composer.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        cancelable: true,
        inputType: "insertText",
        data: text
      })
    );
  }

  async function fillComposerAndSend(text) {
    const composer = findComposer();
    if (!composer) return false;

    setComposerText(composer, text);

    // Wait up to 2.4s for ChatGPT's React state to enable the send button
    for (let i = 0; i < 20; i++) {
      await sleep(120);
      const sendBtn = findSendButton();
      if (sendBtn) {
        sendBtn.click();
        return true;
      }
    }

    // Fallback: press Enter inside composer
    composer.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true
      })
    );
    return true;
  }

  // ============================================================================
  // 10. Message Queue (Prompt Queue)
  // ============================================================================

  function renderQueue() {
    const shouldShow = state.queueOpen;
    if (!shouldShow) {
      elQueueTray.classList.add("hidden");
      return;
    }
    elQueueTray.classList.remove("hidden");

    const generating = isChatGptGenerating();
    const statusText = state.queuePaused
      ? T.queuePaused
      : generating || state.queueSending
        ? T.queueRunning
        : T.queueIdle;
    const statusClass = state.queuePaused
      ? "paused"
      : generating || state.queueSending
        ? "running"
        : "";

    elQueueHeader.innerHTML = `
      <div class="queue-title-wrap">
        <span>${escapeHtml(T.queueTitle)}</span>
        <span class="queue-status ${statusClass}">${escapeHtml(statusText)}</span>
      </div>
      <div style="display:flex;align-items:center;gap:4px;">
        <button class="btn-ghost" data-action="queue-pause" type="button">${escapeHtml(state.queuePaused ? T.resume : T.pause)}</button>
        ${state.queue.length > 0 ? `<button class="btn-ghost" data-action="queue-clear" type="button">${escapeHtml(T.clear)}</button>` : ""}
        <button class="btn-ghost" data-action="queue-close" type="button">×</button>
      </div>
    `;

    if (state.queue.length === 0) {
      elQueueList.innerHTML = `<div class="queue-empty">${escapeHtml(T.queueEmpty)}</div>`;
      return;
    }

    elQueueList.innerHTML = state.queue
      .map(
        (item, idx) => `
          <div class="queue-item">
            <span class="queue-idx">#${idx + 1}</span>
            <span class="queue-text" title="${escapeHtml(item.text)}">${escapeHtml(item.text)}</span>
            <button class="queue-del" data-action="queue-remove" data-id="${escapeHtml(item.id)}" type="button" aria-label="Remove">×</button>
          </div>
        `
      )
      .join("");
  }

  function enqueuePrompt(raw) {
    const text = String(raw || "").trim();
    if (!text) return;
    state.queue.push({ id: `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`, text });
    elQueueInput.value = "";
    renderHud();
    renderQueue();
    pumpQueue();
  }

  async function waitForGenerationCycle() {
    // Phase 1: wait up to 6s for stop button to appear (generation started)
    let sawGenerating = false;
    for (let i = 0; i < 30; i++) {
      if (isChatGptGenerating()) {
        sawGenerating = true;
        break;
      }
      await sleep(200);
    }

    // Phase 2: if generation started, wait until stop button disappears stably for 1.2s
    if (sawGenerating) {
      let idleStreak = 0;
      const maxWaitMs = 10 * 60 * 1000;
      const startMs = Date.now();
      while (Date.now() - startMs < maxWaitMs) {
        await sleep(400);
        if (isChatGptGenerating()) {
          idleStreak = 0;
        } else {
          idleStreak += 400;
          if (idleStreak >= 1200) break;
        }
      }
    } else {
      // Even if stop button flashed too fast, wait briefly before next prompt
      await sleep(1200);
    }
  }

  async function pumpQueue() {
    if (state.queueSending || state.queuePaused || state.queue.length === 0) return;
    if (isChatGptGenerating()) {
      if (state.queueOpen) renderQueue();
      return;
    }

    const next = state.queue.shift();
    if (!next) return;

    state.queueSending = true;
    renderHud();
    renderQueue();

    try {
      const sent = await fillComposerAndSend(next.text);
      if (!sent) {
        state.queue.unshift(next);
        state.queuePaused = true;
        showToast(T.toastQueueNoBox, true);
        return;
      }
      await waitForGenerationCycle();
    } finally {
      state.queueSending = false;
      renderHud();
      renderQueue();
      if (!state.queuePaused && state.queue.length > 0) {
        setTimeout(pumpQueue, 300);
      }
    }
  }

  elQueueAddBtn.addEventListener("click", () => enqueuePrompt(elQueueInput.value));
  elQueueInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      enqueuePrompt(elQueueInput.value);
    }
  });

  elQueueHeader.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-action");
    if (action === "queue-pause") {
      state.queuePaused = !state.queuePaused;
      renderQueue();
      if (!state.queuePaused) pumpQueue();
    } else if (action === "queue-clear") {
      state.queue = [];
      renderHud();
      renderQueue();
    } else if (action === "queue-close") {
      state.queueOpen = false;
      renderHud();
      renderQueue();
    }
  });

  elQueueList.addEventListener("click", (e) => {
    const btn = e.target.closest('[data-action="queue-remove"]');
    if (!btn) return;
    const id = btn.getAttribute("data-id");
    state.queue = state.queue.filter((item) => item.id !== id);
    renderHud();
    renderQueue();
  });

  // Watch DOM changes + lightweight tick to drive queue & sync current chat URL
  let lastGeneratingState = false;
  const domObserver = new MutationObserver(() => {
    const gen = isChatGptGenerating();
    if (gen !== lastGeneratingState) {
      lastGeneratingState = gen;
      if (state.queueOpen) renderQueue();
      if (!gen && state.queue.length > 0 && !state.queuePaused && !state.queueSending) {
        pumpQueue();
      }
    }
  });
  if (document.body) {
    domObserver.observe(document.body, { childList: true, subtree: true });
  }

  setInterval(() => {
    mountHost();
    if (location.pathname !== state.lastPathname) {
      state.lastPathname = location.pathname;
      if (state.vaultOpen) renderVaultContent();
    }
    if (state.queue.length > 0 && !state.queuePaused && !state.queueSending && !isChatGptGenerating()) {
      pumpQueue();
    }
  }, 1000);

  // ============================================================================
  // 11. One-Shot Web / YouTube Clipper Auto-Fill (?p2g_clip=1)
  // ============================================================================

  let clipChecking = false;

  async function waitForComposer(timeoutMs = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const box = findComposer();
      if (box) return box;
      await sleep(250);
    }
    return null;
  }

  function stripClipQueryParam() {
    try {
      const url = new URL(location.href);
      if (url.searchParams.has("p2g_clip")) {
        url.searchParams.delete("p2g_clip");
        history.replaceState(history.state, "", url.pathname + url.search + url.hash);
      }
    } catch {
      // ignore
    }
  }

  async function checkPendingClip() {
    if (clipChecking) return;
    clipChecking = true;
    try {
      const params = new URLSearchParams(location.search);
      const hasFlag = params.get("p2g_clip") === "1";
      const res = await safeSendMessage({ type: "clip:consume" });
      if (hasFlag) stripClipQueryParam();

      const prompt = res && typeof res.prompt === "string" ? res.prompt.trim() : "";
      if (!prompt) return;

      const box = await waitForComposer(15000);
      if (!box) {
        showToast(T.toastClipNoBox, true);
        return;
      }
      await sleep(200);
      const sent = await fillComposerAndSend(prompt);
      if (sent) showToast(T.toastClipSent);
      else showToast(T.toastClipNoBox, true);
    } finally {
      clipChecking = false;
    }
  }

  // ============================================================================
  // 12. Probe Bridge, Runtime Message Listener & Lifecycle Hooks
  // ============================================================================

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || data.source !== "pay2gpt-probe" || data.type !== "probe:update") return;

    const powDifficulty =
      typeof data.powDifficulty === "string" && data.powDifficulty.trim()
        ? data.powDifficulty.trim()
        : state.degrade.powDifficulty;
    const reqModel =
      typeof data.reqModel === "string" && data.reqModel.trim() ? data.reqModel.trim() : state.degrade.reqModel;
    const runModel =
      typeof data.runModel === "string" && data.runModel.trim() ? data.runModel.trim() : state.degrade.runModel;
    const persona =
      typeof data.persona === "string" && data.persona.trim() ? data.persona.trim() : state.degrade.persona;

    state.degrade = evaluateDegrade({
      powDifficulty,
      reqModel,
      runModel,
      persona,
      updatedAt: Date.now()
    });
    renderHud();

    const forward = { type: "probe:update" };
    if (typeof data.powDifficulty === "string" && data.powDifficulty.trim()) {
      forward.powDifficulty = data.powDifficulty.trim();
    }
    if (typeof data.reqModel === "string" && data.reqModel.trim()) {
      forward.reqModel = data.reqModel.trim();
    }
    if (typeof data.runModel === "string" && data.runModel.trim()) {
      forward.runModel = data.runModel.trim();
    }
    if (typeof data.persona === "string" && data.persona.trim()) {
      forward.persona = data.persona.trim();
    }

    safeSendMessage(forward).then((res) => {
      if (res && (res.degrade || res.usage || res.account || res.settings)) {
        applyDashboardPayload(res);
      }
    });
  });

  if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message.type !== "string") return false;

      if (message.type === "dashboard:updated" || message.type === "settings:updated") {
        applyDashboardPayload(message);
        sendResponse({ ok: true });
        return false;
      }

      if (message.type === "chat:toggle-vault") {
        toggleVaultDrawer(typeof message.open === "boolean" ? message.open : undefined).then(() => {
          sendResponse({ ok: true, open: state.vaultOpen });
        });
        return true;
      }

      if (message.type === "chat:export") {
        exportCurrentConversation(message.format || "markdown").then(sendResponse);
        return true;
      }

      if (message.type === "workspace:prompt") {
        showWorkspacePrompt({
          personalAccountId: message.personalAccountId || null,
          autoResume: Boolean(message.autoResume)
        });
        sendResponse({ ok: true });
        return false;
      }

      if (message.type === "workspace:dismiss") {
        dismissWorkspacePrompt();
        sendResponse({ ok: true });
        return false;
      }

      return false;
    });
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      refreshDashboard(false);
    }
  });

  window.addEventListener("focus", () => {
    checkPendingClip();
  });

  setInterval(() => {
    if (!document.hidden) refreshDashboard(false);
  }, 3 * 60 * 1000);

  // Initial boot
  renderHud();
  refreshDashboard(true);
  checkPendingClip();
})();
