import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { fetchPublicProfile, optionLabel, LANGUAGES, EXPERIENCE_LEVELS, GOALS } from "../lib/profiles.js";
import { difficultyBreakdown, problemTitle, problemUrl, streakFromDays } from "../lib/dataProcessor.js";
import ActivityHeatmap from "../components/charts/ActivityHeatmap.jsx";
import DifficultyBars from "../components/charts/DifficultyBars.jsx";
import { Avatar, BentoCard, DiffBadge, ErrorBanner, StatCard, RANK_ACCENT, C, LoadingSpinner, usePageTitle } from "../components/UI.jsx";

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
      onMouseLeave={e => e.currentTarget.style.color = "var(--muted)"}>
      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>arrow_back</span>
      Back to Leaderboard
    </Link>
  );
}

function EmptyNote({ children }) {
  return <p style={{ color: C.muted, fontSize: 13 }}>{children}</p>;
}

function Chip({ icon, children }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "4px 10px", borderRadius: 9999, fontSize: 12, fontWeight: 600, color: C.text, background: C.container, border: `1px solid ${C.border}` }}>
      <span className="material-symbols-outlined" style={{ fontSize: 14, color: C.muted }}>{icon}</span>
      {children}
    </span>
  );
}

function ExternalLink({ href, label, children }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label}
      style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 8, fontSize: 13, fontWeight: 600, color: C.text, background: C.container, border: `1px solid ${C.border}`, textDecoration: "none" }}>
      {children}
      <span className="material-symbols-outlined" style={{ fontSize: 14, color: C.subtle }}>open_in_new</span>
    </a>
  );
}

// Usernames were validated when saved; encode anyway before building URLs.
const leetcodeUrl = (u) => `https://leetcode.com/u/${encodeURIComponent(u)}/`;
const githubUrl = (u) => `https://github.com/${encodeURIComponent(u)}`;

function ProfileHeader({ profile }) {
  const stats = profile.stats;
  const details = profile.details ?? {};
  const rank = stats ? Number(stats.rank) : null;
  const accent = RANK_ACCENT[rank] ?? C.blue;
  const memberSince = formatDate(profile.member_since, "MMM yyyy");
  const chips = [
    details.organization && { icon: "school", text: details.organization },
    details.location && { icon: "location_on", text: details.location },
    optionLabel(EXPERIENCE_LEVELS, details.experience_level) && { icon: "trending_up", text: optionLabel(EXPERIENCE_LEVELS, details.experience_level) },
    optionLabel(GOALS, details.goal) && { icon: "flag", text: optionLabel(GOALS, details.goal) },
    optionLabel(LANGUAGES, details.preferred_language) && { icon: "code", text: optionLabel(LANGUAGES, details.preferred_language) },
  ].filter(Boolean);
  const hasLinks = details.leetcode_username || details.github_username;

  return (
    <BentoCard style={{ padding: 28, position: "relative", overflow: "hidden" }}>
      <div style={{ position: "absolute", top: 0, right: 0, width: 220, height: 220, background: `${accent}18`, borderRadius: "50%", transform: "translate(35%, -45%)", filter: "blur(50px)" }} />
      <div style={{ position: "relative", display: "flex", alignItems: "flex-start", gap: 24, flexWrap: "wrap" }}>
        <Avatar name={profile.display_name} size={80} accent={accent} />

        <div style={{ flex: 1, minWidth: 260 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2 style={{ fontSize: 28, fontWeight: 900, letterSpacing: "-0.02em", color: C.heading, overflowWrap: "anywhere" }}>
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
              {rank ? <>Rank <strong style={{ color: C.heading }}>#{rank}</strong> of {Number(stats.participants)}</> : "Not ranked yet"}
            </span>
            {memberSince && (
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>calendar_month</span>
                Member since {memberSince}
              </span>
            )}
          </div>

          {details.bio && <p style={{ fontSize: 14, color: C.text, lineHeight: 1.6, marginTop: 14, maxWidth: 640, overflowWrap: "anywhere" }}>{details.bio}</p>}

          {chips.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
              {chips.map((c) => <Chip key={c.icon} icon={c.icon}>{c.text}</Chip>)}
            </div>
          )}

          {hasLinks && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
              {details.leetcode_username && (
                <ExternalLink href={leetcodeUrl(details.leetcode_username)} label="LeetCode profile">
                  <span style={{ fontWeight: 800, color: C.medium }}>LC</span> {details.leetcode_username}
                </ExternalLink>
              )}
              {details.github_username && (
                <ExternalLink href={githubUrl(details.github_username)} label="GitHub profile">
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>terminal</span> {details.github_username}
                </ExternalLink>
              )}
            </div>
          )}
        </div>

        {profile.is_current_user && (
          <Link to="/settings" style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 8, background: C.blue, color: "#fff", fontSize: 13, fontWeight: 700, textDecoration: "none" }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>edit</span>
            Edit profile
          </Link>
        )}
      </div>
    </BentoCard>
  );
}

function TopTopics({ topics }) {
  const max = Math.max(1, ...topics.map((t) => Number(t.solved)));
  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <h3 style={{ fontSize: 18, fontWeight: 700, color: C.heading, marginBottom: 20 }}>Top Topics</h3>
      {topics.length === 0 ? (
        <EmptyNote>No solved problems with topic tags yet.</EmptyNote>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {topics.map((t) => (
            <div key={t.tag}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                <span style={{ color: C.text, textTransform: "capitalize" }}>{t.tag}</span>
                <span style={{ color: C.blue, fontWeight: 700 }}>{Number(t.solved)} solved</span>
              </div>
              <div style={{ height: 4, background: C.track, borderRadius: 9999, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${(Number(t.solved) / max) * 100}%`, background: C.blue, transition: "width 0.6s ease" }} />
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
      <h3 style={{ fontSize: 18, fontWeight: 700, color: C.heading, marginBottom: 20 }}>Recently Solved</h3>
      {recent.length === 0 ? (
        <EmptyNote>Nothing solved yet.</EmptyNote>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {recent.map((p) => (
            <div key={p.problem_name} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", background: C.container, borderRadius: 8, border: `1px solid ${C.border}` }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <a href={problemUrl(p)} target="_blank" rel="noreferrer"
                  style={{ display: "block", fontSize: 13, fontWeight: 600, color: C.heading, textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  onMouseEnter={e => e.currentTarget.style.color = C.blue}
                  onMouseLeave={e => e.currentTarget.style.color = "var(--heading)"}>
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
export function ProfileView({ profile }) {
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
        <ProfileHeader profile={profile} />
      </div>

      {!stats && (
        <div style={{ gridColumn: "span 12" }}>
          <BentoCard style={{ padding: "16px 20px", display: "flex", alignItems: "center", gap: 10, borderLeft: "4px solid rgba(0,112,255,0.35)" }}>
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
        <StatCard icon="local_fire_department" label="Current Streak" value={`${streak} ${streak === 1 ? "Day" : "Days"}`}
          sub={streak > 7 ? "On fire! 🔥" : "Consecutive days with a solve"} accent={C.peach} />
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
  const location = useLocation();
  // Return to the leaderboard view the user came from (keeps its time filter)
  const backTo = location.state?.backTo ?? "/leaderboard";

  // The result is tagged with the id it was loaded for, so switching to
  // another profile shows the spinner.
  const [result, setResult] = useState({ id: null, profile: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  usePageTitle(result.profile?.display_name ? `${result.profile.display_name}'s profile` : "Profile");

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
          <h3 style={{ fontSize: 18, fontWeight: 700, color: C.heading }}>Profile not found</h3>
          <p style={{ fontSize: 13, color: C.muted, maxWidth: 360 }}>
            This profile doesn't exist or is no longer available. Pick someone from the leaderboard instead.
          </p>
        </BentoCard>
      )}

      {profile && <ProfileView profile={profile} />}
    </div>
  );
}
