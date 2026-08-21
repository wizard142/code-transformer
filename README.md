# Code Transformer 🔧

An AI-powered code tool that lets you paste any code and instantly **comment it**, **explain it in plain English**, or **optimize it** — with automatic fallback across multiple AI providers.

## Features

- **Three transformation modes**
  - 💬 **Add comments** — adds inline comments to every meaningful line in the correct syntax for the language
  - 📖 **Explain in English** — plain-English walkthrough of what the code does, no jargon
  - 🚀 **Optimize** — rewrites for performance and best practices, with a list of what changed

- **Multi-provider with automatic fallback**
  - Tries providers in your configured priority order
  - If one fails (bad key, unavailable model, rate limit, or network error), it automatically tries the next
  - Shows which provider is being tried and which one succeeded
  - Lets you test a provider connection and refresh its current model list from Settings

- **Supports 4 AI providers**
  - 🔵 **Gemini** (Google AI Studio) — free tier available
  - 🔴 **Groq** — free tier, very fast inference
  - 🟣 **OpenRouter** — free tier with free models
  - 🟢 **Ollama** — fully local, no key needed

- **Language detection** — auto-detects Python, JavaScript, Java, C++, Rust, Go, PHP, Ruby, SQL
- **Settings panel** — configure keys, models, and provider priority order
- **Dark theme** — clean, minimal UI

---

## Do I need API keys?

You need at least one of the following:

| Provider | Key Required | Free Tier | Speed |
|----------|-------------|-----------|-------|
| [Gemini](https://aistudio.google.com/apikey) | Yes | ✅ Generous | Fast |
| [Groq](https://console.groq.com/keys) | Yes | ✅ Yes | Very fast |
| [OpenRouter](https://openrouter.ai/keys) | Yes | ✅ Free models available | Medium |
| [Ollama](https://ollama.com) | No | ✅ Fully free, runs locally | Depends on your hardware |

**Minimum setup:** Get one free key (Groq is the easiest) or install Ollama locally.

---

## Quick start

### 1. Clone and install

```bash
git clone https://github.com/YOUR_USERNAME/code-transformer.git
cd code-transformer
npm install
```

### 2. Run the dev server

```bash
npm run dev
```

Open http://localhost:5173 in your browser.

### 3. Add your API keys

Click **⚙️ Settings** in the top-right corner and paste in your API keys.  
Keys are saved to `localStorage` — they never leave your browser except when the app sends the selected key directly to its matching AI provider. Use **Test connection** in Settings after adding a key to verify the key, selected model, and browser/runtime setup without transforming your own code.

> **Gemini browser keys:** Google now requires an active, appropriately restricted key for browser usage. Create a current key in AI Studio and restrict it to your local/deployed app origin before testing it here.

---

## Provider setup

### Gemini (Google AI Studio)
1. Go to https://aistudio.google.com/apikey
2. Click **Create API key**
3. Paste it in Settings → Gemini API key

Recommended model: `gemini-2.5-flash`. If your account has access to newer models, use **Refresh models** in Settings to see the models currently available to your key.

---

### Groq
1. Go to https://console.groq.com/keys
2. Click **Create API Key**
3. Paste it in Settings → Groq API key

Recommended model: `llama-3.3-70b-versatile`. Provider model availability changes, so use **Refresh models** in Settings before switching models.

---

### OpenRouter
1. Go to https://openrouter.ai/keys
2. Create a key (free account, no credit card needed for free models)
3. Paste it in Settings → OpenRouter API key

Use a model ending in `:free` to avoid charges, e.g. `openai/gpt-oss-20b:free`. Free-model availability changes frequently, so use **Refresh models** in Settings to obtain the current list.

---

### Ollama (local, no key needed)
1. Install Ollama: https://ollama.com
2. Start the server:
   ```bash
   ollama serve
   ```
3. Pull a model:
   ```bash
   ollama pull llama3.2
   # or for code-specific:
   ollama pull codellama
   ollama pull qwen2.5-coder
   ```
4. In Settings, set the base URL to `http://localhost:11434`

> **Note:** Ollama is blocked by CORS in some browsers when running on localhost.  
> If you get CORS errors, set this env variable before starting Ollama:
> ```bash
> OLLAMA_ORIGINS="*" ollama serve
> ```

---

## Fallback logic

Providers are tried in the order shown in Settings. Use the up/down controls to change the priority.

```
Attempt 1: Gemini  →  success ✓  (used)
Attempt 1: Gemini  →  fail    ✗
Attempt 2: Groq    →  success ✓  (used)
```

A provider is skipped if:
- Its API key is not configured (for key-required providers)
- It returns an error (rate limit, invalid/restricted key, unavailable model, or network issue)

Ollama is always last in the default order as a local fallback.

---

## Build for production

```bash
npm run build
```

Output goes to `dist/`. Deploy to any static host (Vercel, Netlify, GitHub Pages, etc.).

> ⚠️ **API keys in production:** Keys are stored in `localStorage` and never sent to any server — only directly to the provider APIs from your browser. If you're deploying publicly, users will need to enter their own keys.

---

## Tech stack

- **React 18** + **Vite** — no backend, pure frontend
- **Vanilla CSS** — no UI library
- All API calls go directly from the browser to each provider's API

> **Production note:** Client-side keys are visible to the person using the browser. This design is convenient for personal/local use with the user’s own keys. For a public deployment where you fund usage or need to protect shared credentials, put provider calls behind a server-side proxy and store secrets there instead.

---

## Project structure

```
code-transformer/
├── src/
│   ├── main.jsx          # React entry point
│   ├── App.jsx           # Main UI
│   ├── Settings.jsx      # Settings panel
│   ├── providers.js      # All provider logic + fallback runner
│   └── index.css         # Global styles
├── index.html
├── vite.config.js
└── package.json
```

---

## Adding a new provider

1. Add a `callXxx(prompt, config)` function in `providers.js`
2. Add it to the `PROVIDERS` object with `id`, `name`, `color`, `models`, `call`, etc.
3. Add it to `PROVIDER_ORDER`
4. Add a key/model field in `Settings.jsx`

---

## License

MIT
