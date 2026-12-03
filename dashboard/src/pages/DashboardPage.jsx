import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useProblems } from "../lib/useProblems.js";
import { useMyProfile } from "../lib/useMyProfile.js";
import { DEFAULT_DAILY_GOAL } from "../lib/profiles.js";
import {
  buildDifficultyData, calcStreak, generateInsights, effectiveStatus, localDateKey,
  problemTitle, problemUrl, solvedProblems, buildPersonalRecords,
} from "../lib/dataProcessor.js";
import ActivityHeatmap from "../components/charts/ActivityHeatmap.jsx";
import DifficultyBars from "../components/charts/DifficultyBars.jsx";
import TimeTrendChart from "../components/charts/TimeTrendChart.jsx";
import {
  BentoCard, StatCard, InsightCard, DiffBadge, ErrorBanner, PageHeader, STATUS_META, C, LoadingSpinner, usePageTitle,
} from "../components/UI.jsx";

function greeting(date = new Date()) {
  const h = date.getHours();
  return h < 5 ? "Burning the midnight oil" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function timeAgo(iso) {
  if (!iso) return "";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60_000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

// Shown to new users until their first problem is recorded
function GetStarted() {
  const steps = [
    { icon: "download", title: "Install the extension", text: "Download it and load it in Chrome — takes about 2 minutes.", action: <a href="/leetflow-extension.zip" download style={{ color: C.blue, fontWeight: 600, textDecoration: "none" }}>Download →</a> },
    { icon: "login", title: "Stay signed in here", text: "The extension uses your sign-in on this site automatically." },
    { icon: "code", title: "Solve a problem on LeetCode", text: "Write some code or submit. It'll show up here.", action: <a href="https://leetcode.com/problemset/" target="_blank" rel="noreferrer" style={{ color: C.blue, fontWeight: 600, textDecoration: "none" }}>Open LeetCode →</a> },
  ];
  return (
    <BentoCard style={{ padding: 28, marginBottom: 24, background: "linear-gradient(135deg, rgba(0,112,255,0.12), rgba(107,124,255,0.05))" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 16, flexWrap: "wrap", marginBottom: 20 }}>
        <div>
          <h3 style={{ fontSize: 20, fontWeight: 800, color: C.heading }}>Let's get your first problem tracked</h3>
          <p style={{ fontSize: 14, color: C.muted, marginTop: 4 }}>Your charts fill in automatically once the extension records something.</p>
        </div>
        <Link to="/guide#setup" style={{ fontSize: 13, fontWeight: 700, color: C.blue, textDecoration: "none", whiteSpace: "nowrap" }}>Full setup guide →</Link>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
        {steps.map((s, i) => (
          <div key={s.title} style={{ padding: 16, borderRadius: 10, background: C.card, border: `1px solid ${C.border}` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <span style={{ width: 26, height: 26, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,112,255,0.12)", color: C.blue, fontSize: 13, fontWeight: 800 }}>{i + 1}</span>
              <span style={{ fontSize: 14, fontWeight: 700, color: C.heading }}>{s.title}</span>
            </div>
            <p style={{ fontSize: 13, color: C.muted, lineHeight: 1.5 }}>{s.text}</p>
            {s.action && <p style={{ fontSize: 13, marginTop: 8 }}>{s.action}</p>}
          </div>
        ))}
      </div>
    </BentoCard>
  );
}

function RecentSolves({ problems }) {
  const recent = problems.slice(0, 5);
  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <h3 style={{ fontSize: 18, fontWeight: 700, color: C.heading, marginBottom: 16 }}>Recent Activity</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {recent.length === 0 && <p style={{ color: C.muted, fontSize: 13 }}>Nothing recorded yet.</p>}
        {recent.map((p) => {
          const status = STATUS_META[effectiveStatus(p)];
          const mins = Math.floor((p.time_taken || 0) / 60);
          const secs = ((p.time_taken || 0) % 60).toString().padStart(2, "0");
          return (
            <a key={p.id} href={problemUrl(p)} target="_blank" rel="noreferrer"
              style={{ display: "block", padding: "10px 12px", background: C.container, borderRadius: 8, border: `1px solid ${C.border}`, transition: "border-color 0.15s", textDecoration: "none" }}
              onMouseEnter={e => e.currentTarget.style.borderColor = "rgba(0,112,255,0.4)"}
              onMouseLeave={e => e.currentTarget.style.borderColor = "var(--border)"}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <p style={{ fontSize: 13, fontWeight: 700, color: C.heading, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{problemTitle(p)}</p>
                <DiffBadge diff={p.difficulty} />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 11, color: C.muted, marginTop: 6 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 4, color: status.color }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 14, fontVariationSettings: "'FILL' 1" }}>{status.icon}</span>
                  {status.label}
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 14 }}>timer</span>
                  {mins}m {secs}s
                </span>
                {p.attempts > 1 && <span>{p.attempts} tries</span>}
                <span style={{ marginLeft: "auto", color: C.subtle, whiteSpace: "nowrap" }}>{timeAgo(p.started_at)}</span>
              </div>
            </a>
          );
        })}
      </div>
      {recent.length > 0 && (
        <Link to="/problems" style={{ display: "block", textAlign: "center", textDecoration: "none", width: "100%", marginTop: 14, padding: "8px", fontSize: 12, fontWeight: 700, color: C.blue, background: "transparent", border: "1px solid rgba(0,112,255,0.2)", borderRadius: 8, transition: "background 0.15s" }}
          onMouseEnter={e => e.currentTarget.style.background = "rgba(0,112,255,0.06)"}
          onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
          View all problems →
        </Link>
      )}
    </BentoCard>
  );
}

export default function DashboardPage() {
  usePageTitle("Dashboard");
  const { profile } = useMyProfile();
  const { problems, loading, error, refetch } = useProblems();
  const name = profile?.display_name;
  const dailyGoal = profile?.daily_goal ?? DEFAULT_DAILY_GOAL;

  const stats = useMemo(() => {
    const accepted = problems.filter(p => p.status === "accepted");
    const avgTime = accepted.length
      ? Math.round(accepted.reduce((s, p) => s + (p.time_taken || 0), 0) / accepted.length / 60)
      : 0;
    const today = localDateKey(new Date());
    return {
      total: solvedProblems(problems).length,
      avgTime,
      streak: calcStreak(problems),
      longestStreak: buildPersonalRecords(problems).longestStreak,
      insights: generateInsights(problems),
      todayCount: accepted.filter(p => localDateKey(p.started_at) === today).length,
    };
  }, [problems]);
  const difficulty = useMemo(() => buildDifficultyData(problems), [problems]);
  const goalPct = Math.min(100, Math.round((stats.todayCount / dailyGoal) * 100));

  if (loading) return <LoadingSpinner />;

  return (
    <div style={{ maxWidth: 1440, margin: "0 auto" }}>
      <PageHeader title={name ? `${greeting()}, ${name}` : greeting()} subtitle="Here's how your practice is going." />

      <ErrorBanner message={error} onRetry={refetch} />
      {!error && problems.length === 0 && <GetStarted />}

      {/* Bento Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 24 }}>

        {/* Summary cards */}
        <div style={{ gridColumn: "span 3" }}>
          <StatCard icon="flag" label="Today's Goal" value={`${stats.todayCount} / ${dailyGoal}`}
            sub={stats.todayCount >= dailyGoal ? "Goal reached — nice work! 🎯" : `${dailyGoal - stats.todayCount} more to go today`} accent={C.blue}>
            <div style={{ marginTop: 14, height: 6, background: C.track, borderRadius: 9999, overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${goalPct}%`, background: stats.todayCount >= dailyGoal ? C.easy : C.blue, borderRadius: 9999, transition: "width 0.6s ease" }} />
            </div>
            <Link to="/settings" style={{ display: "inline-block", fontSize: 11, color: C.subtle, marginTop: 8, textDecoration: "none" }}>Change goal</Link>
          </StatCard>
        </div>
        <div style={{ gridColumn: "span 3" }}>
          <StatCard icon="check_circle" label="Total Solved" value={stats.total} sub="Distinct problems accepted" accent={C.easy} />
        </div>
        <div style={{ gridColumn: "span 3" }}>
          <StatCard icon="local_fire_department" label="Current Streak" value={`${stats.streak} ${stats.streak === 1 ? "Day" : "Days"}`}
            sub={stats.longestStreak ? `Longest: ${stats.longestStreak} day${stats.longestStreak === 1 ? "" : "s"}` : "Solve one today to start"} accent={C.peach} />
        </div>
        <div style={{ gridColumn: "span 3" }}>
          <StatCard icon="avg_time" label="Avg Solve Time" value={`${stats.avgTime}m`} sub="Accepted solutions only" accent={C.indigo} />
        </div>

        {/* Heatmap */}
        <div style={{ gridColumn: "span 8" }}>
          <ActivityHeatmap problems={problems} />
        </div>

        {/* Difficulty distribution */}
        <div style={{ gridColumn: "span 4" }}>
          <DifficultyBars data={difficulty} />
        </div>

        {/* Time trend */}
        <div style={{ gridColumn: "span 8" }}>
          <TimeTrendChart problems={problems} />
        </div>

        {/* Recent solves */}
        <div style={{ gridColumn: "span 4" }}>
          <RecentSolves problems={problems} />
        </div>

        {/* Insights */}
        {stats.insights.length > 0 && (
          <div style={{ gridColumn: "span 12" }}>
            <BentoCard style={{ padding: 24 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 20 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span className="material-symbols-outlined" style={{ color: C.blue, fontVariationSettings: "'FILL' 1" }}>insights</span>
                  <h3 style={{ fontSize: 18, fontWeight: 700, color: C.heading }}>Smart Insights</h3>
                </div>
                <Link to="/analytics" style={{ fontSize: 12, fontWeight: 700, color: C.blue, textDecoration: "none" }}>More in Analytics →</Link>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
                {stats.insights.map((ins, i) => <InsightCard key={i} insight={ins} />)}
              </div>
            </BentoCard>
          </div>
        )}
      </div>
    </div>
  );
}
