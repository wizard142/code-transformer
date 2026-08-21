import { useState, useRef } from "react";
import { MODES, PROVIDERS, runWithFallback, loadConfig, saveConfig } from "./providers.js";
import Settings from "./Settings.jsx";

function detectLang(code) {
  if (/^\s*(def |import |from .+ import|print\()/m.test(code)) return "python";
  if (/(function |=>|const |let |var |console\.log)/m.test(code)) return "javascript";
  if (/(public static void|System\.out|import java\.)/m.test(code)) return "java";
  if (/(#include|int main\s*\(|cout|cin)/m.test(code)) return "c++";
  if (/(fn |let mut|println!|use std::)/m.test(code)) return "rust";
  if (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|DROP)\b/im.test(code)) return "sql";
  if (/(func |package main|import "fmt")/m.test(code)) return "go";
  if (/(<\?php|echo |namespace App)/m.test(code)) return "php";
  if (/(^\s*#.*ruby|def .+\n.*end$|puts |require ')/m.test(code)) return "ruby";
  return "code";
}

function providerColor(id) {
  return PROVIDERS[id]?.color || "#8b90a0";
}

export default function App() {
  const [code, setCode] = useState("");
  const [mode, setMode] = useState("comment");
  const [result, setResult] = useState(null);
  const [changes, setChanges] = useState(null);
  const [loading, setLoading] = useState(false);
  const [attemptingProvider, setAttemptingProvider] = useState(null);
  const [usedProvider, setUsedProvider] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [config, setConfig] = useState(loadConfig);

  const textareaRef = useRef(null);
  const selectedMode = MODES.find((m) => m.id === mode);
  const lang = code.trim() ? detectLang(code) : null;

  // Check if at least one provider is usable
  const hasAnyProvider =
    config.geminiKey?.trim() ||
    config.groqKey?.trim() ||
    config.openRouterKey?.trim() ||
    true; // Ollama always available (may fail at runtime if not running)

  async function handleTransform() {
    if (!code.trim()) return;
    setLoading(true);
    setResult(null);
    setChanges(null);
    setError(null);
    setCopied(false);
    setUsedProvider(null);

    try {
      const prompt = selectedMode.buildPrompt(code);
      const { text, provider } = await runWithFallback(prompt, config, (id) => {
        setAttemptingProvider(id);
      });
      setUsedProvider(provider);

      if (mode === "optimize" && text.includes("---CHANGES---")) {
        const [optimized, changeList] = text.split("---CHANGES---");
        setResult(optimized.trim());
        setChanges(changeList.trim());
      } else {
        setResult(text);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setAttemptingProvider(null);
    }
  }

  function handleCopy() {
    if (!result) return;
    navigator.clipboard.writeText(result);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleReset() {
    setCode("");
    setResult(null);
    setChanges(null);
    setError(null);
    setCopied(false);
    setUsedProvider(null);
    setTimeout(() => textareaRef.current?.focus(), 50);
  }

  function handleSaveConfig(newConfig) {
    setConfig(newConfig);
    saveConfig(newConfig);
  }

  const configuredProviders = (config.providerOrder || ["gemini", "groq", "openrouter", "ollama"])
    .map((id) => PROVIDERS[id])
    .filter(Boolean);

  return (
    <div>
      {/* Header */}
      <div style={s.header}>
        <div>
          <h1 style={s.title}>Code Transformer</h1>
          <p style={s.subtitle}>
            Paste any code. Comment it, explain it, or optimize it — powered by AI.
          </p>
        </div>
        <button style={s.settingsBtn} onClick={() => setShowSettings(true)} title="Settings">
          ⚙️ Settings
        </button>
      </div>

      {/* Provider status bar */}
      <div style={s.providerBar}>
        <span style={s.providerBarLabel}>Providers</span>
        {configuredProviders.map((p) => {
          const hasKey = !p.requiresKey || !!config[`${p.id}Key`]?.trim();
          const isActive = attemptingProvider === p.id;
          const wasUsed = usedProvider === p.id;
          return (
            <span
              key={p.id}
              style={{
                ...s.providerPill,
                opacity: hasKey ? 1 : 0.4,
                borderColor: wasUsed ? p.color : isActive ? p.color : "var(--border)",
                color: (wasUsed || isActive) ? p.color : "var(--text-muted)",
                background: wasUsed ? `${p.color}18` : isActive ? `${p.color}12` : "transparent",
              }}
            >
              {isActive && <span style={s.spinDot} />}
              {wasUsed && "✓ "}
              {p.name}
            </span>
          );
        })}
      </div>

      {/* Mode selector */}
      <div style={s.modeRow}>
        {MODES.map((m) => (
          <button
            key={m.id}
            style={{
              ...s.modeBtn,
              ...(mode === m.id ? s.modeBtnActive : {}),
            }}
            onClick={() => {
              setMode(m.id);
              setResult(null);
              setChanges(null);
              setError(null);
            }}
          >
            <span style={s.modeIcon}>{m.icon}</span>
            <span style={s.modeName}>{m.label}</span>
            <span style={s.modeDesc}>{m.description}</span>
          </button>
        ))}
      </div>

      {/* Code input */}
      <div style={s.editorWrap}>
        {lang && <span style={s.langPill}>{lang}</span>}
        <textarea
          ref={textareaRef}
          style={s.textarea}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={"// Paste your code here…\n// Supports Python, JS, Java, C++, Rust, Go, SQL, PHP, Ruby, and more."}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
        />
        {code.trim() && (
          <div style={s.lineCount}>
            {code.trim().split("\n").length} lines
          </div>
        )}
      </div>

      {/* Actions */}
      <div style={s.actions}>
        <button
          style={{ ...s.btnPrimary, opacity: !code.trim() || loading ? 0.5 : 1 }}
          onClick={handleTransform}
          disabled={!code.trim() || loading}
        >
          {loading
            ? `${selectedMode.icon} Trying ${PROVIDERS[attemptingProvider]?.name || "…"}…`
            : `${selectedMode.icon} ${selectedMode.label}`}
        </button>

        {result && (
          <button style={s.btnSecondary} onClick={handleCopy}>
            {copied ? "✓ Copied" : "📋 Copy result"}
          </button>
        )}

        {(code || result) && (
          <button style={s.btnGhost} onClick={handleReset}>
            ↺ Reset
          </button>
        )}
      </div>

      {/* Error */}
      {error && (
        <div style={s.errorBox}>
          <div style={s.errorTitle}>⚠️ All providers failed</div>
          <pre style={s.errorBody}>{error}</pre>
          <div style={s.errorHint}>
            Add API keys in <button style={s.errorLink} onClick={() => setShowSettings(true)}>Settings</button>,
            or make sure Ollama is running locally.
          </div>
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div style={s.loadingBox}>
          <div style={s.spinner} />
          <div style={s.loadingText}>
            {mode === "comment" && "Adding comments…"}
            {mode === "explain" && "Reading your code…"}
            {mode === "optimize" && "Optimizing…"}
            {attemptingProvider && (
              <span style={{ color: providerColor(attemptingProvider) }}>
                {" "}via {PROVIDERS[attemptingProvider]?.name}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Result */}
      {result && !loading && (
        <>
          <div style={s.resultCard}>
            <div style={s.resultHeader}>
              <span>{selectedMode.icon}</span>
              <span style={s.resultTitle}>
                {mode === "comment" && "Commented code"}
                {mode === "explain" && "Plain-English explanation"}
                {mode === "optimize" && "Optimized code"}
              </span>
              {usedProvider && (
                <span
                  style={{
                    ...s.usedBadge,
                    color: providerColor(usedProvider),
                    borderColor: `${providerColor(usedProvider)}44`,
                    background: `${providerColor(usedProvider)}12`,
                  }}
                >
                  {PROVIDERS[usedProvider]?.name}
                </span>
              )}
            </div>
            <div
              style={{
                ...s.resultBody,
                fontFamily: mode === "explain" ? "var(--sans)" : "var(--mono)",
                fontSize: mode === "explain" ? 14 : 13,
                whiteSpace: mode === "explain" ? "pre-line" : "pre",
              }}
            >
              {result}
            </div>
          </div>

          {changes && (
            <div style={s.changesCard}>
              <div style={s.changesHeader}>
                <span>📋</span>
                <span style={s.changesTitle}>What changed</span>
              </div>
              <div style={s.changesBody}>{changes}</div>
            </div>
          )}
        </>
      )}

      {/* Settings modal */}
      {showSettings && (
        <Settings
          config={config}
          onSave={handleSaveConfig}
          onClose={() => setShowSettings(false)}
        />
      )}

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }
      `}</style>
    </div>
  );
}

const s = {
  header: {
    display: "flex", justifyContent: "space-between", alignItems: "flex-start",
    marginBottom: "1.5rem",
  },
  title: { fontSize: 24, fontWeight: 700, color: "var(--text-primary)", letterSpacing: "-0.5px" },
  subtitle: { fontSize: 14, color: "var(--text-secondary)", marginTop: 4 },
  settingsBtn: {
    background: "var(--btn-primary-bg)", border: "1px solid var(--btn-primary-border)",
    color: "var(--btn-primary-text)", borderRadius: 8, padding: "7px 14px",
    cursor: "pointer", fontSize: 13, whiteSpace: "nowrap", transition: "background 0.15s",
  },

  providerBar: {
    display: "flex", alignItems: "center", gap: 6, marginBottom: "1.25rem",
    flexWrap: "wrap",
  },
  providerBarLabel: { fontSize: 11, color: "var(--text-muted)", marginRight: 4, fontWeight: 600, letterSpacing: 0.5, textTransform: "uppercase" },
  providerPill: {
    fontSize: 12, padding: "3px 10px", borderRadius: 20,
    border: "1px solid", cursor: "default",
    display: "flex", alignItems: "center", gap: 5, transition: "all 0.2s",
  },
  spinDot: {
    width: 6, height: 6, borderRadius: "50%", background: "currentColor",
    animation: "pulse 0.8s ease-in-out infinite",
  },

  modeRow: { display: "flex", gap: 10, marginBottom: "1.25rem" },
  modeBtn: {
    flex: 1, display: "flex", flexDirection: "column", alignItems: "center",
    gap: 4, padding: "12px 8px", borderRadius: 10, cursor: "pointer",
    border: "1px solid var(--btn-primary-border)", background: "var(--btn-primary-bg)",
    transition: "all 0.15s",
  },
  modeBtnActive: {
    border: "1.5px solid #4a4f5e",
    background: "#2e3140",
  },
  modeIcon: { fontSize: 20 },
  modeName: { fontSize: 13, fontWeight: 600, color: "var(--text-primary)" },
  modeDesc: { fontSize: 11, color: "var(--text-muted)", textAlign: "center", lineHeight: 1.3 },

  editorWrap: { position: "relative", marginBottom: "0.75rem" },
  textarea: {
    width: "100%", minHeight: 220, padding: "14px 16px",
    fontFamily: "var(--mono)", fontSize: 13, lineHeight: 1.65,
    color: "var(--text-primary)", background: "var(--bg-input)",
    border: "1px solid var(--border)", borderRadius: 10, resize: "vertical",
    outline: "none", transition: "border-color 0.15s",
  },
  langPill: {
    position: "absolute", top: 10, right: 12,
    fontSize: 11, padding: "2px 8px", borderRadius: 20,
    background: "var(--bg-hover)", border: "1px solid var(--border)",
    color: "var(--text-muted)", fontFamily: "var(--mono)", pointerEvents: "none",
  },
  lineCount: {
    position: "absolute", bottom: 10, right: 12,
    fontSize: 11, color: "var(--text-muted)", pointerEvents: "none",
  },

  actions: { display: "flex", gap: 8, alignItems: "center", marginBottom: "1rem", flexWrap: "wrap" },
  btnPrimary: {
    padding: "9px 22px", borderRadius: 8,
    border: "1px solid var(--btn-primary-border)",
    background: "var(--btn-primary-bg)", color: "var(--btn-primary-text)",
    fontSize: 14, fontWeight: 600, cursor: "pointer", transition: "all 0.15s",
  },
  btnSecondary: {
    padding: "9px 16px", borderRadius: 8,
    border: "1px solid var(--btn-primary-border)",
    background: "var(--btn-primary-bg)",
    color: "var(--btn-primary-text)", fontSize: 13, cursor: "pointer",
    transition: "background 0.15s",
  },
  btnGhost: {
    padding: "9px 14px", borderRadius: 8,
    border: "1px solid var(--border)", background: "none",
    color: "var(--text-muted)", fontSize: 13, cursor: "pointer",
    transition: "background 0.15s",
  },

  errorBox: {
    marginTop: "1rem", padding: "14px 16px", borderRadius: 10,
    background: "var(--danger-bg)", border: "1px solid var(--danger-border)",
  },
  errorTitle: { fontSize: 14, fontWeight: 600, color: "var(--danger)", marginBottom: 8 },
  errorBody: {
    fontFamily: "var(--mono)", fontSize: 12, color: "var(--text-secondary)",
    whiteSpace: "pre-wrap", lineHeight: 1.6, marginBottom: 10,
  },
  errorHint: { fontSize: 13, color: "var(--text-secondary)" },
  errorLink: {
    background: "none", border: "none", color: "var(--text-primary)",
    cursor: "pointer", fontSize: 13, padding: 0, textDecoration: "underline",
  },

  loadingBox: {
    marginTop: "1.25rem", padding: "2rem",
    border: "1px solid var(--border)", borderRadius: 10,
    background: "var(--bg-card)",
    display: "flex", flexDirection: "column", alignItems: "center", gap: 12,
  },
  spinner: {
    width: 28, height: 28, borderRadius: "50%",
    border: "2.5px solid var(--border)",
    borderTopColor: "#7a7f94",
    animation: "spin 0.7s linear infinite",
  },
  loadingText: { fontSize: 14, color: "var(--text-secondary)" },

  resultCard: {
    marginTop: "1.25rem", borderRadius: 10,
    border: "1px solid var(--border)", overflow: "hidden",
  },
  resultHeader: {
    padding: "10px 16px", display: "flex", alignItems: "center", gap: 8,
    background: "var(--bg-card)", borderBottom: "1px solid var(--border)",
  },
  resultTitle: { fontSize: 13, fontWeight: 600, color: "var(--text-primary)", flex: 1 },
  usedBadge: {
    fontSize: 11, padding: "2px 8px", borderRadius: 20,
    border: "1px solid", fontWeight: 500,
  },
  resultBody: {
    padding: 16, background: "var(--bg-input)",
    color: "var(--text-primary)", lineHeight: 1.7,
    maxHeight: 480, overflowY: "auto", wordBreak: "break-word",
    overflowX: "auto",
  },

  changesCard: {
    marginTop: 10, borderRadius: 10,
    border: "1px solid var(--success-border)", overflow: "hidden",
  },
  changesHeader: {
    padding: "10px 16px", display: "flex", alignItems: "center", gap: 8,
    background: "var(--success-bg)", borderBottom: "1px solid var(--success-border)",
  },
  changesTitle: { fontSize: 13, fontWeight: 600, color: "var(--success)" },
  changesBody: {
    padding: "14px 16px", background: "var(--bg-input)",
    fontSize: 13, lineHeight: 1.8, color: "var(--text-primary)", whiteSpace: "pre-line",
  },
};
