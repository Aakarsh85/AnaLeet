import { supabase } from "./supabase.js";
import {
  subDays, addDays, format, parseISO, isWithinInterval, startOfDay, endOfDay,
  startOfWeek, differenceInCalendarDays,
} from "date-fns";

// ─── Fetch raw problems from Supabase ─────────────────────────────────────────
// PostgREST caps the rows returned per request (1000 by default on Supabase),
// so fetch page by page until every matching row has been read.
const FETCH_PAGE_SIZE = 1000;

export async function fetchProblems({ userId, from, to, client = supabase } = {}) {
  const pageQuery = (offset, withCount) => {
    let query = client
      .from("problems")
      .select("*", withCount ? { count: "exact" } : {})
      .order("started_at", { ascending: false })
      .order("id", { ascending: true }) // stable order across pages
      .range(offset, offset + FETCH_PAGE_SIZE - 1);

    if (userId) query = query.eq("user_id", userId);
    if (from) query = query.gte("started_at", from);
    if (to) query = query.lte("started_at", to);
    return query;
  };

  const rows = [];
  let total = Infinity;
  while (rows.length < total) {
    const isFirstPage = rows.length === 0;
    const { data, error, count } = await pageQuery(rows.length, isFirstPage);
    if (error) throw error;
    if (isFirstPage && typeof count === "number") total = count;
    if (!data?.length) break;
    rows.push(...data);
  }
  return rows;
}

// ─── Problem identity and display ─────────────────────────────────────────────

/**
 * Display title for a problem row. problem_name is the problem's URL slug
 * ("two-sum"); problem_title ("1. Two Sum") is only present on rows recorded
 * since titles were captured, so older rows get a title derived from the slug.
 */
export function problemTitle(problem) {
  if (problem.problem_title) return problem.problem_title;
  const name = problem.problem_name || "";
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) return name;
  return name
    .split("-")
    .map((word) => (/^(i|ii|iii|iv|v|vi)$/.test(word) ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)))
    .join(" ");
}

/** LeetCode URL of a problem row. */
export function problemUrl(problem) {
  return `https://leetcode.com/problems/${encodeURIComponent(problem.problem_name)}/`;
}

// ─── Dates and status ─────────────────────────────────────────────────────────

/**
 * Calendar date (YYYY-MM-DD) of a timestamp in the viewer's local time zone.
 * Timestamps are stored in UTC, so slicing the ISO string would put late-night
 * or early-morning solves on the wrong day.
 */
export function localDateKey(value) {
  if (!value) return null;
  const date = typeof value === "string" ? parseISO(value) : value;
  return Number.isNaN(date.getTime()) ? null : format(date, "yyyy-MM-dd");
}

// An in_progress row that hasn't been updated for this long was left without
// a final update (tab closed before it could report, or a record from an
// extension version that never recorded failures). While a problem is open the
// extension updates its row every few minutes.
const STALE_IN_PROGRESS_MS = 60 * 60_000;

/** "accepted", "failed", or "in_progress" (still being worked on). */
export function effectiveStatus(problem, now = Date.now()) {
  if (problem.status === "accepted" || problem.status === "failed") return problem.status;
  const lastUpdate = Date.parse(problem.updated_at || problem.started_at || "");
  if (Number.isNaN(lastUpdate) || now - lastUpdate > STALE_IN_PROGRESS_MS) return "failed";
  return "in_progress";
}

// ─── Data processing helpers (all client-side) ────────────────────────────────

/**
 * True for an attempted problem: accepted, submitted at least once, or with
 * code typed in the editor. Older extension versions also stored problems that
 * were only viewed; those rows are left out everywhere.
 */
export function isAttemptedRow(problem) {
  return problem.status === "accepted" || (problem.attempts ?? 0) > 0 || problem.code_edited === true;
}

/**
 * Submissions it took to solve each accepted row: its own attempts plus those
 * on earlier days for the same problem since it was last solved (e.g. 3 wrong
 * submissions on Monday + accepted first try on Tuesday = 4). Returns a Map
 * from accepted row to count (at least 1).
 */
export function attemptsToSolve(problems) {
  const byProblem = new Map();
  for (const p of problems) {
    if (!byProblem.has(p.problem_name)) byProblem.set(p.problem_name, []);
    byProblem.get(p.problem_name).push(p);
  }
  const result = new Map();
  for (const rows of byProblem.values()) {
    rows.sort((a, b) => (Date.parse(a.started_at) || 0) - (Date.parse(b.started_at) || 0));
    let carried = 0;
    for (const row of rows) {
      if (row.status === "accepted") {
        result.set(row, Math.max(1, carried + (row.attempts ?? 0)));
        carried = 0;
      } else {
        carried += row.attempts ?? 0;
      }
    }
  }
  return result;
}

/**
 * Distinct problems with at least one accepted solve, as
 * [{ name, difficulty }]. Rows are per problem per day, so the same problem
 * solved on several days appears once.
 */
export function solvedProblems(problems) {
  const solved = new Map();
  for (const p of problems) {
    if (p.status !== "accepted") continue;
    const difficulty = (p.difficulty || "").toLowerCase();
    const known = solved.get(p.problem_name);
    if (!known || (known.difficulty === "unknown" && difficulty !== "unknown")) {
      solved.set(p.problem_name, { name: p.problem_name, difficulty: difficulty || "unknown" });
    }
  }
  return [...solved.values()];
}

/** Accepted problems per local date (YYYY-MM-DD) */
export function groupByDate(problems) {
  return problems.reduce((acc, p) => {
    const date = localDateKey(p.started_at) ?? "unknown";
    acc[date] = (acc[date] || 0) + (p.status === "accepted" ? 1 : 0);
    return acc;
  }, {});
}

/**
 * Heatmap days covering the last year, starting on a Sunday so that each run
 * of 7 days is one Sunday–Saturday column. `countsByDate` maps YYYY-MM-DD to
 * the number of accepted solves that day.
 */
export function buildHeatmapDays(countsByDate, today = new Date()) {
  const start = startOfWeek(subDays(today, 364)); // weeks start on Sunday
  const days = [];
  const span = differenceInCalendarDays(today, start);
  for (let i = 0; i <= span; i++) {
    const key = format(addDays(start, i), "yyyy-MM-dd");
    days.push({ date: key, count: countsByDate[key] ?? 0 });
  }
  return days;
}

/** Heatmap days from the signed-in user's own problem rows */
export function buildHeatmapData(problems, today = new Date()) {
  return buildHeatmapDays(groupByDate(problems), today);
}

/** Easy / Medium / Hard rows for the difficulty bars */
export function difficultyBreakdown({ easy = 0, medium = 0, hard = 0 } = {}) {
  return [
    { name: "Easy", count: Number(easy) || 0, color: "#22c55e" },
    { name: "Medium", count: Number(medium) || 0, color: "#f59e0b" },
    { name: "Hard", count: Number(hard) || 0, color: "#f43f5e" },
  ];
}

/** Distinct solved problems per difficulty */
export function buildDifficultyData(problems) {
  const counts = { easy: 0, medium: 0, hard: 0 };
  for (const { difficulty } of solvedProblems(problems)) {
    if (difficulty in counts) counts[difficulty]++;
  }
  return difficultyBreakdown(counts);
}

/** Time trend — weekly average solve time */
export function buildTimeTrendData(problems, windowSize = 7) {
  const accepted = problems
    .filter((p) => p.status === "accepted" && p.time_taken > 0)
    .sort((a, b) => new Date(a.started_at) - new Date(b.started_at));

  const points = accepted.map((p, i) => {
    const slice = accepted.slice(Math.max(0, i - windowSize + 1), i + 1);
    const avg = slice.reduce((s, x) => s + x.time_taken, 0) / slice.length;
    return {
      label: `#${i + 1}`,
      time: Math.round(p.time_taken / 60),
      avg: Math.round(avg / 60),
      name: problemTitle(p),
      difficulty: p.difficulty,
    };
  });
  return points;
}

/** Topic-wise analysis */
/**
 * Every topic with: total rows, accepted rows, success rate (%), and average
 * minutes per accepted solve. Most practiced first.
 */
export function buildTopicData(problems) {
  const topicMap = {};
  for (const p of problems) {
    const tags = Array.isArray(p.tags) ? p.tags : [];
    for (const tag of tags) {
      if (!topicMap[tag]) topicMap[tag] = { tag, total: 0, accepted: 0, acceptedTime: 0 };
      topicMap[tag].total++;
      if (p.status === "accepted") {
        topicMap[tag].accepted++;
        topicMap[tag].acceptedTime += p.time_taken ?? 0;
      }
    }
  }
  return Object.values(topicMap)
    .map((t) => ({
      ...t,
      successRate: t.total > 0 ? Math.round((t.accepted / t.total) * 100) : 0,
      // time of accepted solves only, so failed attempts don't inflate it
      avgTime: t.accepted > 0 ? Math.round(t.acceptedTime / t.accepted / 60) : 0,
    }))
    .sort((a, b) => b.total - a.total || a.tag.localeCompare(b.tag));
}

/** Attempts efficiency: submissions it took to solve each accepted problem */
export function buildEfficiencyData(problems) {
  const buckets = { "1 try": 0, "2 tries": 0, "3-5 tries": 0, "6+": 0 };
  for (const a of attemptsToSolve(problems).values()) {
    if (a === 1) buckets["1 try"]++;
    else if (a === 2) buckets["2 tries"]++;
    else if (a <= 5) buckets["3-5 tries"]++;
    else buckets["6+"]++;
  }
  return Object.entries(buckets).map(([name, value]) => ({ name, value }));
}

/**
 * Session timeline data — groups problems by local calendar date.
 * Each unique date = one "session" entry.
 */
export function buildSessionData(problems) {
  const dateMap = {};

  for (const p of problems) {
    const date = localDateKey(p.started_at);
    if (!date) continue;
    if (!dateMap[date]) dateMap[date] = { date, totalTime: 0, count: 0 };
    dateMap[date].totalTime += p.time_taken ?? 0;
    dateMap[date].count++;
  }

  return Object.values(dateMap)
    .sort((a, b) => (a.date < b.date ? 1 : -1))   // newest first
    .slice(0, 10)
    .map(({ date, totalTime, count }) => ({
      date,
      duration: Math.round(totalTime / 60),
      problems: count,
    }));
}

/** Peak performance hours */
export function buildHourlyData(problems) {
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0, accepted: 0 }));
  for (const p of problems) {
    if (!p.started_at) continue;
    const h = new Date(p.started_at).getHours();
    hours[h].count++;
    if (p.status === "accepted") hours[h].accepted++;
  }
  return hours;
}

// ─── Smart insights engine ────────────────────────────────────────────────────
// Insight text is a list of parts — plain strings and { strong } — rendered by
// InsightCard as React elements (never as HTML, since tags come from scraped
// page content).
export function generateInsights(problems) {
  const insights = [];
  if (!problems.length) return [{ type: "info", title: "Getting Started", text: ["Solve your first problem to unlock insights!"] }];

  const topicData = buildTopicData(problems);

  // Slowest topic
  const slowest = [...topicData].sort((a, b) => b.avgTime - a.avgTime)[0];
  if (slowest && slowest.avgTime > 0) {
    insights.push({
      type: "warning",
      title: "Optimization Alert",
      label: `Topic: ${slowest.tag}`,
      text: ["You average ", { strong: `${slowest.avgTime}m` }, ` on ${slowest.tag} problems — try timed drills to speed up.`],
    });
  }

  // Fatigue (after 1hr)
  const longSessions = problems.filter((p) => (p.time_taken ?? 0) > 3600);
  if (longSessions.length > 2) {
    const accepted = longSessions.filter((p) => p.status === "accepted").length;
    const rate = Math.round((accepted / longSessions.length) * 100);
    insights.push({
      type: "alert",
      title: "Fatigue Detection",
      label: "Pattern",
      text: ["After 60 min your success rate is ", { strong: `${rate}%` }, " — take short breaks to maintain accuracy."],
    });
  }

  // Best time of day
  const hourly = buildHourlyData(problems);
  const peakHour = hourly.reduce((best, h) => (h.accepted > best.accepted ? h : best), hourly[0]);
  if (peakHour.accepted > 0) {
    insights.push({
      type: "success",
      title: "Peak Performance",
      label: "Time of Day",
      text: ["You solve problems best around ", { strong: `${peakHour.hour}:00–${peakHour.hour + 1}:00` }, ". Schedule hard problems then."],
    });
  }

  // Improvement vs last week
  const now = new Date();
  const thisWeek = problems.filter((p) =>
    isWithinInterval(parseISO(p.started_at || new Date().toISOString()), {
      start: startOfDay(subDays(now, 7)),
      end: endOfDay(now),
    })
  );
  const lastWeek = problems.filter((p) =>
    isWithinInterval(parseISO(p.started_at || new Date().toISOString()), {
      start: startOfDay(subDays(now, 14)),
      end: endOfDay(subDays(now, 7)),
    })
  );
  if (thisWeek.length > 0 && lastWeek.length > 0) {
    const diff = thisWeek.length - lastWeek.length;
    const pct = Math.round((diff / lastWeek.length) * 100);
    insights.push({
      type: pct >= 0 ? "success" : "info",
      title: "Weekly Comparison",
      label: "Progress",
      text: [
        "This week: ", { strong: String(thisWeek.length) },
        " problems vs last week: ", { strong: String(lastWeek.length) },
        ` (${pct > 0 ? "+" : ""}${pct}%).`,
      ],
    });
  }

  return insights.slice(0, 3);
}

// ─── Streak calculation ───────────────────────────────────────────────────────
/**
 * Number of consecutive local days, counting back from today, with at least
 * one accepted solve. A streak that ended yesterday still counts, since today
 * isn't over yet. Any missed day ends the streak.
 */
export function calcStreak(problems, today = new Date()) {
  return streakFromDays(
    problems
      .filter((p) => p.status === "accepted")
      .map((p) => localDateKey(p.started_at))
      .filter(Boolean),
    today
  );
}

/** Same rule as calcStreak, from a list of YYYY-MM-DD days with a solve. */
export function streakFromDays(days, today = new Date()) {
  const solvedDays = new Set(days);

  let cursor = today;
  if (!solvedDays.has(format(cursor, "yyyy-MM-dd"))) cursor = subDays(cursor, 1);

  let streak = 0;
  while (solvedDays.has(format(cursor, "yyyy-MM-dd"))) {
    streak++;
    cursor = subDays(cursor, 1);
  }
  return streak;
}

// ─── Weekly grouping helpers (internal) ───────────────────────────────────────
// Monday of the timestamp's (local) week as a sortable YYYY-MM-DD key
function weekStartKey(timestamp) {
  return format(startOfWeek(parseISO(timestamp), { weekStartsOn: 1 }), "yyyy-MM-dd");
}

// The most recent `limit` weeks that have data, ordered oldest → newest
function recentWeeks(weekMap, limit = 8) {
  return Object.keys(weekMap)
    .sort()
    .slice(-limit)
    .map((key) => ({ week: format(parseISO(key), "MMM d"), ...weekMap[key] }));
}

/** Weekly first-try rate over time */
export function buildAttemptEfficiencyTrend(problems) {
  const weekMap = {};
  for (const [p, attempts] of attemptsToSolve(problems)) {
    if (!p.started_at) continue;
    const key = weekStartKey(p.started_at);
    if (!weekMap[key]) weekMap[key] = { total: 0, firstTry: 0 };
    weekMap[key].total++;
    if (attempts === 1) weekMap[key].firstTry++;
  }
  return recentWeeks(weekMap).map((w) => ({ ...w, rate: Math.round((w.firstTry / w.total) * 100) }));
}

/** Weekly difficulty breakdown */
export function buildDifficultyProgressionData(problems) {
  const weekMap = {};
  for (const p of problems.filter(p => p.status === "accepted" && p.started_at)) {
    const key = weekStartKey(p.started_at);
    if (!weekMap[key]) weekMap[key] = { easy: 0, medium: 0, hard: 0 };
    const d = (p.difficulty || "").toLowerCase();
    if (d in weekMap[key]) weekMap[key][d]++;
  }
  return recentWeeks(weekMap);
}

/** Top N slowest accepted problems, each problem once (at its slowest solve) */
export function buildSlowestProblems(problems, limit = 8) {
  const solveAttempts = attemptsToSolve(problems);
  const slowest = new Map();
  for (const p of problems) {
    if (p.status !== "accepted" || !((p.time_taken || 0) > 0)) continue;
    const best = slowest.get(p.problem_name);
    if (!best || p.time_taken > best.time_taken) slowest.set(p.problem_name, p);
  }
  return [...slowest.values()]
    .sort((a, b) => b.time_taken - a.time_taken)
    .slice(0, limit)
    .map(p => ({
      name:       problemTitle(p),
      difficulty: p.difficulty,
      mins:       Math.floor(p.time_taken / 60),
      secs:       (p.time_taken % 60).toString().padStart(2, "0"),
      attempts:   solveAttempts.get(p) ?? 1,
    }));
}

// ─── Practice summary and records ─────────────────────────────────────────────

/** Headline numbers for a set of problem rows. */
export function buildPracticeSummary(problems) {
  const solveAttempts = [...attemptsToSolve(problems).values()];
  const acceptedRows = problems.filter((p) => p.status === "accepted").length;
  const submissions = problems.reduce(
    (sum, p) => sum + (p.status === "accepted" ? Math.max(1, p.attempts ?? 0) : p.attempts ?? 0), 0
  );
  return {
    timeSeconds: problems.reduce((sum, p) => sum + (p.time_taken ?? 0), 0),
    attempted: new Set(problems.map((p) => p.problem_name)).size,
    solved: solvedProblems(problems).length,
    submissions,
    acceptance: submissions ? Math.round((acceptedRows / submissions) * 100) : 0,
    avgAttemptsToSolve: solveAttempts.length
      ? Math.round((solveAttempts.reduce((a, b) => a + b, 0) / solveAttempts.length) * 10) / 10
      : 0,
    activeDays: new Set(problems.map((p) => localDateKey(p.started_at)).filter(Boolean)).size,
  };
}

/** "2h 15m", "45m", "0m" */
export function formatDuration(seconds) {
  const minutes = Math.round((seconds ?? 0) / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Problems attempted and solved per weekday (local time), Monday first. */
export function buildWeekdayData(problems) {
  const days = WEEKDAYS.map((day) => ({ day, attempted: 0, solved: 0 }));
  for (const p of problems) {
    if (!p.started_at) continue;
    const index = (new Date(p.started_at).getDay() + 6) % 7; // Monday = 0
    days[index].attempted++;
    if (p.status === "accepted") days[index].solved++;
  }
  return days;
}

// Common interview pacing targets, in minutes
export const DIFFICULTY_TARGETS = { easy: 15, medium: 30, hard: 45 };

function median(sorted) {
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Median / average / fastest minutes per accepted solve, by difficulty, with a target. */
export function buildDifficultyTimeStats(problems) {
  return ["easy", "medium", "hard"].map((difficulty) => {
    const minutes = problems
      .filter((p) => p.status === "accepted" && (p.difficulty || "").toLowerCase() === difficulty && (p.time_taken ?? 0) > 0)
      .map((p) => p.time_taken / 60)
      .sort((a, b) => a - b);
    return {
      difficulty,
      name: difficulty[0].toUpperCase() + difficulty.slice(1),
      count: minutes.length,
      median: Math.round(median(minutes)),
      average: minutes.length ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : 0,
      fastest: minutes.length ? Math.max(1, Math.round(minutes[0])) : 0,
      target: DIFFICULTY_TARGETS[difficulty],
    };
  });
}

/** Longest run of consecutive days in a list of YYYY-MM-DD dates. */
export function longestStreak(days) {
  const sorted = [...new Set(days)].sort();
  let best = 0;
  let run = 0;
  let previous = null;
  for (const day of sorted) {
    run = previous && differenceInCalendarDays(parseISO(day), parseISO(previous)) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return best;
}

/** Personal bests: longest streak, best day, fastest solve per difficulty. */
export function buildPersonalRecords(problems) {
  const accepted = problems.filter((p) => p.status === "accepted");
  const days = accepted.map((p) => localDateKey(p.started_at)).filter(Boolean);

  const perDay = {};
  for (const day of days) perDay[day] = (perDay[day] || 0) + 1;
  const bestDay = Object.entries(perDay).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0];

  const fastest = {};
  for (const difficulty of ["easy", "medium", "hard"]) {
    const best = accepted
      .filter((p) => (p.difficulty || "").toLowerCase() === difficulty && (p.time_taken ?? 0) > 0)
      .sort((a, b) => a.time_taken - b.time_taken)[0];
    fastest[difficulty] = best ? { name: problemTitle(best), seconds: best.time_taken } : null;
  }

  return {
    longestStreak: longestStreak(days),
    bestDay: bestDay ? { date: bestDay[0], solved: bestDay[1] } : null,
    fastest,
    totalSolved: solvedProblems(problems).length,
  };
}

/**
 * Problems attempted but never accepted, most recently tried first — a list
 * worth retrying.
 */
export function buildRetryList(problems, limit = 8) {
  const byProblem = new Map();
  for (const p of problems) {
    const entry = byProblem.get(p.problem_name) ?? { row: p, solved: false, attempts: 0, seconds: 0, lastTried: null };
    entry.solved ||= p.status === "accepted";
    entry.attempts += p.attempts ?? 0;
    entry.seconds += p.time_taken ?? 0;
    const day = localDateKey(p.started_at);
    if (day && (!entry.lastTried || day > entry.lastTried)) { entry.lastTried = day; entry.row = p; }
    byProblem.set(p.problem_name, entry);
  }
  return [...byProblem.values()]
    .filter((e) => !e.solved)
    .sort((a, b) => (b.lastTried ?? "").localeCompare(a.lastTried ?? ""))
    .slice(0, limit)
    .map((e) => ({
      name: e.row.problem_name,
      title: problemTitle(e.row),
      url: problemUrl(e.row),
      difficulty: e.row.difficulty,
      attempts: e.attempts,
      seconds: e.seconds,
      lastTried: e.lastTried,
    }));
}

// ─── CSV export ───────────────────────────────────────────────────────────────
function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  // Neutralise spreadsheet formulas (CSV injection)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV of problem rows, one line per row. */
export function problemsToCsv(problems, now = Date.now()) {
  const header = ["Problem", "Slug", "Difficulty", "Tags", "Time (s)", "Attempts", "Status", "Date", "Started at", "Completed at"];
  const lines = problems.map((p) => [
    problemTitle(p),
    p.problem_name,
    p.difficulty,
    (p.tags || []).join("; "),
    p.time_taken ?? 0,
    p.attempts ?? 0,
    effectiveStatus(p, now),
    localDateKey(p.started_at) ?? "",
    p.started_at ?? "",
    p.completed_at ?? "",
  ].map(csvCell).join(","));
  return [header.join(","), ...lines].join("\r\n");
}
