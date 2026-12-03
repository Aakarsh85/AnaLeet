import React, { useState, useMemo } from "react";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from "recharts";
import { subDays, format, parseISO } from "date-fns";
import { useProblems } from "../lib/useProblems.js";
import { useTheme, tooltipStyle } from "../lib/theme.js";
import {
  buildSessionData, buildAttemptEfficiencyTrend, buildDifficultyProgressionData, buildSlowestProblems, localDateKey,
  buildPracticeSummary, buildWeekdayData, buildDifficultyTimeStats, buildPersonalRecords, buildRetryList, formatDuration,
} from "../lib/dataProcessor.js";
import { PeakHoursChart, EfficiencyChart } from "../components/charts/PerformanceCharts.jsx";
import TopicChart from "../components/charts/TopicChart.jsx";
import DateRangeFilter from "../components/DateRangeFilter.jsx";
import { BentoCard, CardTitle, DiffBadge, EmptyState, ErrorBanner, PageHeader, C, LoadingSpinner, usePageTitle } from "../components/UI.jsx";

const span = (n) => ({ gridColumn: `span ${n}` });

// ─── Summary ──────────────────────────────────────────────────────────────────
function SummaryStrip({ problems }) {
  const s = useMemo(() => buildPracticeSummary(problems), [problems]);
  const tiles = [
    { icon: "schedule", label: "Time practised", value: formatDuration(s.timeSeconds), accent: C.indigo },
    { icon: "edit_note", label: "Attempted", value: s.attempted, accent: C.blue },
    { icon: "check_circle", label: "Solved", value: s.solved, accent: C.easy },
    { icon: "target", label: "Acceptance", value: `${s.acceptance}%`, hint: `${s.submissions} submissions`, accent: C.medium },
    { icon: "repeat", label: "Tries per solve", value: s.avgAttemptsToSolve || "—", accent: C.peach },
    { icon: "event_available", label: "Active days", value: s.activeDays, accent: C.hard },
  ];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 16 }}>
      {tiles.map((t) => (
        <BentoCard key={t.label} style={{ padding: "16px 18px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 18, color: t.accent }}>{t.icon}</span>
            <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: C.muted }}>{t.label}</span>
          </div>
          <p style={{ fontSize: 26, fontWeight: 900, color: C.heading, letterSpacing: "-0.02em" }}>{t.value}</p>
          {t.hint && <p style={{ fontSize: 11, color: C.subtle, marginTop: 2 }}>{t.hint}</p>}
        </BentoCard>
      ))}
    </div>
  );
}

// ─── Burnout ──────────────────────────────────────────────────────────────────
function BurnoutMeter({ problems }) {
  // Risk = % of days with >2h of practice in the last 14 days
  const recent = problems.filter(p => new Date(p.started_at) > subDays(new Date(), 14));
  const dayTimes = {};
  recent.forEach(p => {
    const d = localDateKey(p.started_at);
    if (d) dayTimes[d] = (dayTimes[d] || 0) + (p.time_taken || 0);
  });
  const heavyDays = Object.values(dayTimes).filter(t => t > 7200).length;
  const risk = Math.min(100, Math.round((heavyDays / 14) * 100));
  const riskColor = risk < 30 ? C.easy : risk < 60 ? C.medium : C.hard;
  const riskLabel = risk < 30 ? "Low" : risk < 60 ? "Moderate" : "High";

  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <CardTitle hint="Last 14 days, whatever range is selected.">Burnout Risk</CardTitle>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
        <div style={{ position: "relative", width: 120, height: 120 }}>
          <svg width="120" height="120" style={{ transform: "rotate(-90deg)" }}>
            <circle cx="60" cy="60" r="50" fill="none" stroke="var(--track)" strokeWidth="8" />
            <circle cx="60" cy="60" r="50" fill="none" stroke={riskColor} strokeWidth="8"
              strokeDasharray={`${2 * Math.PI * 50}`}
              strokeDashoffset={`${2 * Math.PI * 50 * (1 - risk / 100)}`}
              strokeLinecap="round"
              style={{ transition: "stroke-dashoffset 1s ease, stroke 0.3s" }}
            />
          </svg>
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <span style={{ fontSize: 24, fontWeight: 900, color: riskColor }}>{risk}%</span>
            <span style={{ fontSize: 10, fontWeight: 700, color: C.muted, textTransform: "uppercase" }}>{riskLabel}</span>
          </div>
        </div>
        <p style={{ fontSize: 12, color: C.muted, textAlign: "center", lineHeight: 1.5 }}>
          {heavyDays} of 14 days had more than 2 hours of practice.
          {risk >= 60 && <span style={{ color: C.hard, fontWeight: 700 }}> Consider shorter focused sessions.</span>}
          {risk < 30 && <span style={{ color: C.easy, fontWeight: 700 }}> Your pacing is excellent!</span>}
        </p>
      </div>
    </BentoCard>
  );
}

// ─── Weekdays ─────────────────────────────────────────────────────────────────
const WEEKDAY_NAMES = { Mon: "Mondays", Tue: "Tuesdays", Wed: "Wednesdays", Thu: "Thursdays", Fri: "Fridays", Sat: "Saturdays", Sun: "Sundays" };

function WeekdayChart({ problems }) {
  const { chart } = useTheme();
  const data = useMemo(() => buildWeekdayData(problems), [problems]);
  const best = data.reduce((a, b) => (b.solved > a.solved ? b : a), data[0]);
  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <CardTitle hint={best.solved > 0 ? `You solve the most on ${WEEKDAY_NAMES[best.day]}.` : "Which days you practise."}>Practice by Weekday</CardTitle>
      <ResponsiveContainer width="100%" height={210}>
        <BarChart data={data} margin={{ top: 0, right: 0, left: -28, bottom: 0 }} barGap={2}>
          <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} vertical={false} />
          <XAxis dataKey="day" tick={{ fill: chart.tick, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fill: chart.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
          <Tooltip {...tooltipStyle(chart)} />
          <Legend iconType="circle" iconSize={8} formatter={(v) => <span style={{ fontSize: 11, color: chart.tick }}>{v}</span>} />
          <Bar dataKey="attempted" name="Attempted" fill={chart.softBar} radius={[3, 3, 0, 0]} maxBarSize={22} />
          <Bar dataKey="solved" name="Solved" fill={C.blue} radius={[3, 3, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </BentoCard>
  );
}

// ─── Solve time vs target ─────────────────────────────────────────────────────
function DifficultyTimeCard({ problems }) {
  const stats = useMemo(() => buildDifficultyTimeStats(problems), [problems]);
  const color = { easy: C.easy, medium: C.medium, hard: C.hard };
  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <CardTitle hint="Median time per accepted solve, against common interview targets (15 / 30 / 45 min).">Solve Time by Difficulty</CardTitle>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {stats.map((s) => {
          const scale = s.target * 2;
          const within = s.count > 0 && s.median <= s.target;
          return (
            <div key={s.difficulty}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6, gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: color[s.difficulty] }}>{s.name}</span>
                {s.count ? (
                  <span style={{ fontSize: 12, color: C.muted }}>
                    median <strong style={{ color: C.heading }}>{s.median}m</strong> · avg {s.average}m · best {s.fastest}m
                    <span style={{ marginLeft: 8, fontWeight: 700, color: within ? C.easy : C.medium }}>{within ? "on target" : `${s.median - s.target}m over`}</span>
                  </span>
                ) : (
                  <span style={{ fontSize: 12, color: C.subtle }}>No solves yet</span>
                )}
              </div>
              <div style={{ position: "relative", height: 8, background: C.track, borderRadius: 9999 }}>
                <div style={{ height: "100%", width: `${Math.min(100, (s.median / scale) * 100)}%`, background: color[s.difficulty], borderRadius: 9999, transition: "width 0.5s ease" }} />
                {/* target marker in the middle of the scale */}
                <div title={`Target: ${s.target}m`} style={{ position: "absolute", left: "50%", top: -4, width: 2, height: 16, background: C.heading, opacity: 0.6, borderRadius: 1 }} />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: C.subtle, marginTop: 4 }}>
                <span>0m</span><span>target {s.target}m</span><span>{scale}m+</span>
              </div>
            </div>
          );
        })}
      </div>
    </BentoCard>
  );
}

// ─── Sessions ─────────────────────────────────────────────────────────────────
function SessionTimeline({ problems }) {
  const data = useMemo(() => buildSessionData(problems), [problems]);
  const max = Math.max(1, ...data.map((s) => s.duration));

  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <CardTitle hint="Your 10 most recent practice days.">Session Timeline</CardTitle>
      {data.length === 0 ? (
        <EmptyState icon="timer" title="No sessions yet" />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {data.map((s) => (
            <div key={s.date} style={{ display: "grid", gridTemplateColumns: "110px 1fr auto", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: C.text }}>{format(parseISO(s.date), "EEE, MMM d")}</span>
              <div style={{ height: 8, background: C.track, borderRadius: 9999, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${(s.duration / max) * 100}%`, background: s.duration >= 120 ? C.hard : s.duration >= 60 ? C.medium : C.blue, borderRadius: 9999 }} />
              </div>
              <span style={{ fontSize: 12, color: C.muted, minWidth: 110, textAlign: "right" }}>
                <strong style={{ color: C.heading }}>{formatDuration(s.duration * 60)}</strong> · {s.problems} problem{s.problems === 1 ? "" : "s"}
              </span>
            </div>
          ))}
        </div>
      )}
    </BentoCard>
  );
}

function WeeklyComparison({ problems }) {
  const now = new Date();
  const thisWeek = problems.filter(p => new Date(p.started_at) > subDays(now, 7)).filter(p => p.status === "accepted");
  const lastWeek = problems.filter(p => {
    const d = new Date(p.started_at);
    return d > subDays(now, 14) && d <= subDays(now, 7) && p.status === "accepted";
  });
  const avg = (rows) => (rows.length ? Math.round(rows.reduce((s, p) => s + (p.time_taken || 0), 0) / rows.length / 60) : 0);

  const metrics = [
    { label: "Problems Solved", this: thisWeek.length, last: lastWeek.length, higherIsBetter: true },
    { label: "Avg Solve Time (m)", this: avg(thisWeek), last: avg(lastWeek), higherIsBetter: false },
  ];

  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <CardTitle hint="Last 7 days vs the 7 before, whatever range is selected.">This Week vs Last Week</CardTitle>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {metrics.map(m => {
          const diff = m.this - m.last;
          const pct = m.last > 0 ? Math.round((diff / m.last) * 100) : 0;
          const good = m.higherIsBetter ? diff >= 0 : diff <= 0;
          return (
            <div key={m.label} style={{ padding: 16, background: C.container, borderRadius: 8, border: `1px solid ${C.border}` }}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: C.muted, marginBottom: 12 }}>{m.label}</p>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end" }}>
                <div>
                  <span style={{ fontSize: 32, fontWeight: 900, color: C.heading }}>{m.this}</span>
                  <span style={{ fontSize: 12, color: C.muted, marginLeft: 6 }}>this week</span>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: m.last === 0 ? C.muted : good ? C.easy : C.hard }}>
                    {m.last === 0 ? "—" : `${pct >= 0 ? "+" : ""}${pct}%`}
                  </div>
                  <div style={{ fontSize: 11, color: C.muted }}>vs {m.last} last week</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </BentoCard>
  );
}

// ─── Trends ───────────────────────────────────────────────────────────────────
function AttemptEfficiencyChart({ problems }) {
  const { chart } = useTheme();
  const data = useMemo(() => buildAttemptEfficiencyTrend(problems), [problems]);
  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <CardTitle hint="% of solved problems that took one submission, by week.">First-Try Rate Over Time</CardTitle>
      {data.length === 0 ? (
        <EmptyState icon="trending_up">Not enough data yet.</EmptyState>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} vertical={false} />
            <XAxis dataKey="week" tick={{ fill: chart.tick, fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis domain={[0, 100]} tickFormatter={v => `${v}%`} tick={{ fill: chart.tick, fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
            <Tooltip {...tooltipStyle(chart)} cursor={{ stroke: chart.grid }} formatter={v => [`${v}%`, "First-try rate"]} />
            <Line type="monotone" dataKey="rate" stroke={C.blue} strokeWidth={2} dot={{ fill: C.blue, r: 3 }} activeDot={{ r: 5 }} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </BentoCard>
  );
}

function DifficultyProgressionChart({ problems }) {
  const { chart } = useTheme();
  const data = useMemo(() => buildDifficultyProgressionData(problems), [problems]);
  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <CardTitle hint="Accepted solves per difficulty each week.">Difficulty Progression</CardTitle>
      {data.length === 0 ? (
        <EmptyState icon="stacked_bar_chart">Not enough data yet.</EmptyState>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data} margin={{ top: 5, right: 0, left: -10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} vertical={false} />
            <XAxis dataKey="week" tick={{ fill: chart.tick, fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fill: chart.tick, fontSize: 11 }} axisLine={false} tickLine={false} width={30} />
            <Tooltip {...tooltipStyle(chart)} />
            <Legend iconType="circle" iconSize={8} formatter={(v) => <span style={{ fontSize: 11, color: chart.tick }}>{v}</span>} />
            <Bar dataKey="easy"   name="Easy"   stackId="a" fill={C.easy} />
            <Bar dataKey="medium" name="Medium" stackId="a" fill={C.medium} />
            <Bar dataKey="hard"   name="Hard"   stackId="a" fill={C.hard} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </BentoCard>
  );
}

// ─── Records and retry list ───────────────────────────────────────────────────
function PersonalRecords({ problems }) {
  const r = useMemo(() => buildPersonalRecords(problems), [problems]);
  const rows = [
    { icon: "local_fire_department", label: "Longest streak", value: r.longestStreak ? `${r.longestStreak} day${r.longestStreak === 1 ? "" : "s"}` : "—", accent: C.peach },
    { icon: "emoji_events", label: "Best day", value: r.bestDay ? `${r.bestDay.solved} solved` : "—", sub: r.bestDay && format(parseISO(r.bestDay.date), "MMM d, yyyy"), accent: C.medium },
    ...["easy", "medium", "hard"].map((d) => ({
      icon: "bolt", label: `Fastest ${d}`,
      value: r.fastest[d] ? formatDuration(r.fastest[d].seconds) : "—",
      sub: r.fastest[d]?.name, accent: { easy: C.easy, medium: C.medium, hard: C.hard }[d],
    })),
  ];
  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <CardTitle icon="military_tech">Personal Records</CardTitle>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {rows.map((row) => (
          <div key={row.label} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", background: C.container, borderRadius: 8, border: `1px solid ${C.border}` }}>
            <span className="material-symbols-outlined" style={{ fontSize: 20, color: row.accent }}>{row.icon}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: 12, color: C.muted }}>{row.label}</p>
              {row.sub && <p style={{ fontSize: 11, color: C.subtle, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.sub}</p>}
            </div>
            <span style={{ fontSize: 15, fontWeight: 800, color: C.heading, whiteSpace: "nowrap" }}>{row.value}</span>
          </div>
        ))}
      </div>
    </BentoCard>
  );
}

function RetryList({ problems }) {
  const list = useMemo(() => buildRetryList(problems), [problems]);
  return (
    <BentoCard style={{ padding: 24, height: "100%" }}>
      <CardTitle icon="replay" hint="Problems you attempted but haven't solved yet, most recent first.">Worth a Retry</CardTitle>
      {list.length === 0 ? (
        <EmptyState icon="task_alt" title="Nothing left unsolved">Every problem you've attempted has been solved. 🎉</EmptyState>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {list.map((p) => (
            <a key={p.name} href={p.url} target="_blank" rel="noreferrer"
              style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", background: C.container, borderRadius: 8, border: `1px solid ${C.border}`, textDecoration: "none", transition: "border-color 0.15s" }}
              onMouseEnter={(e) => (e.currentTarget.style.borderColor = "rgba(0,112,255,0.45)")}
              onMouseLeave={(e) => (e.currentTarget.style.borderColor = "var(--border)")}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 13, fontWeight: 600, color: C.heading, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.title}</p>
                <p style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>
                  {p.attempts} submission{p.attempts === 1 ? "" : "s"} · {formatDuration(p.seconds)} spent{p.lastTried ? ` · last tried ${format(parseISO(p.lastTried), "MMM d")}` : ""}
                </p>
              </div>
              <DiffBadge diff={p.difficulty} />
              <span className="material-symbols-outlined" style={{ fontSize: 18, color: C.subtle }}>open_in_new</span>
            </a>
          ))}
        </div>
      )}
    </BentoCard>
  );
}

function SlowestProblems({ problems }) {
  const data = useMemo(() => buildSlowestProblems(problems), [problems]);
  return (
    <BentoCard style={{ padding: 24 }}>
      <CardTitle hint="The accepted solves that took you longest.">Slowest Accepted Solves</CardTitle>
      {data.length === 0 ? (
        <EmptyState icon="hourglass_empty">No accepted solutions yet.</EmptyState>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: 8 }}>
          {data.map((p, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", background: C.container, borderRadius: 8, border: `1px solid ${C.border}` }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: C.subtle, fontFamily: "monospace", width: 18 }}>{i + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 13, fontWeight: 600, color: C.heading, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</p>
                <p style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{p.attempts} attempt{p.attempts > 1 ? "s" : ""}</p>
              </div>
              <DiffBadge diff={p.difficulty} />
              <span style={{ fontFamily: "monospace", fontSize: 13, fontWeight: 700, color: C.medium, minWidth: 60, textAlign: "right" }}>
                {p.mins}m {p.secs}s
              </span>
            </div>
          ))}
        </div>
      )}
    </BentoCard>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function AnalyticsPage() {
  usePageTitle("Analytics");
  const { problems, loading, error, refetch } = useProblems();
  const [rangeDays, setRangeDays] = useState(0); // 0 = all time

  // Everything uses the selected range except Burnout Risk and This Week vs
  // Last Week, which look at fixed windows.
  const inRange = useMemo(() => {
    if (!rangeDays) return problems;
    const since = subDays(new Date(), rangeDays);
    return problems.filter((p) => p.started_at && new Date(p.started_at) >= since);
  }, [problems, rangeDays]);

  if (loading) return <LoadingSpinner />;

  return (
    <div style={{ maxWidth: 1440, margin: "0 auto" }}>
      <PageHeader title="Deep Analytics" subtitle="Patterns in how, when and what you practise.">
        <DateRangeFilter active={rangeDays} onChange={setRangeDays} />
      </PageHeader>

      <ErrorBanner message={error} onRetry={refetch} />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 24 }}>
        <div style={span(12)}><SummaryStrip problems={inRange} /></div>

        <div style={span(8)}><PeakHoursChart problems={inRange} /></div>
        <div style={span(4)}><BurnoutMeter problems={problems} /></div>

        <div style={span(7)}><TopicChart problems={inRange} /></div>
        <div style={span(5)}><EfficiencyChart problems={inRange} /></div>

        <div style={span(6)}><WeekdayChart problems={inRange} /></div>
        <div style={span(6)}><DifficultyTimeCard problems={inRange} /></div>

        <div style={span(6)}><SessionTimeline problems={inRange} /></div>
        <div style={span(6)}><WeeklyComparison problems={problems} /></div>

        <div style={span(6)}><AttemptEfficiencyChart problems={inRange} /></div>
        <div style={span(6)}><DifficultyProgressionChart problems={inRange} /></div>

        <div style={span(5)}><PersonalRecords problems={problems} /></div>
        <div style={span(7)}><RetryList problems={problems} /></div>

        <div style={span(12)}><SlowestProblems problems={inRange} /></div>
      </div>
    </div>
  );
}
