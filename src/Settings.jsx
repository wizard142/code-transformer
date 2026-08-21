import { useState } from "react";
import { PROVIDERS, PROVIDER_ORDER, getProviderModels, testProvider } from "./providers.js";

export default function Settings({ config, onSave, onClose }) {
  const [local, setLocal] = useState({ ...config });
  const [order, setOrder] = useState(local.providerOrder || PROVIDER_ORDER);
  const [showKeys, setShowKeys] = useState({});
  const [discoveredModels, setDiscoveredModels] = useState({});
  const [providerStatus, setProviderStatus] = useState({});
  const [busy, setBusy] = useState({});

  function set(key, val) {
    setLocal((prev) => ({ ...prev, [key]: val }));
  }

  function toggleShow(id) {
    setShowKeys((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function moveUp(i) {
    if (i === 0) return;
    const next = [...order];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    setOrder(next);
  }

  function moveDown(i) {
    if (i === order.length - 1) return;
    const next = [...order];
    [next[i], next[i + 1]] = [next[i + 1], next[i]];
    setOrder(next);
  }

  function modelOptions(id) {
    const p = PROVIDERS[id];
    return [...new Set([p.defaultModel, local[`${id}Model`], ...(p.models || []), ...(discoveredModels[id] || [])].filter(Boolean))];
  }

  function setStatus(id, type, text) {
    setProviderStatus((prev) => ({ ...prev, [id]: { type, text } }));
  }

  async function refreshModels(id) {
    setBusy((prev) => ({ ...prev, [id]: "refresh" }));
    setStatus(id, "info", "Refreshing available models…");
    try {
      const models = await getProviderModels(id, { ...local, providerOrder: order });
      setDiscoveredModels((prev) => ({ ...prev, [id]: models }));
      setStatus(id, "success", `${models.length} current model${models.length === 1 ? "" : "s"} found. Select one below, then save settings.`);
    } catch (err) {
      setStatus(id, "error", err.message);
    } finally {
      setBusy((prev) => ({ ...prev, [id]: null }));
    }
  }

  async function testConnection(id) {
    setBusy((prev) => ({ ...prev, [id]: "test" }));
    setStatus(id, "info", "Testing the selected model…");
    try {
      const { text } = await testProvider(id, { ...local, providerOrder: order });
      setStatus(id, "success", `Connection works. The provider replied: “${text.slice(0, 80)}”`);
    } catch (err) {
      setStatus(id, "error", err.message);
    } finally {
      setBusy((prev) => ({ ...prev, [id]: null }));
    }
  }

  function handleSave() {
    onSave({ ...local, providerOrder: order });
    onClose();
  }

  return (
    <div style={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div style={styles.panel} role="dialog" aria-modal="true" aria-label="Settings">
        <div style={styles.header}>
          <span style={styles.title}>⚙️ Settings</span>
          <button style={styles.closeBtn} onClick={onClose} aria-label="Close settings">✕</button>
        </div>

        <div style={styles.intro}>
          Keys are stored only in this browser. Use <strong>Test connection</strong> after adding a key to check the exact provider, model, and local-runtime setup before transforming code.
        </div>

        <div style={styles.section}>
          <div style={styles.sectionLabel}>Provider priority</div>
          <div style={styles.sectionHint}>Providers are tried in this order. The first one that works is used.</div>
          <div style={styles.orderList}>
            {order.map((id, i) => {
              const p = PROVIDERS[id];
              const hasKey = !p.requiresKey || !!local[`${id}Key`]?.trim();
              return (
                <div key={id} style={styles.orderItem}>
                  <span style={{ ...styles.orderDot, background: p.color }} />
                  <span style={styles.orderName}>{p.label}</span>
                  {!hasKey && <span style={styles.noKeyBadge}>no key</span>}
                  {!p.requiresKey && <span style={styles.localBadge}>local</span>}
                  <span style={styles.orderNum}>#{i + 1}</span>
                  <div style={styles.orderBtns}>
                    <button style={styles.arrowBtn} onClick={() => moveUp(i)} disabled={i === 0} title="Move up">↑</button>
                    <button style={styles.arrowBtn} onClick={() => moveDown(i)} disabled={i === order.length - 1} title="Move down">↓</button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {PROVIDER_ORDER.map((id) => {
          const p = PROVIDERS[id];
          const status = providerStatus[id];
          const isBusy = busy[id];
          return (
            <div key={id} style={styles.section}>
              <div style={styles.sectionLabel}>
                <span style={{ ...styles.dot, background: p.color }} />
                {p.label}
                {!p.requiresKey && <span style={styles.localBadge}>no key needed</span>}
              </div>

              {p.requiresKey && (
                <div style={styles.field}>
                  <label style={styles.fieldLabel}>API key</label>
                  <div style={styles.keyRow}>
                    <input
                      type={showKeys[id] ? "text" : "password"}
                      style={styles.input}
                      placeholder={p.keyPlaceholder}
                      value={local[`${id}Key`] || ""}
                      onChange={(e) => set(`${id}Key`, e.target.value)}
                      spellCheck={false}
                      autoComplete="off"
                    />
                    <button style={styles.eyeBtn} onClick={() => toggleShow(id)} aria-label={showKeys[id] ? "Hide API key" : "Show API key"}>
                      {showKeys[id] ? "🙈" : "👁️"}
                    </button>
                  </div>
                  <a href={p.freeUrl} target="_blank" rel="noopener noreferrer" style={styles.link}>Get a key →</a>
                  {id === "gemini" && (
                    <div style={styles.hint}>For browser use, create a current Gemini key and restrict it to your app’s HTTP referrer/origin in Google AI Studio.</div>
                  )}
                </div>
              )}

              <div style={styles.field}>
                <label style={styles.fieldLabel}>Model</label>
                <select
                  style={styles.select}
                  value={local[`${id}Model`] || p.defaultModel}
                  onChange={(e) => set(`${id}Model`, e.target.value)}
                >
                  {modelOptions(id).map((model) => <option key={model} value={model}>{model}</option>)}
                </select>
                <div style={styles.actionRow}>
                  <button style={styles.utilityBtn} disabled={!!isBusy} onClick={() => refreshModels(id)}>
                    {isBusy === "refresh" ? "Refreshing…" : "↻ Refresh models"}
                  </button>
                  <button style={styles.utilityBtn} disabled={!!isBusy} onClick={() => testConnection(id)}>
                    {isBusy === "test" ? "Testing…" : "✓ Test connection"}
                  </button>
                </div>
              </div>

              {id === "ollama" && (
                <div style={styles.field}>
                  <label style={styles.fieldLabel}>Base URL</label>
                  <input
                    type="text"
                    style={styles.input}
                    placeholder="http://localhost:11434"
                    value={local.ollamaUrl || ""}
                    onChange={(e) => set("ollamaUrl", e.target.value)}
                  />
                  <div style={styles.hint}>
                    Run <code style={styles.code}>ollama serve</code>, then pull the selected model. When this app is hosted somewhere other than localhost, configure <code style={styles.code}>OLLAMA_ORIGINS</code> to allow that site.
                  </div>
                </div>
              )}

              {status && (
                <div style={{ ...styles.status, ...(status.type === "success" ? styles.statusSuccess : status.type === "error" ? styles.statusError : styles.statusInfo) }}>
                  {status.text}
                </div>
              )}
            </div>
          );
        })}

        <div style={styles.footer}>
          <button style={styles.cancelBtn} onClick={onClose}>Cancel</button>
          <button style={styles.saveBtn} onClick={handleSave}>Save settings</button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  overlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto", zIndex: 100, padding: "2rem 1rem" },
  panel: { background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, width: "100%", maxWidth: 560, display: "flex", flexDirection: "column", gap: 0 },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 1.25rem", borderBottom: "1px solid var(--border)" },
  title: { fontSize: 16, fontWeight: 600, color: "var(--text-primary)" },
  closeBtn: { background: "var(--btn-primary-bg)", border: "1px solid var(--btn-primary-border)", color: "var(--btn-primary-text)", cursor: "pointer", fontSize: 14, padding: "3px 8px", lineHeight: 1, borderRadius: 6 },
  intro: { padding: "0.8rem 1.25rem", background: "var(--accent-bg)", color: "var(--text-secondary)", borderBottom: "1px solid var(--border)", fontSize: 12, lineHeight: 1.55 },
  section: { padding: "1rem 1.25rem", borderBottom: "1px solid var(--border)" },
  sectionLabel: { fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 4, display: "flex", alignItems: "center", gap: 8 },
  sectionHint: { fontSize: 12, color: "var(--text-muted)", marginBottom: 12 },
  dot: { width: 8, height: 8, borderRadius: "50%", display: "inline-block" },
  orderList: { display: "flex", flexDirection: "column", gap: 6, marginTop: 8 },
  orderItem: { display: "flex", alignItems: "center", gap: 8, background: "var(--bg-input)", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 10px" },
  orderDot: { width: 8, height: 8, borderRadius: "50%", flexShrink: 0 },
  orderName: { fontSize: 13, color: "var(--text-primary)", flex: 1 },
  orderNum: { fontSize: 12, color: "var(--text-muted)" },
  orderBtns: { display: "flex", gap: 2 },
  arrowBtn: { background: "var(--btn-primary-bg)", border: "1px solid var(--btn-primary-border)", borderRadius: 4, color: "var(--btn-primary-text)", cursor: "pointer", fontSize: 12, padding: "2px 6px", lineHeight: 1 },
  noKeyBadge: { fontSize: 10, padding: "2px 6px", borderRadius: 4, background: "var(--warning-bg)", color: "var(--warning)", border: "1px solid rgba(245,158,11,0.25)" },
  localBadge: { fontSize: 10, padding: "2px 6px", borderRadius: 4, background: "var(--success-bg)", color: "var(--success)", border: "1px solid var(--success-border)" },
  field: { marginTop: 10 },
  fieldLabel: { display: "block", fontSize: 12, color: "var(--text-muted)", marginBottom: 5, fontWeight: 500 },
  keyRow: { display: "flex", gap: 6 },
  input: { width: "100%", padding: "7px 10px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--bg-input)", color: "var(--text-primary)", fontSize: 13, fontFamily: "var(--mono)", outline: "none" },
  select: { width: "100%", padding: "7px 10px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--bg-input)", color: "var(--text-primary)", fontSize: 13, outline: "none", cursor: "pointer" },
  eyeBtn: { background: "var(--btn-primary-bg)", border: "1px solid var(--btn-primary-border)", borderRadius: 6, cursor: "pointer", padding: "0 10px", fontSize: 14, flexShrink: 0 },
  link: { fontSize: 12, color: "var(--text-secondary)", display: "block", marginTop: 6 },
  hint: { fontSize: 12, color: "var(--text-muted)", marginTop: 6, lineHeight: 1.5 },
  code: { fontFamily: "var(--mono)", background: "var(--bg-hover)", padding: "1px 5px", borderRadius: 3, fontSize: 11 },
  actionRow: { display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" },
  utilityBtn: { background: "var(--btn-primary-bg)", border: "1px solid var(--btn-primary-border)", borderRadius: 5, color: "var(--btn-primary-text)", cursor: "pointer", fontSize: 11, padding: "5px 8px" },
  status: { marginTop: 10, padding: "8px 10px", borderRadius: 6, fontSize: 12, lineHeight: 1.45, whiteSpace: "pre-wrap" },
  statusSuccess: { background: "var(--success-bg)", border: "1px solid var(--success-border)", color: "var(--success)" },
  statusError: { background: "var(--danger-bg)", border: "1px solid var(--danger-border)", color: "var(--text-secondary)" },
  statusInfo: { background: "var(--accent-bg)", border: "1px solid var(--border)", color: "var(--text-secondary)" },
  footer: { display: "flex", justifyContent: "flex-end", gap: 8, padding: "1rem 1.25rem" },
  cancelBtn: { padding: "8px 16px", borderRadius: 6, border: "1px solid var(--btn-primary-border)", background: "transparent", color: "var(--btn-primary-text)", cursor: "pointer", fontSize: 13 },
  saveBtn: { padding: "8px 20px", borderRadius: 6, border: "1px solid var(--btn-primary-border)", background: "var(--btn-primary-bg)", color: "var(--btn-primary-text)", cursor: "pointer", fontSize: 13, fontWeight: 600 },
};
