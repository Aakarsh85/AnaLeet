import React, { useState, useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../App.jsx";
import { calcStreak } from "../lib/dataProcessor.js";
import { fetchLeaderboard, profilePath } from "../lib/profiles.js";
import { useProblems } from "../lib/useProblems.js";
import DisplayNameEditor from "../components/DisplayNameEditor.jsx";
import { Avatar, BentoCard, ErrorBanner, PageHeader, RANK_ACCENT, C, LoadingSpinner, usePageTitle } from "../components/UI.jsx";

// ─── Constants ────────────────────────────────────────────────────────────────
// `key` is kept in the URL (?range=week) so returning from a profile page
// restores the same view.
const TIME_FILTERS = [
  { key: "week",  label: "This Week",  days: 7    },
  { key: "month", label: "This Month", days: 30   },
  { key: "all",   label: "All Time",   days: null },
];
const DEFAULT_FILTER = "all";

// The podium is only shown once there are at least 3 entries; until then
// everyone is listed in the rankings table.
const PODIUM_SIZE = 3;
function podiumSizeFor(entries) {
  return entries.length >= PODIUM_SIZE ? PODIUM_SIZE : 0;
}

// Link target + state for an entry's profile; null if it can't be linked
// (e.g. the database hasn't been updated with profile ids yet).
function useProfileLink() {
  const location = useLocation();
  const backTo = location.pathname + location.search;
  return (entry) => {
    const to = profilePath(entry.public_id);
    return to ? { to, state: { backTo } } : null;
  };
}

// ─── Podium ───────────────────────────────────────────────────────────────────
function PodiumCard({ entry, rank, link }) {
  const [hover, setHover] = useState(false);
  const accent        = RANK_ACCENT[rank];
  const isFirst       = rank === 1;
  const isCurrentUser = entry.is_current_user;

  const card = (
    <BentoCard
      style={{
        padding: isFirst ? "28px 24px" : "20px 24px",
        display: "flex", flexDirection: "column", alignItems: "center", gap: 12,
        position: "relative", height: "100%",
        transition: "border-color 0.15s, box-shadow 0.15s",
        ...(isFirst       && { border: `1px solid rgba(245,158,11,0.35)`, boxShadow: "0 0 30px rgba(245,158,11,0.08)" }),
        ...(isCurrentUser && !isFirst && { border: `1px solid rgba(0,112,255,0.3)` }),
        ...(link && hover && { border: `1px solid ${accent}80`, boxShadow: `0 0 24px ${accent}26` }),
      }}
    >
      <span style={{ position: "absolute", top: 12, left: 16, fontSize: 12, fontWeight: 900, color: accent, fontFamily: "monospace" }}>
        #{rank}
      </span>
      {link && (
        <span className="material-symbols-outlined" style={{ position: "absolute", top: 10, right: 14, fontSize: 18, color: hover ? accent : C.subtle, transition: "color 0.15s" }}>
          arrow_outward
        </span>
      )}

      <Avatar name={entry.display_name} size={isFirst ? 72 : 56} accent={accent} />

      {/* Name + solved */}
      <div style={{ textAlign: "center" }}>
        <p style={{ fontSize: isFirst ? 16 : 14, fontWeight: 700, color: isCurrentUser ? C.blue : C.heading, marginBottom: 2 }}>
          {entry.display_name}
          {isCurrentUser && <span style={{ fontSize: 10, color: C.blue, marginLeft: 6 }}>YOU</span>}
        </p>
        <p style={{ fontSize: 12, color: C.muted }}>{entry.total_solved} solved</p>
      </div>

      {/* Accuracy + points chips */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
        <span style={{
          padding: "3px 8px", borderRadius: 9999, fontSize: 10, fontWeight: 700,
          background: `${accent}18`, color: accent, border: `1px solid ${accent}30`,
        }}>
          {Number(entry.accuracy)}% ACC
        </span>
        <span style={{
          padding: "3px 8px", borderRadius: 9999, fontSize: 10, fontWeight: 700,
          background: "rgba(0,112,255,0.1)", color: C.blue, border: "1px solid rgba(0,112,255,0.2)",
        }}>
          {Number(entry.points).toLocaleString()} PTS
        </span>
      </div>
    </BentoCard>
  );

  if (!link) return card;
  return (
    <Link
      to={link.to}
      state={link.state}
      aria-label={`View ${entry.display_name}'s profile (rank ${rank})`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      style={{ display: "block", textDecoration: "none", color: "inherit", borderRadius: 12, transform: hover ? "translateY(-3px)" : "none", transition: "transform 0.15s" }}
    >
      {card}
    </Link>
  );
}

export function Podium({ entries }) {
  const linkFor = useProfileLink();
  // Visual order: 2nd · 1st · 3rd
  const slots = [
    { entry: entries[1], rank: 2 },
    { entry: entries[0], rank: 1 },
    { entry: entries[2], rank: 3 },
  ].filter((s) => s.entry);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 24, alignItems: "stretch" }}>
      {slots.map(({ entry, rank }) => (
        <PodiumCard key={rank} entry={entry} rank={rank} link={linkFor(entry)} />
      ))}
    </div>
  );
}

// ─── Rankings table ───────────────────────────────────────────────────────────
function AccuracyCell({ value }) {
  const color = value >= 80 ? C.easy : value >= 60 ? C.medium : C.hard;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{ width: 64, height: 4, background: C.track, borderRadius: 9999, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${value}%`, background: color, borderRadius: 9999 }} />
      </div>
      <span style={{ fontSize: 12, color: C.muted, fontFamily: "monospace" }}>{value}%</span>
    </div>
  );
}

function Row({ entry, rank, link }) {
  const navigate = useNavigate();
  const [hover, setHover] = useState(false);
  const isCurrentUser = entry.is_current_user;
  const nameColor = isCurrentUser || (link && hover) ? C.blue : C.heading;

  // The whole row is clickable with the mouse; keyboard users reach the
  // profile through the name, which is a real link.
  function openProfile(e) {
    if (!link || e.target.closest("a, button")) return;
    navigate(link.to, { state: link.state });
  }

  const name = (
    <span style={{ fontSize: 13, fontWeight: 600, color: nameColor, textDecoration: link && hover ? "underline" : "none", textUnderlineOffset: 3 }}>
      {entry.display_name}
      {isCurrentUser && <span style={{ fontSize: 10, color: C.blue, marginLeft: 6 }}>(You)</span>}
    </span>
  );

  return (
    <tr
      onClick={openProfile}
      title={link ? `View ${entry.display_name}'s profile` : undefined}
      style={{
        borderBottom: `1px solid ${C.border}`,
        background: hover ? C.rowHover : isCurrentUser ? "rgba(0,112,255,0.06)" : "transparent",
        transition: "background 0.1s",
        cursor: link ? "pointer" : "default",
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <td style={{ padding: "14px 16px", fontSize: 13, fontWeight: 700, color: isCurrentUser ? C.blue : C.muted, fontFamily: "monospace" }}>
        {rank}
      </td>
      <td style={{ padding: "14px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Avatar
            name={entry.display_name}
            size={32}
            accent={isCurrentUser ? C.blue : C.gray}
            background={isCurrentUser ? "rgba(0,112,255,0.15)" : C.container}
            borderColor={isCurrentUser ? "rgba(0,112,255,0.3)" : C.border}
            color={isCurrentUser ? C.blue : C.muted}
          />
          {link
            ? <Link to={link.to} state={link.state} style={{ textDecoration: "none" }}
                onFocus={() => setHover(true)} onBlur={() => setHover(false)}>{name}</Link>
            : name}
        </div>
      </td>
      <td style={{ padding: "14px 16px", fontSize: 13, fontWeight: 600, color: C.heading }}>{entry.total_solved}</td>
      <td style={{ padding: "14px 16px", fontSize: 13, color: C.muted }}>{entry.total_submissions}</td>
      <td style={{ padding: "14px 16px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {Number(entry.easy_solved)   > 0 && <span style={{ padding: "2px 6px", borderRadius: 4, fontSize: 10, fontWeight: 700, background: "rgba(34,197,94,0.1)",  color: C.easy,   border: "1px solid rgba(34,197,94,0.2)"  }}>{entry.easy_solved}E</span>}
          {Number(entry.medium_solved) > 0 && <span style={{ padding: "2px 6px", borderRadius: 4, fontSize: 10, fontWeight: 700, background: "rgba(245,158,11,0.1)", color: C.medium, border: "1px solid rgba(245,158,11,0.2)" }}>{entry.medium_solved}M</span>}
          {Number(entry.hard_solved)   > 0 && <span style={{ padding: "2px 6px", borderRadius: 4, fontSize: 10, fontWeight: 700, background: "rgba(244,63,94,0.1)",  color: C.hard,   border: "1px solid rgba(244,63,94,0.2)"  }}>{entry.hard_solved}H</span>}
        </div>
      </td>
      <td style={{ padding: "14px 16px" }}><AccuracyCell value={Number(entry.accuracy)} /></td>
      <td style={{ padding: "14px 16px", fontSize: 14, fontWeight: 800, color: isCurrentUser ? C.blue : C.heading }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          {Number(entry.points).toLocaleString()}
          {link && (
            <span className="material-symbols-outlined" aria-hidden="true"
              style={{ fontSize: 18, color: hover ? C.blue : "transparent", transition: "color 0.15s" }}>
              chevron_right
            </span>
          )}
        </div>
      </td>
    </tr>
  );
}

export function RankingsTable({ entries }) {
  const linkFor         = useProfileLink();
  const podiumSize      = podiumSizeFor(entries);
  const tableEntries    = entries.slice(podiumSize);
  const currentUserRank = entries.findIndex((e) => e.is_current_user) + 1;
  const currentEntry    = entries[currentUserRank - 1];
  // Repeat the current user's row under the table when they're on the podium
  const showStickyRow   = currentUserRank > 0 && currentUserRank <= podiumSize;

  return (
    <BentoCard style={{ overflow: "hidden", marginBottom: 24 }}>
      <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.border}`, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, color: C.heading }}>Global Rankings</h3>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span className="material-symbols-outlined" style={{ fontSize: 16, color: C.muted }}>group</span>
          <span style={{ fontSize: 12, color: C.muted }}>{entries.length} participants · click anyone to view their profile</span>
        </div>
      </div>

      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ background: C.rowHead, borderBottom: `1px solid ${C.border}` }}>
            {["Rank", "User", "Solved", "Submissions", "Breakdown", "Accuracy", "Points"].map((h) => (
              <th key={h} style={{ padding: "12px 16px", textAlign: "left", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: C.subtle, whiteSpace: "nowrap" }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tableEntries.length === 0 && (
            <tr>
              <td colSpan={7} style={{ textAlign: "center", padding: 40, color: C.muted, fontSize: 13 }}>
                {entries.length === 0 ? "No participants yet." : "No other participants yet."}
              </td>
            </tr>
          )}
          {tableEntries.map((entry, i) => (
            <Row key={entry.public_id ?? podiumSize + i} entry={entry} rank={podiumSize + i + 1} link={linkFor(entry)} />
          ))}

          {/* Current user's row repeated here if they're on the podium (not in the table) */}
          {showStickyRow && (
            <>
              <tr>
                <td colSpan={7} style={{ padding: "4px 16px", background: C.rowFoot }}>
                  <span style={{ fontSize: 10, color: C.subtle }}>· · ·</span>
                </td>
              </tr>
              <Row entry={currentEntry} rank={currentUserRank} link={linkFor(currentEntry)} />
            </>
          )}
        </tbody>
      </table>
    </BentoCard>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function LeaderboardPage() {
  usePageTitle("Leaderboard");
  const { user }                        = useAuth();
  const { problems: myProblems }        = useProblems();
  const linkFor                         = useProfileLink();
  const [searchParams, setSearchParams] = useSearchParams();
  const [entries, setEntries]           = useState([]);
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState(null);
  const [reloadKey, setReloadKey]       = useState(0);

  const filter = TIME_FILTERS.find((f) => f.key === searchParams.get("range"))
    ?? TIME_FILTERS.find((f) => f.key === DEFAULT_FILTER);

  function selectFilter(key) {
    // replace: switching filters shouldn't pile up browser history entries
    setSearchParams(key === DEFAULT_FILTER ? {} : { range: key }, { replace: true });
  }

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchLeaderboard({ days: filter.days })
      // Before leaderboard.sql is re-run, the function returns user_id instead
      // of is_current_user — handle both.
      .then((lb) => lb.map((e) => ({ ...e, is_current_user: e.is_current_user ?? e.user_id === user.id })))
      .then((lb) => { if (!cancelled) setEntries(lb); })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [user, filter.days, reloadKey]);

  const myStats = useMemo(() => {
    const rank = entries.findIndex((e) => e.is_current_user) + 1;
    if (!rank) return null;
    return { ...entries[rank - 1], rank, streak: calcStreak(myProblems), total: entries.length };
  }, [entries, myProblems]);

  if (loading) return <LoadingSpinner />;

  const myProfileLink = myStats ? linkFor(myStats) : null;

  return (
    <div style={{ maxWidth: 1440, margin: "0 auto" }}>

      <PageHeader title="Global Leaderboard" subtitle="Comparing performance across the LeetFlow network.">
        {/* Time filter */}
        <div role="group" aria-label="Time range" style={{ display: "flex", gap: 4, background: C.container, padding: 4, borderRadius: 8, border: `1px solid ${C.border}` }}>
          {TIME_FILTERS.map((f) => (
            <button key={f.key} onClick={() => selectFilter(f.key)} style={{
              padding: "6px 14px", borderRadius: 6, fontSize: 12, fontWeight: 600,
              border: "none", cursor: "pointer", transition: "all 0.15s",
              background: filter.key === f.key ? C.blue : "transparent",
              color:      filter.key === f.key ? "#fff" : C.muted,
            }}>
              {f.label}
            </button>
          ))}
        </div>
      </PageHeader>

      <ErrorBanner message={error} onRetry={() => setReloadKey((k) => k + 1)} />

      {podiumSizeFor(entries) > 0 && <Podium entries={entries} />}

      <RankingsTable entries={entries} />

      {/* Current user stat strip */}
      {myStats && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>

          <BentoCard style={{ padding: 20, display: "flex", alignItems: "center", gap: 16 }}>
            <span className="material-symbols-outlined" style={{ color: C.blue, fontSize: 22, fontVariationSettings: "'FILL' 1" }}>emoji_events</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: C.muted, marginBottom: 4 }}>Your Rank</p>
              <p style={{ fontSize: 24, fontWeight: 900, color: C.heading }}>
                #{myStats.rank} <span style={{ fontSize: 13, color: C.muted, fontWeight: 400 }}>of {myStats.total} as {myStats.display_name}</span>
              </p>
              <div style={{ marginTop: 6, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
                <DisplayNameEditor currentName={myStats.display_name} onSaved={() => setReloadKey((k) => k + 1)} />
                <Link to="/settings" style={{ color: C.blue, fontSize: 12, textDecoration: "none", display: "flex", alignItems: "center", gap: 4 }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 14 }}>badge</span>
                  Edit profile
                </Link>
                {myProfileLink && (
                  <Link to={myProfileLink.to} state={myProfileLink.state}
                    style={{ color: C.blue, fontSize: 12, textDecoration: "none", display: "flex", alignItems: "center", gap: 4 }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 14 }}>person</span>
                    View my profile
                  </Link>
                )}
              </div>
            </div>
          </BentoCard>

          <BentoCard style={{ padding: 20, display: "flex", alignItems: "center", gap: 16 }}>
            <span className="material-symbols-outlined" style={{ color: C.peach, fontSize: 22, fontVariationSettings: "'FILL' 1" }}>local_fire_department</span>
            <div>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: C.muted, marginBottom: 4 }}>Active Streak</p>
              <p style={{ fontSize: 24, fontWeight: 900, color: C.heading }}>
                {myStats.streak} <span style={{ fontSize: 13, color: C.muted, fontWeight: 400 }}>days</span>
              </p>
            </div>
          </BentoCard>

          <BentoCard style={{ padding: 20, display: "flex", alignItems: "center", gap: 16 }}>
            <span className="material-symbols-outlined" style={{ color: C.medium, fontSize: 22, fontVariationSettings: "'FILL' 1" }}>stars</span>
            <div>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: C.muted, marginBottom: 4 }}>Your Points</p>
              <p style={{ fontSize: 24, fontWeight: 900, color: C.heading }}>
                {Number(myStats.points).toLocaleString()} <span style={{ fontSize: 12, color: C.muted, fontWeight: 400 }}>pts</span>
              </p>
            </div>
          </BentoCard>

        </div>
      )}
    </div>
  );
}
