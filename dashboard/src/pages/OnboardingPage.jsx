import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../App.jsx";
import { useMyProfile } from "../lib/useMyProfile.js";
import { defaultDisplayName } from "../lib/profiles.js";
import ProfileForm from "../components/ProfileForm.jsx";
import { BentoCard, Logo, ThemeToggle, C, usePageTitle } from "../components/UI.jsx";

// Shown once, right after signing up: set up your profile. Everything except
// the display name is optional and can be changed later in Profile settings.
export default function OnboardingPage() {
  usePageTitle("Welcome");
  const { user } = useAuth();
  const { profile, save } = useMyProfile();
  const navigate = useNavigate();
  const location = useLocation();
  const next = location.state?.redirectTo ?? "/dashboard";
  const defaultName = defaultDisplayName(user?.id);

  async function finish(values) {
    await save(values, { onboard: true });
    navigate(next, { replace: true });
  }

  async function skip() {
    await save({ display_name: profile?.display_name ?? defaultName }, { onboard: true });
    navigate(next, { replace: true });
  }

  return (
    <div style={{ minHeight: "100vh", background: C.surface, padding: "32px 24px 64px" }}>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 32 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Logo size={32} />
            <span style={{ fontSize: 20, fontWeight: 900, letterSpacing: "-0.03em", color: C.heading }}>LeetFlow</span>
          </div>
          <ThemeToggle />
        </header>

        <div style={{ marginBottom: 24 }}>
          <p style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: C.blue, marginBottom: 8 }}>Set up your profile</p>
          <h1 style={{ fontSize: 32, fontWeight: 900, letterSpacing: "-0.03em", color: C.heading }}>Welcome to LeetFlow 👋</h1>
          <p style={{ fontSize: 15, color: C.muted, marginTop: 8, lineHeight: 1.6 }}>
            Tell others a bit about yourself. Your display name appears on the leaderboard; the rest is optional and shows on
            your public profile. You can change all of it later from the sidebar.
          </p>
        </div>

        <BentoCard style={{ padding: 28 }}>
          <ProfileForm
            profile={profile}
            fallbackName={defaultName}
            submitLabel="Save and continue"
            onSubmit={finish}
            secondary={
              <button type="button" onClick={skip}
                style={{ background: "transparent", border: "none", color: C.muted, fontSize: 13, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3 }}>
                Skip for now
              </button>
            }
          />
        </BentoCard>
      </div>
    </div>
  );
}
