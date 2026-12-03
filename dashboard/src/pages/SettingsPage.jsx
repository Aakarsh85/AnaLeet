import React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../App.jsx";
import { useMyProfile } from "../lib/useMyProfile.js";
import { profilePath, defaultDisplayName } from "../lib/profiles.js";
import { useTheme } from "../lib/theme.js";
import ProfileForm from "../components/ProfileForm.jsx";
import { BentoCard, ErrorBanner, LoadingSpinner, PageHeader, CardTitle, C, usePageTitle } from "../components/UI.jsx";

// Profile settings: opened from the user card at the bottom of the sidebar.
export default function SettingsPage() {
  usePageTitle("Profile settings");
  const { user } = useAuth();
  const { profile, error, loading, save, refresh } = useMyProfile();
  const { theme, setTheme } = useTheme();
  const publicLink = profilePath(profile?.public_id);

  if (loading) return <LoadingSpinner />;

  return (
    <div style={{ maxWidth: 960, margin: "0 auto" }}>
      <PageHeader title="Profile settings" subtitle={`Signed in as ${user?.email ?? ""}`}>
        {publicLink && (
          <Link to={publicLink} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.container, color: C.text, textDecoration: "none", fontSize: 13, fontWeight: 600 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>visibility</span>
            View my public profile
          </Link>
        )}
      </PageHeader>

      <ErrorBanner message={error} onRetry={refresh} />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 24 }}>
        <div style={{ gridColumn: "span 8" }}>
          <BentoCard style={{ padding: 28 }}>
            <CardTitle icon="badge" hint="Your display name is shown on the leaderboard; everything else appears on your public profile.">
              Profile
            </CardTitle>
            <ProfileForm profile={profile} fallbackName={defaultDisplayName(user?.id)}
              submitLabel="Save changes" onSubmit={(values) => save(values)} />
          </BentoCard>
        </div>

        <div style={{ gridColumn: "span 4", display: "flex", flexDirection: "column", gap: 24 }}>
          <BentoCard style={{ padding: 24 }}>
            <CardTitle icon="contrast">Appearance</CardTitle>
            <div style={{ display: "flex", gap: 8 }}>
              {[{ value: "dark", label: "Dark", icon: "dark_mode" }, { value: "light", label: "Light", icon: "light_mode" }].map((o) => (
                <button key={o.value} onClick={() => setTheme(o.value)} aria-pressed={theme === o.value}
                  style={{
                    flex: 1, padding: "12px 10px", borderRadius: 8, cursor: "pointer", fontSize: 13, fontWeight: 600,
                    display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
                    background: theme === o.value ? "rgba(0,112,255,0.12)" : C.container,
                    border: `1px solid ${theme === o.value ? "rgba(0,112,255,0.45)" : C.border}`,
                    color: theme === o.value ? C.blue : C.text,
                  }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 22 }}>{o.icon}</span>
                  {o.label}
                </button>
              ))}
            </div>
          </BentoCard>

          <BentoCard style={{ padding: 24 }}>
            <CardTitle icon="extension">Extension</CardTitle>
            <p style={{ fontSize: 13, color: C.muted, lineHeight: 1.6, marginBottom: 12 }}>
              The extension uses this account automatically while you're signed in here.
            </p>
            <Link to="/guide#setup" style={{ fontSize: 13, color: C.blue, textDecoration: "none", fontWeight: 600 }}>Setup guide →</Link>
          </BentoCard>
        </div>
      </div>
    </div>
  );
}
