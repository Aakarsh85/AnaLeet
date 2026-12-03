import React, { useState } from "react";
import { Outlet, NavLink, useNavigate, useLocation } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import { ProblemsProvider } from "../lib/useProblems.js";
import { useMyProfile } from "../lib/useMyProfile.js";
import { useAuth } from "../App.jsx";
import { Avatar, Logo, ThemeToggle, C } from "./UI.jsx";

const SIDEBAR_WIDTH = 256;

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { to: "/problems", label: "Problems", icon: "list_alt" },
  { to: "/analytics", label: "Analytics", icon: "leaderboard" },
  // Profiles are opened from the leaderboard, so it stays highlighted there
  { to: "/leaderboard", label: "Leaderboard", icon: "military_tech", alsoActiveFor: "/profile/" },
];

function NavItem({ to, label, icon, alsoActiveFor }) {
  const { pathname } = useLocation();
  const alsoActive = alsoActiveFor ? pathname.startsWith(alsoActiveFor) : false;
  return (
    <NavLink
      to={to}
      style={({ isActive }) => ({
        display: "flex", alignItems: "center", gap: 12,
        padding: "10px 16px", borderRadius: 8,
        textDecoration: "none", fontSize: 14, fontWeight: 500,
        transition: "all 0.15s",
        ...(isActive || alsoActive
          ? {
              background: "rgba(0,112,255,0.1)",
              color: C.blue,
              borderRight: `2px solid ${C.blue}`,
              boxShadow: "0 0 15px rgba(0,112,255,0.2)",
            }
          : { color: C.subtle }),
      })}
    >
      <span className="material-symbols-outlined" style={{ fontSize: 22 }}>{icon}</span>
      {label}
    </NavLink>
  );
}

function SideButton({ children, ...props }) {
  const [hover, setHover] = useState(false);
  const Tag = props.href ? "a" : "button";
  return (
    <Tag {...props}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{
        width: "100%", padding: "8px 16px", background: "transparent", border: "none", fontSize: 12,
        display: "flex", alignItems: "center", gap: 8, cursor: "pointer", borderRadius: 8, textDecoration: "none",
        color: hover ? C.text : C.subtle, transition: "color 0.15s", fontFamily: "inherit",
        ...props.style,
      }}>
      {children}
    </Tag>
  );
}

export default function Layout() {
  const { user } = useAuth();
  const { profile } = useMyProfile();
  const navigate = useNavigate();
  const displayName = profile?.display_name || "You";

  async function handleSignOut() {
    await supabase.auth.signOut();
    navigate("/");
  }

  return (
    <>
      {/* Sidebar */}
      <aside style={{
        position: "fixed", left: 0, top: 0, height: "100%", width: SIDEBAR_WIDTH, zIndex: 50,
        display: "flex", flexDirection: "column", padding: 16,
        background: "var(--sidebar)", backdropFilter: "blur(20px)", borderRight: `1px solid ${C.border}`,
      }}>
        <NavLink to="/dashboard" style={{ marginBottom: 32, padding: "0 16px", display: "flex", alignItems: "center", gap: 12, textDecoration: "none" }}>
          <Logo size={32} />
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 900, letterSpacing: "-0.03em", color: C.heading }}>LeetFlow</h1>
            <p style={{ fontSize: 10, color: C.blueDim, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>Analytics</p>
          </div>
        </NavLink>

        <nav style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
          {NAV_ITEMS.map((item) => <NavItem key={item.to} {...item} />)}
        </nav>

        <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 12, display: "flex", flexDirection: "column", gap: 2 }}>
          {/* Your profile: opens Profile settings */}
          <NavLink to="/settings" title="Edit your profile"
            style={({ isActive }) => ({
              display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", marginBottom: 6, borderRadius: 10,
              textDecoration: "none", border: `1px solid ${isActive ? "rgba(0,112,255,0.35)" : "transparent"}`,
              background: isActive ? "rgba(0,112,255,0.08)" : "transparent", transition: "background 0.15s",
            })}
            onMouseEnter={(e) => { if (!e.currentTarget.getAttribute("aria-current")) e.currentTarget.style.background = "var(--row-hover)"; }}
            onMouseLeave={(e) => { if (!e.currentTarget.getAttribute("aria-current")) e.currentTarget.style.background = "transparent"; }}
          >
            <Avatar name={displayName} size={34} accent={C.blue} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: 13, fontWeight: 700, color: C.heading, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{displayName}</p>
              <p style={{ fontSize: 11, color: C.subtle, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user?.email}</p>
            </div>
            <span className="material-symbols-outlined" style={{ fontSize: 18, color: C.subtle }}>settings</span>
          </NavLink>

          <a
            href="/leetflow-extension.zip"
            download="leetflow-extension.zip"
            style={{ width: "100%", padding: "8px 16px", background: "rgba(0,112,255,0.08)", border: "1px solid rgba(0,112,255,0.2)", color: C.blue, fontSize: 12, fontWeight: 600, display: "flex", alignItems: "center", gap: 8, cursor: "pointer", borderRadius: 8, transition: "all 0.15s", marginBottom: 2, textDecoration: "none" }}
            onMouseEnter={e => { e.currentTarget.style.background = "rgba(0,112,255,0.15)"; e.currentTarget.style.borderColor = "rgba(0,112,255,0.4)"; }}
            onMouseLeave={e => { e.currentTarget.style.background = "rgba(0,112,255,0.08)"; e.currentTarget.style.borderColor = "rgba(0,112,255,0.2)"; }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>extension</span>
            Download Extension
          </a>
          <SideButton onClick={() => navigate("/guide#setup")}>
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>menu_book</span>
            Setup guide
          </SideButton>
          <SideButton onClick={handleSignOut}>
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>logout</span>
            Sign out
          </SideButton>
        </div>
      </aside>

      {/* Top header */}
      <header style={{
        position: "fixed", top: 0, right: 0, width: `calc(100% - ${SIDEBAR_WIDTH}px)`, height: 64, zIndex: 40,
        display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 32px",
        background: "var(--sidebar)", backdropFilter: "blur(12px)", borderBottom: `1px solid ${C.border}`,
      }}>
        <span style={{ fontSize: 12, color: C.subtle }}>
          {new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
        </span>
        <ThemeToggle />
      </header>

      {/* Page content — every page shares one load of the user's problems */}
      <main style={{ marginLeft: SIDEBAR_WIDTH, padding: "88px 32px 48px", minHeight: "100vh" }}>
        <ProblemsProvider>
          <Outlet />
        </ProblemsProvider>
      </main>
    </>
  );
}
