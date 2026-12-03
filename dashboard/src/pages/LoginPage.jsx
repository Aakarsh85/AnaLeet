import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import { C, Logo, ThemeToggle, fieldStyle, usePageTitle } from "../components/UI.jsx";

export default function LoginPage() {
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState(searchParams.get("mode") === "signup" ? "signup" : "signin");
  usePageTitle(mode === "signup" ? "Create account" : "Sign in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  async function handleEmailAuth(e) {
    e.preventDefault();
    setLoading(true); setError(null); setMessage(null);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setMessage("Check your email for a confirmation link.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setLoading(true); setError(null); setMessage(null);
    try {
      // On success the browser navigates away to Google
      const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
      if (error) throw error;
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", background: C.surface, display: "flex", flexDirection: "column" }}>
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 24px" }}>
        <Link to="/" style={{ display: "flex", alignItems: "center", gap: 6, color: C.muted, textDecoration: "none", fontSize: 13, fontWeight: 600 }}>
          <span className="material-symbols-outlined" style={{ fontSize: 18 }}>arrow_back</span>
          Home
        </Link>
        <ThemeToggle />
      </header>

      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 24px 48px" }}>
        {/* Background glow */}
        <div style={{ position: "fixed", top: "20%", left: "50%", transform: "translateX(-50%)", width: 600, height: 300, background: "rgba(0,112,255,0.06)", borderRadius: "50%", filter: "blur(80px)", pointerEvents: "none" }} />

        <div style={{ position: "relative", width: "100%", maxWidth: 400, background: C.card, border: `1px solid ${C.border}`, borderRadius: 16, padding: 40, backdropFilter: "blur(20px)", boxShadow: "var(--card-shadow)" }}>
          <div style={{ textAlign: "center", marginBottom: 32 }}>
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}><Logo size={56} /></div>
            <h1 style={{ fontSize: 28, fontWeight: 900, letterSpacing: "-0.03em", color: C.heading }}>
              {mode === "signup" ? "Create your account" : "Welcome back"}
            </h1>
            <p style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>Performance analytics for serious coders</p>
          </div>

          {/* Google OAuth */}
          <button onClick={handleGoogle} disabled={loading}
            style={{ width: "100%", padding: "11px 16px", background: C.elevated, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontSize: 14, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 24, transition: "background 0.15s" }}
            onMouseEnter={e => e.currentTarget.style.background = "var(--surface-3)"}
            onMouseLeave={e => e.currentTarget.style.background = "var(--elevated)"}>
            <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            Continue with Google
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
            <div style={{ flex: 1, height: 1, background: C.border }} />
            <span style={{ fontSize: 11, color: C.subtle, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>or email</span>
            <div style={{ flex: 1, height: 1, background: C.border }} />
          </div>

          <form onSubmit={handleEmailAuth} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Email address" autoComplete="email"
              aria-label="Email address" style={fieldStyle} />
            <input type="password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"} aria-label="Password" style={fieldStyle} />

            {error && <p role="alert" style={{ color: "var(--error-text)", fontSize: 12, padding: "8px 12px", background: "var(--error-bg)", borderRadius: 6, border: "1px solid var(--error-border)" }}>{error}</p>}
            {message && <p style={{ color: "var(--info-text)", fontSize: 12, padding: "8px 12px", background: "var(--info-bg)", borderRadius: 6, border: "1px solid var(--info-border)" }}>{message}</p>}

            <button type="submit" disabled={loading}
              style={{ padding: "11px", background: C.blue, border: "none", borderRadius: 8, color: "#fff", fontSize: 14, fontWeight: 700, cursor: "pointer", marginTop: 4, boxShadow: "0 0 20px rgba(0,112,255,0.3)", transition: "opacity 0.15s", opacity: loading ? 0.6 : 1 }}>
              {loading ? "Loading…" : mode === "signin" ? "Sign In" : "Create Account"}
            </button>
          </form>

          <p style={{ textAlign: "center", marginTop: 16, fontSize: 12, color: C.subtle }}>
            {mode === "signin" ? "Don't have an account? " : "Already have an account? "}
            <button onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(null); setMessage(null); }}
              style={{ background: "none", border: "none", color: C.blueDim, cursor: "pointer", fontSize: 12, fontWeight: 600, textDecoration: "underline" }}>
              {mode === "signin" ? "Sign up" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
