# Code Transformer API-Key Repair Report

## Conclusion

The app did not have one universal “API key bug.” Its direct browser requests are reachable: from the app origin, OpenRouter returned its public model catalog, while Groq and Gemini returned normal, readable authentication errors when no key was supplied. The main problem was **provider drift combined with weak diagnostics**. Several hard-coded model choices were stale, Gemini’s old default was no longer supported, and the UI turned different failures into one generic “all providers failed” result.

I repaired the project’s provider layer and Settings UI. The app now migrates stale saved model choices, uses current defaults, supports model refresh, and lets a user test a provider connection before attempting a full transformation. No API key was added to the source code or handled by this repair.

| Root cause | Evidence | Repair applied |
| --- | --- | --- |
| **Gemini default was stale** | The repository defaulted to `gemini-1.5-flash`; Google’s current model documentation no longer lists Gemini 1.5 as supported. [1] | Updated the default to `gemini-2.5-flash`, added a key-authenticated Gemini model refresh, and migrates stored legacy Gemini selections. |
| **Gemini browser-key policy changed** | Google documents that unrestricted/dormant standard keys can be blocked and requires appropriate key restrictions for browser use. [2] | Added visible browser-origin/referrer restriction guidance and provider-specific permission errors. |
| **OpenRouter free default had disappeared** | The original `meta-llama/llama-3.3-70b-instruct:free` no longer appeared in the live public free text-model catalog queried from the app origin. | Updated the default to `openai/gpt-oss-20b:free`, added a public live model refresh, and confirmed it returned 17 free text-model choices in the rebuilt UI. |
| **Groq alternatives were stale** | Groq’s current catalog no longer lists several alternatives hard-coded by the repository; the project’s default `llama-3.3-70b-versatile` is still used in Groq’s current text-generation documentation. [3] [4] | Retained the documented default, replaced stale alternatives, and added a key-authenticated active-model refresh. |
| **Local Ollama errors were opaque** | Ollama’s API contract is compatible, but it needs a running service, a pulled model, and an allowed browser origin. [5] [6] | Added Ollama model discovery and connection testing, plus local URL/origin setup guidance. |
| **Failures were lumped together** | The previous fallback summary did not distinguish a rejected key, missing model, quota, or local runtime failure. | Added actionable errors for 401, 403, 404, 429, network/browser-policy errors, and empty responses. |

## What changed

The repair updates `src/providers.js`, `src/Settings.jsx`, and `README.md`. The provider layer now has current defaults, saved-configuration migration, dynamic provider model catalogs, a tiny connection test, defensive URL handling, and more explicit error handling. Settings now offers **Refresh models** and **Test connection** for every provider, tells Gemini users about key restrictions, and explains the local Ollama origin requirement. The README now explains the revised workflow and the security boundary of direct browser keys.

> **Important:** A test with a real credential was deliberately not run because no user key was provided. Once you paste a key into the repaired app, click **Test connection** beside that provider. The app will tell you whether the remaining issue is the key, selected model, account permission/quota, or local runtime.

## Recommended validation sequence

Use a newly created or active Gemini key that is restricted to the browser origin where you run the app, then click **Refresh models** and **Test connection**. For OpenRouter, refresh the public model list, select a current `:free` model, add a key, and test it. For Groq, add a key, refresh the catalog, select an active model, and test it. For Ollama, run `ollama serve`, pull the selected model, and test the local connection; if the app is hosted away from localhost, set `OLLAMA_ORIGINS` to allow that host.

For a public production deployment, keep the new browser-first design only for users supplying their own keys. A server-side proxy is the better architecture for shared or funded credentials, because browser users can inspect client-side keys.

## References

[1]: https://ai.google.dev/gemini-api/docs/models "Gemini API model documentation"
[2]: https://ai.google.dev/gemini-api/docs/api-key "Using Gemini API keys"
[3]: https://console.groq.com/docs/models "Groq supported models"
[4]: https://console.groq.com/docs/text-chat "Groq text generation"
[5]: https://docs.ollama.com/faq "Ollama FAQ and CORS origins"
[6]: https://docs.ollama.com/api/generate "Ollama Generate API"
[7]: https://openrouter.ai/docs/guides/overview/models "OpenRouter Models API"
[8]: https://openrouter.ai/docs/api/api-reference/chat/create-a-chat-completion "OpenRouter Chat Completions API"
