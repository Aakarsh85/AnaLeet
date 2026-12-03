import React, { useState, useEffect, createContext, useContext } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { supabase } from "./lib/supabase.js";
import { MyProfileProvider, useMyProfile } from "./lib/useMyProfile.js";
import Layout from "./components/Layout.jsx";
import LandingPage from "./pages/LandingPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import OnboardingPage from "./pages/OnboardingPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import ProblemsPage from "./pages/ProblemsPage.jsx";
import AnalyticsPage from "./pages/AnalyticsPage.jsx";
import LeaderboardPage from "./pages/LeaderboardPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";
import { Logo, C } from "./components/UI.jsx";

// ─── Auth context ─────────────────────────────────────────────────────────────
export const AuthContext = createContext(null);
export function useAuth() { return useContext(AuthContext); }

function FullScreenLoading() {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", background: C.surface }}>
      <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
        <Logo size={48} />
        <p style={{ color: C.muted, fontSize: 13 }}>Loading LeetFlow…</p>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession()
      .then(({ data }) => setUser(data.session?.user ?? null))
      .catch((err) => {
        // Treat as signed out rather than staying on the loading screen
        console.error("[LeetFlow] Could not restore session:", err);
        setUser(null);
      })
      .finally(() => setLoading(false));

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  if (loading) return <FullScreenLoading />;

  return (
    <AuthContext.Provider value={{ user, setUser }}>
      <MyProfileProvider>
        <AppRoutes />
      </MyProfileProvider>
    </AuthContext.Provider>
  );
}

// ─── Routes ───────────────────────────────────────────────────────────────────
//   /            landing page (signed out) — signed-in users go to /dashboard
//   /guide       the landing page + setup guide, for everyone
//   /login       sign in / sign up; afterwards back to where you were going
//   /welcome     profile details, once, right after signing up
//   everything else needs an account (and the welcome step done)
function AppRoutes() {
  const { user } = useAuth();
  const { loading: profileLoading, needsOnboarding } = useMyProfile();
  const location = useLocation();
  const here = location.pathname + location.search;

  if (user && profileLoading) return <FullScreenLoading />;

  const home = needsOnboarding ? "/welcome" : "/dashboard";
  const requireAccount = (element) => {
    if (!user) return <Navigate to="/login" replace state={{ redirectTo: here }} />;
    if (needsOnboarding) return <Navigate to="/welcome" replace state={{ redirectTo: here }} />;
    return element;
  };

  return (
    <Routes>
      <Route path="/" element={user ? <Navigate to={home} replace /> : <LandingPage />} />
      <Route path="/guide" element={<LandingPage />} />
      {/* After signing in, go back to the page that sent you to /login (e.g. a profile link) */}
      <Route path="/login" element={!user ? <LoginPage /> : <Navigate to={location.state?.redirectTo ?? home} replace state={location.state} />} />
      <Route
        path="/welcome"
        element={!user
          ? <Navigate to="/login" replace />
          : needsOnboarding ? <OnboardingPage /> : <Navigate to={location.state?.redirectTo ?? "/dashboard"} replace />}
      />
      <Route element={requireAccount(<Layout />)}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/problems" element={<ProblemsPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route path="/profile/:profileId" element={<ProfilePage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
