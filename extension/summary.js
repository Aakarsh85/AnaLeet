/**
 * LeetFlow popup numbers — pure functions shared by background.js and
 * popup.js (no chrome APIs, so they can be tested directly).
 *
 * Same rules as the dashboard: a problem counts as solved on the local day its
 * accepted record started (one record per problem per day), and the streak is
 * the run of consecutive days with a solve ending today — or yesterday, while
 * nothing has been solved yet today.
 */

export const DEFAULT_DAILY_GOAL = 3;
export const MIN_DAILY_GOAL = 1;
export const MAX_DAILY_GOAL = 50;
export const THEMES = ["dark", "light", "system"];

export function isValidGoal(goal) {
  return Number.isInteger(goal) && goal >= MIN_DAILY_GOAL && goal <= MAX_DAILY_GOAL;
}

// YYYY-MM-DD in the user's local time zone
export function localDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** Consecutive days with a solve, ending today (or yesterday). */
export function streakFromDays(days, today = new Date()) {
  const solved = new Set(days);
  let cursor = today;
  if (!solved.has(localDateKey(cursor))) cursor = addDays(cursor, -1);
  let streak = 0;
  while (solved.has(localDateKey(cursor))) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/**
 * Popup stats from the user's accepted problem rows
 * ([{ problem_name, started_at }], any order).
 */
export function buildSummary(rows, today = new Date()) {
  const perDay = new Map();
  const solved = new Set();
  for (const row of rows ?? []) {
    if (!row?.started_at) continue;
    const started = new Date(row.started_at);
    if (Number.isNaN(started.getTime())) continue;
    const key = localDateKey(started);
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
    if (row.problem_name) solved.add(row.problem_name);
  }

  const week = [];
  for (let offset = 6; offset >= 0; offset--) {
    const date = addDays(today, -offset);
    const key = localDateKey(date);
    week.push({ day: key, label: "SMTWTFS"[date.getDay()], solved: perDay.get(key) ?? 0 });
  }

  return {
    todaySolved: perDay.get(localDateKey(today)) ?? 0,
    streak: streakFromDays([...perDay.keys()], today),
    totalSolved: solved.size,
    week,
  };
}

/** "just now", "5 min ago", "3 h ago", "2 days ago" */
export function formatAgo(timestamp, now = Date.now()) {
  if (!timestamp) return "";
  const minutes = Math.floor((now - timestamp) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

const GENERAL_TIPS = [
  "Stuck for 20 minutes? Read one hint, then try again before checking the solution.",
  "Re-solving a problem from last week is one of the best ways to make it stick.",
  "Say your approach out loud before coding — it's what interviews will ask for.",
  "Mix in one problem from a topic you usually avoid.",
  "After an Accepted, look at the fastest solutions and note one new idea.",
];

/**
 * One short line under the stats. The goal and streak cards already show the
 * numbers, so this celebrates a solve or a finished goal and otherwise gives a
 * practice tip.
 */
export function pickInsight({ todaySolved = 0, dailyGoal = DEFAULT_DAILY_GOAL } = {}, session = null, random = Math.random) {
  if (session?.status === "accepted") return "Accepted and saved. On to the next one!";
  if (todaySolved >= dailyGoal) return "Goal done for today. A quick review of an older problem is a great bonus.";
  return GENERAL_TIPS[Math.floor(random() * GENERAL_TIPS.length) % GENERAL_TIPS.length];
}
