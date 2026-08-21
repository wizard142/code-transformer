/**
 * Multi-provider AI client with browser-side configuration.
 * Keys remain in localStorage and are sent only to the selected provider.
 */

const GEMINI_API = "https://generativelanguage.googleapis.com/v1beta";
const GROQ_API = "https://api.groq.com/openai/v1";
const OPENROUTER_API = "https://openrouter.ai/api/v1";
const TEST_PROMPT = "Reply with exactly: ok";

export const MODES = [
  {
    id: "comment",
    label: "Add comments",
    icon: "💬",
    description: "Inline comment on every line",
    buildPrompt: (code) =>
      `You are a code documentation expert. Add a clear, concise inline comment (using the correct comment syntax for the detected language) to EVERY line that contains logic or meaningful operations. Skip blank lines and lines that are already comments. Return ONLY the commented code — no explanation, no markdown fences, no backticks.

Code:
${code}`,
  },
  {
    id: "explain",
    label: "Explain in English",
    icon: "📖",
    description: "Plain-English breakdown of what the code does",
    buildPrompt: (code) =>
      `You are a patient, clear programming teacher. Explain the following code in plain English for someone who may not know this language. Cover: what the code does overall, then walk through the key sections/logic step by step. Use simple language. Do NOT show raw code — describe it in words. Be thorough but concise.

Code:
${code}`,
  },
  {
    id: "optimize",
    label: "Optimize",
    icon: "🚀",
    description: "Rewrite for speed, clarity, and best practices",
    buildPrompt: (code) =>
      `You are a senior software engineer. Optimize the following code for performance, readability, and best practices. Return the optimized code FIRST (no markdown fences, no backticks), then after a line containing exactly "---CHANGES---", list the specific improvements you made as a numbered list, one per line. Be concrete about what changed and why.

Code:
${code}`,
  },
];

function configuredKey(config, providerId) {
  return config[`${providerId}Key`]?.trim();
}

function formatError(provider, status, message, model) {
  const detail = message || "The provider returned an unspecified error.";
  if (status === 401) {
    return `${provider}: API key rejected. Check that the key is active, copied completely, and belongs to this provider.`;
  }
  if (status === 403) {
    return `${provider}: request not permitted. Check key permissions, account access, and browser/referrer restrictions.`;
  }
  if (status === 404) {
    return `${provider}: model “${model}” is not available. Use Refresh models in Settings, choose a listed model, then try again.`;
  }
  if (status === 429) {
    return `${provider}: rate limit or quota reached. Wait briefly, check your account limits, or let the next provider run.`;
  }
  return `${provider} ${status}: ${detail}`;
}

async function responseError(provider, res, model) {
  const payload = await res.json().catch(() => null);
  const message = payload?.error?.message || payload?.message || res.statusText;
  throw new Error(formatError(provider, res.status, message, model));
}

function networkError(provider, err) {
  if (err instanceof TypeError) {
    return new Error(
      `${provider}: network or browser-policy error. Check your connection and, for local services, the allowed browser origin.`
    );
  }
  return err;
}

async function requestJson(provider, url, options, model) {
  try {
    const res = await fetch(url, options);
    if (!res.ok) await responseError(provider, res, model);
    return res.json();
  } catch (err) {
    throw networkError(provider, err);
  }
}

async function callGemini(prompt, config) {
  const key = configuredKey(config, "gemini");
  if (!key) throw new Error("Gemini: no API key configured.");

  const model = config.geminiModel || "gemini-2.5-flash";
  const data = await requestJson(
    "Gemini",
    `${GEMINI_API}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 2048, temperature: 0.2 },
      }),
    },
    model
  );

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini returned an empty response. Try a different model or a shorter snippet.");
  return text.trim();
}

async function callGroq(prompt, config) {
  const key = configuredKey(config, "groq");
  if (!key) throw new Error("Groq: no API key configured.");

  const model = config.groqModel || "llama-3.3-70b-versatile";
  const data = await requestJson(
    "Groq",
    `${GROQ_API}/chat/completions`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 2048,
        temperature: 0.2,
      }),
    },
    model
  );

  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error("Groq returned an empty response. Try a different model or shorter input.");
  return text.trim();
}

async function callOpenRouter(prompt, config) {
  const key = configuredKey(config, "openrouter");
  if (!key) throw new Error("OpenRouter: no API key configured.");

  const model = config.openRouterModel || "openai/gpt-oss-20b:free";
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${key}`,
  };

  // Attribution is useful on http(s) deployments but can be brittle for file:// previews.
  if (window.location.protocol === "http:" || window.location.protocol === "https:") {
    headers["HTTP-Referer"] = window.location.href;
    headers["X-Title"] = "Code Transformer";
  }

  const data = await requestJson(
    "OpenRouter",
    `${OPENROUTER_API}/chat/completions`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 2048,
        temperature: 0.2,
      }),
    },
    model
  );

  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error("OpenRouter returned an empty response. Check the selected model and account limits.");
  return text.trim();
}

async function callOllama(prompt, config) {
  const base = (config.ollamaUrl || "http://localhost:11434").trim().replace(/\/$/, "");
  const model = config.ollamaModel?.trim() || "llama3.2";
  const data = await requestJson(
    "Ollama",
    `${base}/api/generate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        options: { temperature: 0.2, num_predict: 2048 },
      }),
    },
    model
  );

  const text = data.response;
  if (!text) throw new Error("Ollama returned an empty response. Confirm that the selected model is installed.");
  return text.trim();
}

export const PROVIDERS = {
  gemini: {
    id: "gemini",
    name: "Gemini",
    label: "Google Gemini",
    color: "#4285f4",
    freeUrl: "https://aistudio.google.com/apikey",
    keyPlaceholder: "AIza...",
    defaultModel: "gemini-2.5-flash",
    models: ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro"],
    call: callGemini,
    requiresKey: true,
  },
  groq: {
    id: "groq",
    name: "Groq",
    label: "Groq",
    color: "#f55036",
    freeUrl: "https://console.groq.com/keys",
    keyPlaceholder: "gsk_...",
    defaultModel: "llama-3.3-70b-versatile",
    models: ["llama-3.3-70b-versatile", "openai/gpt-oss-20b", "openai/gpt-oss-120b", "groq/compound-mini"],
    call: callGroq,
    requiresKey: true,
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    label: "OpenRouter",
    color: "#6366f1",
    freeUrl: "https://openrouter.ai/keys",
    keyPlaceholder: "sk-or-...",
    defaultModel: "openai/gpt-oss-20b:free",
    models: ["openai/gpt-oss-20b:free", "cohere/north-mini-code:free", "google/gemma-4-31b-it:free", "nvidia/nemotron-3.5-lightning:free"],
    call: callOpenRouter,
    requiresKey: true,
  },
  ollama: {
    id: "ollama",
    name: "Ollama",
    label: "Ollama (local)",
    color: "#22c55e",
    freeUrl: "https://ollama.com",
    keyPlaceholder: "No key needed",
    defaultModel: "llama3.2",
    models: ["llama3.2", "qwen2.5-coder", "codellama", "mistral", "gemma2"],
    call: callOllama,
    requiresKey: false,
  },
};

export const PROVIDER_ORDER = ["gemini", "groq", "openrouter", "ollama"];

function uniqueModels(models) {
  return [...new Set(models.filter(Boolean))];
}

/** Fetches models from each provider’s documented catalog endpoint. */
export async function getProviderModels(id, config) {
  const provider = PROVIDERS[id];
  if (!provider) throw new Error("Unknown provider.");

  // OpenRouter publishes its model catalog publicly; the other hosted catalogs require the user's key.
  if (provider.requiresKey && id !== "openrouter" && !configuredKey(config, id)) {
    throw new Error(`${provider.name}: add an API key before refreshing models.`);
  }

  if (id === "gemini") {
    const key = configuredKey(config, id);
    const data = await requestJson(
      "Gemini",
      `${GEMINI_API}/models?key=${encodeURIComponent(key)}`,
      { headers: { "Content-Type": "application/json" } }
    );
    return uniqueModels(
      (data.models || [])
        .filter((model) => model.supportedGenerationMethods?.includes("generateContent"))
        .map((model) => model.name?.replace(/^models\//, ""))
    );
  }

  if (id === "groq") {
    const data = await requestJson(
      "Groq",
      `${GROQ_API}/models`,
      { headers: { Authorization: `Bearer ${configuredKey(config, id)}` } }
    );
    return uniqueModels((data.data || []).map((model) => model.id));
  }

  if (id === "openrouter") {
    const data = await requestJson("OpenRouter", `${OPENROUTER_API}/models`, {});
    const freeTextModels = (data.data || [])
      .filter((model) => model.id?.endsWith(":free"))
      .filter((model) => model.architecture?.input_modalities?.includes("text"))
      .filter((model) => model.architecture?.output_modalities?.includes("text"))
      .map((model) => model.id);
    return uniqueModels(freeTextModels);
  }

  const base = (config.ollamaUrl || "http://localhost:11434").trim().replace(/\/$/, "");
  const data = await requestJson("Ollama", `${base}/api/tags`, {});
  return uniqueModels((data.models || []).map((model) => model.name));
}

/** Sends a deliberately tiny request to validate the current key, model, and connection. */
export async function testProvider(id, config) {
  const provider = PROVIDERS[id];
  if (!provider) throw new Error("Unknown provider.");
  const text = await provider.call(TEST_PROMPT, config);
  return { provider: id, text };
}

/** Tries configured providers in priority order and returns the first response. */
export async function runWithFallback(prompt, config, onAttempt) {
  const order = config.providerOrder || PROVIDER_ORDER;
  const errors = [];

  for (const id of order) {
    const provider = PROVIDERS[id];
    if (!provider) continue;

    if (provider.requiresKey && !configuredKey(config, id)) {
      errors.push({ provider: id, error: "No API key configured" });
      continue;
    }

    try {
      onAttempt?.(id);
      const text = await provider.call(prompt, config);
      return { text, provider: id };
    } catch (err) {
      errors.push({ provider: id, error: err.message });
      console.warn(`[${id}] failed:`, err.message);
    }
  }

  const summary = errors
    .map((entry) => `• ${PROVIDERS[entry.provider]?.name || entry.provider}: ${entry.error}`)
    .join("\n");
  throw new Error(`No provider completed the request:\n${summary}`);
}

const STORAGE_KEY = "code-transformer-config";

function migrateConfig(config) {
  const next = { ...config };
  const staleGemini = ["gemini-1.5-flash", "gemini-1.5-pro", "gemini-2.0-flash"];
  const staleGroq = ["llama-3.1-8b-instant", "mixtral-8x7b-32768", "gemma2-9b-it"];
  const staleOpenRouter = [
    "meta-llama/llama-3.3-70b-instruct:free",
    "google/gemma-3-27b-it:free",
    "mistralai/mistral-7b-instruct:free",
    "qwen/qwen-2.5-72b-instruct:free",
  ];

  if (staleGemini.includes(next.geminiModel)) next.geminiModel = PROVIDERS.gemini.defaultModel;
  if (staleGroq.includes(next.groqModel)) next.groqModel = PROVIDERS.groq.defaultModel;
  if (staleOpenRouter.includes(next.openRouterModel)) next.openRouterModel = PROVIDERS.openrouter.defaultModel;
  return next;
}

export function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? migrateConfig(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

export function saveConfig(config) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(migrateConfig(config)));
  } catch {
    // Storage is unavailable or blocked; the current session can still use the values.
  }
}
