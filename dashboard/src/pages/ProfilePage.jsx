import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { useAuth } from "../App.jsx";
import { fetchPublicProfile } from "../lib/profiles.js";
import { difficultyBreakdown, problemTitle, problemUrl, streakFromDays } from "../lib/dataProcessor.js";
import ActivityHeatmap from "../components/charts/ActivityHeatmap.jsx";
import DifficultyBars from "../components/charts/DifficultyBars.jsx";
import DisplayNameEditor from "../components/DisplayNameEditor.jsx";
import { Avatar, BentoCard, DiffBadge, ErrorBanner, StatCard, RANK_ACCENT, C, LoadingSpinner } from "../components/UI.jsx";

function formatDate(value, pattern) {
  if (!value) return null;
  const date = parseISO(String(value));
  return Number.isNaN(date.getTime()) ? null : format(date, pattern);
}

function BackLink({ to }) {
  return (
    <Link to={to}
      style={{ display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 24, fontSize: 13, fontWeight: 600, color: C.muted, textDecoration: "none", transition: "color 0.15s" }}
      onMouseEnter={e => e.currentTarget.style.color = C.blue}
      onMouseLeave={e => e.currentTarget.style.color = C.muted}>
      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>arrow_back</span>
      Back to Leaderboard
    </Link>
  );
}

function EmptyNote({ children }) {
  return <p style={{ color: C.muted, fontSize: 13 }}>{children}</p>;
}

function ProfileHeader({ profile, userId, onNameSaved }) {
  const stats = profile.stats;
  const rank = stats ? Number(stats.rank) : null;
  const accent = RANK_ACCENT[rank] ?? C.blue;
  const memberSince = formatDate(profile.member_since, "MMM yyyy");

  return (
    <BentoCard style={{ padding: 28, display: "flex", alignItems: "center", gap: 24, position: "relative", overflow: "hidden" }}>
      <div style={{ position: "absolute", top: 0, right: 0, width: 220, height: 220, background: `${accent}10`, borderRadius: "50%", transform: "translate(35%, -45%)", filter: "blur(50px)" }} />
      <Avatar name={profile.display_name} size={80} accent={accent} />

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h2 style={{ fontSize: 28, fontWeight: 900, letterSpacing: "-0.02em", color: "#fff", overflowWrap: "anywhere" }}>
            {profile.display_name || "Unknown user"}
          </h2>
          {profile.is_current_user && (
            <span style={{ padding: "2px 8px", borderRadius: 9999, fontSize: 10, fontWeight: 800, letterSpacing: "0.05em", color: C.blue, background: "rgba(0,112,255,0.1)", border: "1px solid rgba(0,112,255,0.2)" }}>
              YOU
            </span>
          )}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, marginTop: 8, fontSize: 13, color: C.muted }}>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16, color: accent }}>military_tech</span>
            {rank ? <>Rank <strong style={{ color: "#fff" }}>#{rank}</strong> of {Number(stats.participants)}</> : "Not ranked yet"}
          </span>
          {memberSince && (
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>calendar_month</span>
              Member since {memberSince}
            </span>
          )}
        </div>
        {profile.is_current_user && userId && (
          <div style={{ marginTop: 12, maxWidth: 420 }}>
            <DisplayNameEditor userId={userId} currentName={profile.display_name} onSaved={onNameSaved} />
          </div>
        )}
      </div>
    </BentoCard>
  );
}

function TopTopics({ topics }) {
  const max = Math.max(1, ...topics.map((t) => Number(t.solved)));
  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <h3 style={{ fontSize: 18, fontWeight: 700, color: "#fff", marginBottom: 20 }}>Top Topics</h3>
      {topics.length === 0 ? (
        <EmptyNote>No solved problems with topic tags yet.</EmptyNote>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {topics.map((t) => (
            <div key={t.tag}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                <span style={{ color: "#e5e1e4", textTransform: "capitalize" }}>{t.tag}</span>
                <span style={{ color: C.blue, fontWeight: 700 }}>{Number(t.solved)} solved</span>
              </div>
              <div style={{ height: 4, background: "#353437", borderRadius: 9999, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${(Number(t.solved) / max) * 100}%`, background: C.blue, boxShadow: "0 0 10px rgba(0,112,255,0.5)", transition: "width 0.6s ease" }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </BentoCard>
  );
}

function RecentlySolved({ recent }) {
  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <h3 style={{ fontSize: 18, fontWeight: 700, color: "#fff", marginBottom: 20 }}>Recently Solved</h3>
      {recent.length === 0 ? (
        <EmptyNote>Nothing solved yet.</EmptyNote>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {recent.map((p) => (
            <div key={p.problem_name} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", background: C.container, borderRadius: 8, border: "1px solid #23232E" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <a href={problemUrl(p)} target="_blank" rel="noreferrer"
                  style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#fff", textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  onMouseEnter={e => e.currentTarget.style.color = C.blue}
                  onMouseLeave={e => e.currentTarget.style.color = "#fff"}>
                  {problemTitle(p)}
                </a>
                {formatDate(p.solved_on, "MMM d, yyyy") && (
                  <p style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>Solved {formatDate(p.solved_on, "MMM d, yyyy")}</p>
                )}
              </div>
              <DiffBadge diff={p.difficulty} />
            </div>
          ))}
        </div>
      )}
    </BentoCard>
  );
}

/** Renders a public profile (see get_public_profile in supabase/leaderboard.sql). */
export function ProfileView({ profile, userId, onNameSaved }) {
  const stats = profile.stats ?? null; // null until the user has solved something
  const activity = profile.activity ?? [];
  const countsByDate = useMemo(
    () => Object.fromEntries(activity.map((a) => [a.day, Number(a.solved) || 0])),
    [activity]
  );
  const streak = useMemo(() => streakFromDays(Object.keys(countsByDate)), [countsByDate]);
  const difficulty = useMemo(
    () => difficultyBreakdown({ easy: stats?.easy_solved, medium: stats?.medium_solved, hard: stats?.hard_solved }),
    [stats]
  );
  const name = profile.display_name || "This user";

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 24 }}>
      <div style={{ gridColumn: "span 12" }}>
        <ProfileHeader profile={profile} userId={userId} onNameSaved={onNameSaved} />
      </div>

      {!stats && (
        <div style={{ gridColumn: "span 12" }}>
          <BentoCard style={{ padding: "16px 20px", display: "flex", alignItems: "center", gap: 10, borderLeft: "4px solid rgba(176,198,255,0.3)" }}>
            <span className="material-symbols-outlined" style={{ color: C.blueDim, fontSize: 18 }}>info</span>
            <span style={{ fontSize: 13, color: C.text }}>
              {profile.is_current_user ? "You haven't" : `${name} hasn't`} solved any tracked problems yet.
            </span>
          </BentoCard>
        </div>
      )}

      <div style={{ gridColumn: "span 3" }}>
        <StatCard icon="check_circle" label="Problems Solved" value={Number(stats?.total_solved ?? 0)}
          sub={`${Number(stats?.easy_solved ?? 0)} Easy · ${Number(stats?.medium_solved ?? 0)} Medium · ${Number(stats?.hard_solved ?? 0)} Hard`} accent={C.blue} />
      </div>
      <div style={{ gridColumn: "span 3" }}>
        <StatCard icon="stars" label="Points" value={Number(stats?.points ?? 0).toLocaleString()} sub="Easy 1 · Medium 3 · Hard 5" accent={C.medium} />
      </div>
      <div style={{ gridColumn: "span 3" }}>
        <StatCard icon="target" label="Accuracy" value={stats ? `${Number(stats.accuracy)}%` : "—"}
          sub={`${Number(stats?.total_submissions ?? 0)} submissions`} accent={C.easy} />
      </div>
      <div style={{ gridColumn: "span 3" }}>
        <StatCard icon="local_fire_department" label="Current Streak" value={`${streak} Days`}
          sub={streak > 7 ? "On fire! 🔥" : "Consecutive days with a solve"} accent="#ffb599" />
      </div>

      <div style={{ gridColumn: "span 8" }}>
        <ActivityHeatmap countsByDate={countsByDate} />
      </div>
      <div style={{ gridColumn: "span 4" }}>
        <DifficultyBars data={difficulty} title="Solved by Difficulty" />
      </div>

      <div style={{ gridColumn: "span 5" }}>
        <TopTopics topics={profile.topics ?? []} />
      </div>
      <div style={{ gridColumn: "span 7" }}>
        <RecentlySolved recent={profile.recent ?? []} />
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const { profileId } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  // Return to the leaderboard view the user came from (keeps its time filter)
  const backTo = location.state?.backTo ?? "/leaderboard";

  // The result is tagged with the id it was loaded for: switching to another
  // profile shows the spinner, while reloading the same one (after a rename)
  // keeps the current page on screen.
  const [result, setResult] = useState({ id: null, profile: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchPublicProfile(profileId)
      .then((p) => { if (!cancelled) setResult({ id: profileId, profile: p, error: null }); })
      .catch((e) => {
        if (cancelled) return;
        const message = e?.message || String(e);
        setResult({
          id: profileId,
          profile: null,
          error: /get_public_profile/.test(message)
            ? "Profiles need the latest database setup — re-run supabase/leaderboard.sql in the Supabase SQL Editor."
            : message,
        });
      });
    return () => { cancelled = true; };
  }, [profileId, reloadKey]);

  if (result.id !== profileId) return <LoadingSpinner />;
  const { profile, error } = result;

  return (
    <div style={{ maxWidth: 1440, margin: "0 auto" }}>
      <BackLink to={backTo} />

      <ErrorBanner message={error} onRetry={() => setReloadKey((k) => k + 1)} />

      {!error && profile === null && (
        <BentoCard style={{ padding: 48, display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center" }}>
          <span className="material-symbols-outlined" style={{ fontSize: 40, color: C.muted }}>person_off</span>
          <h3 style={{ fontSize: 18, fontWeight: 700, color: "#fff" }}>Profile not found</h3>
          <p style={{ fontSize: 13, color: C.muted, maxWidth: 360 }}>
            This profile doesn't exist or is no longer available. Pick someone from the leaderboard instead.
          </p>
        </BentoCard>
      )}

      {profile && (
        <ProfileView profile={profile} userId={user?.id} onNameSaved={() => setReloadKey((k) => k + 1)} />
      )}
    </div>
  );
}
