import React, { useEffect } from "react";
import { useTheme } from "../lib/theme.js";

// ─── Design tokens ────────────────────────────────────────────────────────────
// Neutral colours follow the light/dark theme (CSS variables defined in
// index.html). Brand colours are plain hex values and the same in both
// themes, so they can be combined with an alpha suffix (e.g. `${C.blue}26`).
export const C = {
  // theme-aware
  surface: "var(--bg)",
  card: "var(--surface)",
  cardBorder: "var(--border)",
  border: "var(--border)",
  borderStrong: "var(--border-strong)",
  container: "var(--surface-2)",
  containerHigh: "var(--surface-3)",
  elevated: "var(--elevated)",
  input: "var(--input)",
  track: "var(--track)",
  text: "var(--text)",
  heading: "var(--heading)",
  muted: "var(--muted)",
  subtle: "var(--subtle)",
  blueDim: "var(--blue-dim)",
  secondary: "var(--secondary)",
  rowHead: "var(--row-head)",
  rowHover: "var(--row-hover)",
  rowFoot: "var(--row-foot)",
  heat0: "var(--heat-0)",
  // brand (same in both themes)
  blue: "#0070FF",
  easy: "#22c55e",
  medium: "#f59e0b",
  hard: "#f43f5e",
  orange: "#f36420",
  peach: "#ff9466",
  indigo: "#6b7cff",
  gray: "#8c90a1",
};

/** Sets the browser tab title, e.g. "Problems · LeetFlow". */
export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · LeetFlow` : "LeetFlow — LeetCode Performance Analytics";
  }, [title]);
}

// ─── Brand ────────────────────────────────────────────────────────────────────
// The LeetFlow mark: </> on a blue rounded square (also public/favicon.svg and
// the extension icon).
export function Logo({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="LeetFlow" style={{ flexShrink: 0, display: "block" }}>
      <rect width="64" height="64" rx="14" fill="#568dff" />
      <path d="M24 21 L13 32 L24 43 M40 21 L51 32 L40 43 M35.5 17 L28.5 47" fill="none" stroke="#002661" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ThemeToggle({ size = 36 }) {
  const { theme, toggleTheme } = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      onClick={toggleTheme}
      title={`Switch to ${next} mode`}
      aria-label={`Switch to ${next} mode`}
      style={{
        width: size, height: size, borderRadius: 8, flexShrink: 0,
        display: "flex", alignItems: "center", justifyContent: "center",
        background: C.container, border: `1px solid ${C.border}`, color: C.text, cursor: "pointer",
        transition: "background 0.15s",
      }}
    >
      <span className="material-symbols-outlined" style={{ fontSize: 20 }}>{theme === "dark" ? "light_mode" : "dark_mode"}</span>
    </button>
  );
}

// ─── Layout pieces ────────────────────────────────────────────────────────────
export function BentoCard({ children, style }) {
  return (
    <div style={{
      background: C.card,
      backdropFilter: "blur(20px)",
      border: `1px solid ${C.cardBorder}`,
      borderRadius: 12,
      boxShadow: "var(--card-shadow)",
      ...style,
    }}>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: 16, flexWrap: "wrap", marginBottom: 32 }}>
      <div>
        <h2 style={{ fontSize: 28, fontWeight: 900, letterSpacing: "-0.02em", color: C.heading }}>{title}</h2>
        {subtitle && <p style={{ fontSize: 14, color: C.muted, marginTop: 4 }}>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function CardTitle({ children, icon, hint }) {
  return (
    <div style={{ marginBottom: hint ? 16 : 20 }}>
      <h3 style={{ fontSize: 18, fontWeight: 700, color: C.heading, display: "flex", alignItems: "center", gap: 8 }}>
        {icon && <span className="material-symbols-outlined" style={{ color: C.blue, fontSize: 20 }}>{icon}</span>}
        {children}
      </h3>
      {hint && <p style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>{hint}</p>}
    </div>
  );
}

export function EmptyState({ icon = "inbox", title, children, action }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 10, padding: "32px 16px" }}>
      <span className="material-symbols-outlined" style={{ fontSize: 36, color: C.subtle }}>{icon}</span>
      {title && <p style={{ fontSize: 15, fontWeight: 700, color: C.heading }}>{title}</p>}
      {children && <p style={{ fontSize: 13, color: C.muted, maxWidth: 420, lineHeight: 1.5 }}>{children}</p>}
      {action}
    </div>
  );
}

// Podium colours for ranks 1–3 (leaderboard and profile pages)
export const RANK_ACCENT = { 1: "#f59e0b", 2: C.gray, 3: C.orange };

// Round avatar with the name's initial (leaderboard podium, rows, profile header).
// `accent` must be a hex colour.
export function Avatar({ name, size = 32, accent = C.gray, background, borderColor, color }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: background ?? `${accent}18`,
      border: `${size >= 48 ? 2 : 1}px solid ${borderColor ?? `${accent}40`}`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: Math.round(size * 0.38), fontWeight: size >= 48 ? 900 : 700, color: color ?? accent,
    }}>
      {(name || "?")[0].toUpperCase()}
    </div>
  );
}

export function SectionLabel({ children }) {
  return (
    <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: C.muted }}>
      {children}
    </p>
  );
}

export function DiffBadge({ diff }) {
  const d = (diff || "").toLowerCase();
  const map = {
    easy: { bg: "rgba(34,197,94,0.1)", color: C.easy, border: "rgba(34,197,94,0.25)" },
    medium: { bg: "rgba(245,158,11,0.1)", color: C.medium, border: "rgba(245,158,11,0.25)" },
    hard: { bg: "rgba(244,63,94,0.1)", color: C.hard, border: "rgba(244,63,94,0.25)" },
  };
  const s = map[d] || { bg: "rgba(139,144,161,0.1)", color: C.muted, border: "rgba(139,144,161,0.25)" };
  return (
    <span style={{
      padding: "2px 8px", borderRadius: 9999, fontSize: 10, fontWeight: 800, whiteSpace: "nowrap",
      textTransform: "uppercase", letterSpacing: "0.05em",
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
    }}>
      {diff || "?"}
    </span>
  );
}

// Keyed by effectiveStatus() from dataProcessor.js
export const STATUS_META = {
  accepted:    { label: "Accepted",    color: C.easy,   icon: "check_circle" },
  in_progress: { label: "In Progress", color: C.medium, icon: "pending" },
  failed:      { label: "Failed",      color: C.hard,   icon: "cancel" },
};

export function StatusBadge({ status }) {
  const s = STATUS_META[status] || STATUS_META.failed;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, color: s.color }}>
      <span className="material-symbols-outlined" style={{ fontSize: 16, fontVariationSettings: "'FILL' 1" }}>
        {s.icon}
      </span>
      <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: "nowrap" }}>{s.label}</span>
    </div>
  );
}

export function InsightCard({ insight }) {
  const typeStyle = {
    warning: { border: "rgba(244,63,94,0.5)", title: C.hard },
    alert: { border: "rgba(243,100,32,0.5)", title: C.orange },
    success: { border: "rgba(34,197,94,0.5)", title: C.easy },
    info: { border: "rgba(0,112,255,0.35)", title: C.blueDim },
  };
  const s = typeStyle[insight.type] || typeStyle.info;
  return (
    <div style={{ padding: 16, borderRadius: 8, background: C.container, borderLeft: `4px solid ${s.border}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", marginBottom: 8 }}>
        <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: s.title }}>{insight.title}</span>
        {insight.label && <span style={{ fontSize: 10, color: C.subtle }}>{insight.label}</span>}
      </div>
      <p style={{ fontSize: 13, color: C.text, lineHeight: 1.5 }}>
        {[].concat(insight.text).map((part, i) =>
          typeof part === "string" ? part : <strong key={i}>{part.strong}</strong>
        )}
      </p>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div role="alert" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "12px 16px", background: "var(--error-bg)", border: "1px solid var(--error-border)", borderRadius: 8, color: "var(--error-text)", fontSize: 13, marginBottom: 24 }}>
      <span>Error loading data: {message}</span>
      {onRetry && (
        <button onClick={() => onRetry()} style={{ background: "transparent", border: "1px solid var(--error-border)", borderRadius: 6, color: "var(--error-text)", fontSize: 12, fontWeight: 600, padding: "4px 10px", cursor: "pointer" }}>
          Retry
        </button>
      )}
    </div>
  );
}

export function LoadingSpinner() {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 64 }}>
      <div style={{ width: 32, height: 32, border: `3px solid ${C.cardBorder}`, borderTopColor: C.blue, borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// `accent` should be a hex colour (used for the icon and a soft glow).
export function StatCard({ icon, label, value, sub, accent = C.blue, children }) {
  return (
    <BentoCard style={{ padding: 24, position: "relative", overflow: "hidden", height: "100%" }}>
      {accent.startsWith("#") && (
        <div style={{ position: "absolute", top: 0, right: 0, width: 128, height: 128, background: `${accent}14`, borderRadius: "50%", transform: "translate(40%, -40%)", filter: "blur(40px)" }} />
      )}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", marginBottom: 16 }}>
        <span className="material-symbols-outlined" style={{ color: accent, fontSize: 22 }}>{icon}</span>
      </div>
      <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: C.muted, marginBottom: 4 }}>{label}</p>
      <div style={{ fontSize: 36, fontWeight: 900, color: C.heading, letterSpacing: "-0.03em" }}>{value}</div>
      {sub && <p style={{ fontSize: 12, color: C.muted, marginTop: 8 }}>{sub}</p>}
      {children}
    </BentoCard>
  );
}

// Shared form-field styles (inputs, selects, textareas)
export const fieldStyle = {
  width: "100%", padding: "10px 14px", background: C.input, border: `1px solid ${C.border}`,
  borderRadius: 8, color: C.text, fontSize: 14, outline: "none", fontFamily: "inherit",
};
