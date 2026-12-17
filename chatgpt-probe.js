(() => {
  "use strict";

  if (window.__p2gProbeInstalled) return;
  try {
    Object.defineProperty(window, "__p2gProbeInstalled", {
      value: true,
      configurable: false,
      enumerable: false,
      writable: false
    });
  } catch {
    window.__p2gProbeInstalled = true;
  }

  const origFetch = window.fetch;
  if (typeof origFetch !== "function") return;

  const SENTINEL_RE = /\/backend-(?:api|anon)\/sentinel\/chat-requirements(?:\/prepare)?(?:[/?#]|$)/i;
  const CONVERSATION_RE = /\/backend-api\/(?:f\/)?conversation(?:\?.*)?$/i;
  const RESOLVED_MODEL_SLUG_RE = /"resolved_model_slug"\s*:\s*"([^"\\]{1,80})"/;
  const MODEL_SLUG_RE = /"model_slug"\s*:\s*"([^"\\]{1,80})"/;
  const DEFAULT_MODEL_SLUG_RE = /"default_model_slug"\s*:\s*"([^"\\]{1,80})"/;
  const MAX_STREAM_BYTES = 65536;
  const STREAM_TIMEOUT_MS = 15000;

  function postProbe(payload) {
    try {
      window.postMessage(
        Object.assign({ source: "pay2gpt-probe", type: "probe:update" }, payload),
        window.location.origin
      );
    } catch {
      // Never propagate observer errors to page code.
    }
  }

  function extractUrl(input) {
    try {
      if (typeof input === "string") return input;
      if (input instanceof URL) return input.href;
      if (input && typeof input.url === "string") return input.url;
    } catch {
      // ignore
    }
    return "";
  }

  function extractMethod(input, init) {
    try {
      const m = (init && init.method) || (input && typeof input === "object" && input.method) || "GET";
      return String(m).toUpperCase();
    } catch {
      return "GET";
    }
  }

  function extractReqModel(input, init) {
    try {
      const rawBody = init && init.body;
      if (typeof rawBody === "string" && rawBody.length > 0) {
        const parsed = JSON.parse(rawBody);
        if (parsed && typeof parsed.model === "string" && parsed.model.trim()) {
          return Promise.resolve(parsed.model.trim());
        }
        return Promise.resolve(null);
      }
      if (!rawBody && typeof Request !== "undefined" && input instanceof Request) {
        return input
          .clone()
          .text()
          .then((txt) => {
            if (!txt) return null;
            const parsed = JSON.parse(txt);
            return parsed && typeof parsed.model === "string" && parsed.model.trim()
              ? parsed.model.trim()
              : null;
          })
          .catch(() => null);
      }
    } catch {
      // ignore
    }
    return Promise.resolve(null);
  }

  function observeSentinelResponse(res) {
    try {
      if (!res || !res.ok || typeof res.clone !== "function") return;
      res
        .clone()
        .json()
        .then((data) => {
          const diff = data && data.proofofwork && data.proofofwork.difficulty;
          const persona = typeof data?.persona === "string" && data.persona.trim() ? data.persona.trim() : null;
          const payload = {};
          if (typeof diff === "string" && diff.trim()) payload.powDifficulty = diff.trim();
          if (persona) payload.persona = persona;
          if (payload.powDifficulty || payload.persona) {
            postProbe(payload);
          }
        })
        .catch(() => {});
    } catch {
      // ignore
    }
  }

  async function observeConversationResponse(res, reqModelPromise) {
    let reader = null;
    let timer = null;
    try {
      const reqModel = await reqModelPromise.catch(() => null);
      let resolvedModel = null;
      let concreteModelSlug = null;
      let anyModelSlug = null;
      let fallbackModel = null;

      if (res && res.ok && typeof res.clone === "function") {
        const cloned = res.clone();
        if (cloned.body && typeof cloned.body.getReader === "function") {
          reader = cloned.body.getReader();
          const decoder = new TextDecoder("utf-8");
          let bytesRead = 0;
          let bytesAfterConcreteSlug = 0;
          let textBuf = "";
          let timedOut = false;

          timer = setTimeout(() => {
            timedOut = true;
            try {
              if (reader) reader.cancel().catch(() => {});
            } catch {
              // ignore
            }
          }, STREAM_TIMEOUT_MS);

          while (!timedOut && bytesRead < MAX_STREAM_BYTES) {
            const chunk = await reader.read();
            if (!chunk || chunk.done) break;
            let chunkBytes = 0;
            if (chunk.value) {
              chunkBytes = chunk.value.byteLength || chunk.value.length || 0;
              bytesRead += chunkBytes;
              textBuf += decoder.decode(chunk.value, { stream: true });
            }

            const resolved = RESOLVED_MODEL_SLUG_RE.exec(textBuf);
            if (resolved && resolved[1]) {
              resolvedModel = resolved[1].trim();
              break;
            }

            const direct = MODEL_SLUG_RE.exec(textBuf);
            if (direct && direct[1]) {
              const slug = direct[1].trim();
              if (!anyModelSlug) anyModelSlug = slug;
              if (!concreteModelSlug && slug.toLowerCase() !== "auto") {
                concreteModelSlug = slug;
              }
            }

            if (!fallbackModel) {
              const fb = DEFAULT_MODEL_SLUG_RE.exec(textBuf);
              if (fb && fb[1]) fallbackModel = fb[1].trim();
            }

            // If we already observed a non-auto model_slug, allow a small window for resolved_model_slug
            // in case it sits just across a chunk boundary, then stop reading.
            if (concreteModelSlug) {
              bytesAfterConcreteSlug += chunkBytes;
              if (bytesAfterConcreteSlug >= 2048) break;
            }

            // Keep tail large enough to avoid splitting JSON keys across chunks, without holding large payloads.
            if (textBuf.length > 4096) {
              textBuf = textBuf.slice(-1024);
            }
          }
        }
      }

      const finalRunModel = resolvedModel || concreteModelSlug || anyModelSlug || fallbackModel || null;
      if (reqModel || finalRunModel) {
        const payload = {};
        if (reqModel) payload.reqModel = reqModel;
        if (finalRunModel) payload.runModel = finalRunModel;
        postProbe(payload);
      }
    } catch {
      // Never affect page execution.
    } finally {
      if (timer) clearTimeout(timer);
      if (reader) {
        try {
          reader.cancel().catch(() => {});
        } catch {
          // ignore
        }
      }
    }
  }

  window.fetch = function p2gFetchObserver(input, init) {
    let url = "";
    let isSentinel = false;
    let isConversationPost = false;
    let reqModelPromise = null;

    try {
      url = extractUrl(input);
      if (url) {
        if (SENTINEL_RE.test(url)) {
          isSentinel = true;
        } else if (CONVERSATION_RE.test(url) && extractMethod(input, init) === "POST") {
          isConversationPost = true;
          reqModelPromise = extractReqModel(input, init);
        }
      }
    } catch {
      isSentinel = false;
      isConversationPost = false;
    }

    const fetchPromise = origFetch.apply(this, arguments);

    if (isSentinel || isConversationPost) {
      try {
        fetchPromise
          .then((res) => {
            if (isSentinel) observeSentinelResponse(res);
            if (isConversationPost) observeConversationResponse(res, reqModelPromise);
          })
          .catch(() => {});
      } catch {
        // ignore
      }
    }

    return fetchPromise;
  };
})();
