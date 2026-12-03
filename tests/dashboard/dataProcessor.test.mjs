// Tests for dashboard/src/lib/dataProcessor.js.
// Run from the repo root: node --test "tests/**/*.test.mjs"  (Node 22+)
// Uses the viewer's local time zone, like the dashboard; try e.g. TZ=Asia/Kolkata.
import { test } from "node:test";
import assert from "node:assert/strict";

// supabase.js logs a config error when the Vite env vars are absent; silence it.
const originalError = console.error;
console.error = () => {};
const dp = await import("../../dashboard/src/lib/dataProcessor.js");
console.error = originalError;

const {
  localDateKey, calcStreak, buildHeatmapData, groupByDate, effectiveStatus,
  buildAttemptEfficiencyTrend, buildDifficultyProgressionData, buildSessionData, fetchProblems,
  problemTitle, solvedProblems, buildDifficultyData, problemsToCsv, generateInsights,
  buildHeatmapDays, streakFromDays, difficultyBreakdown,
  isAttemptedRow, attemptsToSolve, buildEfficiencyData, buildSlowestProblems,
  buildTopicData, buildPracticeSummary, buildWeekdayData, buildDifficultyTimeStats, longestStreak,
  buildPersonalRecords, buildRetryList, formatDuration,
} = dp;

// Local-time fixture helpers
const at = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const acc = (iso, extra = {}) => ({ status: "accepted", started_at: iso, attempts: 1, difficulty: "easy", problem_name: "two-sum", ...extra });
const today = new Date(2026, 10, 25, 15, 0); // Wed Nov 25 2026, 15:00 local

test("localDateKey uses the local date, not the UTC date", () => {
  assert.equal(localDateKey(at(2026, 11, 25, 0, 30)), "2026-11-25");
  assert.equal(localDateKey(at(2026, 11, 25, 23, 30)), "2026-11-25");
  assert.equal(localDateKey(null), null);
});

test("groupByDate buckets by local date", () => {
  assert.deepEqual(groupByDate([acc(at(2026, 11, 25, 0, 30)), acc(at(2026, 11, 25, 23, 30))]), { "2026-11-25": 2 });
});

test("streak: consecutive days ending today", () => {
  const p = [acc(at(2026, 11, 25)), acc(at(2026, 11, 24)), acc(at(2026, 11, 23))];
  assert.equal(calcStreak(p, today), 3);
});

test("streak: a missed day ends it", () => {
  const p = [acc(at(2026, 11, 25)), acc(at(2026, 11, 23)), acc(at(2026, 11, 22))];
  assert.equal(calcStreak(p, today), 1);
});

test("streak: ending yesterday still counts; two days ago doesn't", () => {
  assert.equal(calcStreak([acc(at(2026, 11, 24)), acc(at(2026, 11, 23))], today), 2);
  assert.equal(calcStreak([acc(at(2026, 11, 23))], today), 0);
});

test("streak: only accepted rows count, by local day", () => {
  assert.equal(calcStreak([{ status: "failed", started_at: at(2026, 11, 25) }], today), 0);
  assert.equal(calcStreak([acc(at(2026, 11, 25, 0, 30)), acc(at(2026, 11, 24, 23, 45))], today), 2);
});

test("heatmap: Sunday-aligned weeks ending today", () => {
  const days = buildHeatmapData([acc(at(2026, 11, 25, 0, 30))], today);
  for (let i = 0; i < days.length; i += 7) {
    assert.equal(new Date(`${days[i].date}T00:00:00`).getDay(), 0, `${days[i].date} is not a Sunday`);
  }
  assert.equal(days.at(-1).date, "2026-11-25");
  assert.equal(days.at(-1).count, 1);
  assert.ok(days.length >= 365 && days.length <= 371);
});

test("heatmap from per-day counts (public profiles) matches the one from rows", () => {
  const fromRows = buildHeatmapData([acc(at(2026, 11, 25)), acc(at(2026, 11, 25, 9)), acc(at(2026, 11, 20))], today);
  const fromCounts = buildHeatmapDays({ "2026-11-25": 2, "2026-11-20": 1 }, today);
  assert.deepEqual(fromCounts, fromRows);
});

test("streakFromDays follows the same rule as calcStreak", () => {
  assert.equal(streakFromDays(["2026-11-25", "2026-11-24", "2026-11-23", "2026-11-20"], today), 3);
  assert.equal(streakFromDays(["2026-11-24"], today), 1);
  assert.equal(streakFromDays(["2026-11-22"], today), 0);
  assert.equal(streakFromDays([], today), 0);
});

test("difficultyBreakdown tolerates missing or string counts", () => {
  assert.deepEqual(difficultyBreakdown({ easy: "4", medium: 2 }).map((d) => d.count), [4, 2, 0]);
  assert.deepEqual(difficultyBreakdown().map((d) => d.name), ["Easy", "Medium", "Hard"]);
});

test("weekly charts: 8 most recent weeks, oldest → newest", () => {
  const p = [];
  for (let w = 0; w < 10; w++) p.push(acc(new Date(2026, 10, 25 - 7 * w, 12).toISOString(), { attempts: w % 2 ? 2 : 1 }));
  const trend = buildAttemptEfficiencyTrend(p);
  assert.equal(trend.length, 8);
  assert.equal(trend[0].week, "Oct 5");
  assert.equal(trend.at(-1).week, "Nov 23");
  assert.deepEqual(buildDifficultyProgressionData(p).map((w) => w.week), trend.map((w) => w.week));
});

test("weekly charts: weeks from different years stay separate and ordered", () => {
  const trend = buildAttemptEfficiencyTrend([acc(new Date(2026, 0, 6, 12).toISOString()), acc(new Date(2025, 0, 7, 12).toISOString())]);
  assert.deepEqual(trend.map((w) => w.week), ["Jan 6", "Jan 5"]);
});

test("session timeline groups by local date", () => {
  const s = buildSessionData([acc(at(2026, 11, 25, 0, 30), { time_taken: 600 }), acc(at(2026, 11, 25, 23, 0), { time_taken: 600 })]);
  assert.deepEqual(s, [{ date: "2026-11-25", duration: 20, problems: 2 }]);
});

test("effectiveStatus treats stale in_progress rows as failed", () => {
  const now = Date.parse("2026-11-25T12:00:00Z");
  assert.equal(effectiveStatus({ status: "accepted" }, now), "accepted");
  assert.equal(effectiveStatus({ status: "failed" }, now), "failed");
  assert.equal(effectiveStatus({ status: "in_progress", updated_at: "2026-11-25T11:50:00Z" }, now), "in_progress");
  assert.equal(effectiveStatus({ status: "in_progress", updated_at: "2026-11-25T10:00:00Z" }, now), "failed");
  assert.equal(effectiveStatus({ status: "in_progress" }, now), "failed");
});

test("problemTitle prefers the stored title, else derives one from the slug", () => {
  assert.equal(problemTitle({ problem_name: "two-sum", problem_title: "1. Two Sum" }), "1. Two Sum");
  assert.equal(problemTitle({ problem_name: "palindrome-number" }), "Palindrome Number");
  assert.equal(problemTitle({ problem_name: "two-sum-ii-input-array-is-sorted" }), "Two Sum II Input Array Is Sorted");
  assert.equal(problemTitle({ problem_name: "Some Old Title" }), "Some Old Title");
});

test("solved counts are per distinct problem, not per day", () => {
  const p = [
    acc(at(2026, 11, 20), { problem_name: "two-sum" }),
    acc(at(2026, 11, 21), { problem_name: "two-sum" }),
    acc(at(2026, 11, 21), { problem_name: "lru-cache", difficulty: "medium" }),
    { status: "failed", problem_name: "n-queens", difficulty: "hard", started_at: at(2026, 11, 22) },
  ];
  assert.equal(solvedProblems(p).length, 2);
  assert.deepEqual(buildDifficultyData(p).map((d) => d.count), [1, 1, 0]);
});

test("insights are structured parts, never HTML", () => {
  const p = [acc(at(2026, 11, 25), { tags: ["<img src=x onerror=alert(1)>"], time_taken: 600 })];
  const insights = generateInsights(p);
  for (const ins of insights) {
    assert.ok(Array.isArray(ins.text));
    for (const part of ins.text) assert.ok(typeof part === "string" || typeof part.strong === "string");
  }
  assert.ok(Array.isArray(generateInsights([])[0].text));
});

test("only attempted problems are kept: accepted, submitted, or code typed", () => {
  assert.equal(isAttemptedRow({ status: "accepted", attempts: 0 }), true);
  assert.equal(isAttemptedRow({ status: "failed", attempts: 2 }), true);
  assert.equal(isAttemptedRow({ status: "in_progress", attempts: 0, code_edited: true }), true);
  // rows older versions stored for problems that were just viewed
  assert.equal(isAttemptedRow({ status: "failed", attempts: 0, code_edited: false }), false);
  assert.equal(isAttemptedRow({ status: "in_progress", attempts: 0 }), false);
});

test("attempts to solve include earlier days' submissions for the same problem", () => {
  const monday = { problem_name: "lru-cache", status: "failed", attempts: 3, started_at: at(2026, 11, 23) };
  const tuesday = { problem_name: "lru-cache", status: "accepted", attempts: 1, started_at: at(2026, 11, 24), time_taken: 600 };
  const resolved = { problem_name: "lru-cache", status: "accepted", attempts: 1, started_at: at(2026, 11, 25), time_taken: 60 };
  const quick = { problem_name: "two-sum", status: "accepted", attempts: 0, started_at: at(2026, 11, 25), time_taken: 30 };
  const rows = [resolved, quick, tuesday, monday]; // any order
  const solve = attemptsToSolve(rows);
  assert.equal(solve.get(tuesday), 4);        // 3 on Monday + 1 on Tuesday
  assert.equal(solve.get(resolved), 1);       // solved again later: counts from the previous solve
  assert.equal(solve.get(quick), 1);          // accepted always took at least one submission
  assert.equal(solve.has(monday), false);
  assert.deepEqual(buildEfficiencyData(rows).map((b) => b.value), [2, 0, 1, 0]);
  assert.equal(buildSlowestProblems(rows)[0].attempts, 4);
  // Each problem appears once, at its slowest solve.
  assert.deepEqual(buildSlowestProblems(rows).map((p) => [p.mins, p.attempts]), [[10, 4], [0, 1]]);
});

// ─── Analytics additions ──────────────────────────────────────────────────────
const sample = [
  acc(at(2026, 11, 25, 10), { problem_name: "two-sum", difficulty: "easy", time_taken: 600, attempts: 1, tags: ["array", "hash table"] }),
  acc(at(2026, 11, 24, 21), { problem_name: "lru-cache", difficulty: "medium", time_taken: 2400, attempts: 3, tags: ["hash table", "design"] }),
  { problem_name: "n-queens", status: "failed", difficulty: "hard", time_taken: 1800, attempts: 2, started_at: at(2026, 11, 23, 9), tags: ["backtracking"] },
  acc(at(2026, 11, 23, 10), { problem_name: "valid-parentheses", difficulty: "easy", time_taken: 300, attempts: 1, tags: ["stack"] }),
  acc(at(2026, 11, 20, 10), { problem_name: "word-ladder", difficulty: "hard", time_taken: 3600, attempts: 1, tags: ["bfs"] }),
];

test("topic average time counts accepted solves only", () => {
  const rows = [
    acc(at(2026, 11, 25), { tags: ["dp"], time_taken: 600 }),
    { status: "failed", problem_name: "x", tags: ["dp"], time_taken: 6000, started_at: at(2026, 11, 25) },
  ];
  const [dp_] = buildTopicData(rows);
  assert.deepEqual([dp_.total, dp_.accepted, dp_.successRate, dp_.avgTime], [2, 1, 50, 10]); // not (600+6000)/1
  assert.equal(buildTopicData(sample).length, 6, "every topic is returned, not just the top 12");
});

test("practice summary", () => {
  const s = buildPracticeSummary(sample);
  assert.equal(s.timeSeconds, 8700);
  assert.equal(s.attempted, 5);
  assert.equal(s.solved, 4);
  assert.equal(s.submissions, 8);
  assert.equal(s.acceptance, 50);           // 4 accepted submissions / 8 submissions
  assert.equal(s.avgAttemptsToSolve, 1.5);  // (1 + 3 + 1 + 1) / 4
  assert.equal(s.activeDays, 4);
  assert.equal(formatDuration(8700), "2h 25m");
  assert.equal(formatDuration(59), "1m");
});

test("weekday breakdown is Monday-first and local", () => {
  const days = buildWeekdayData(sample);
  assert.deepEqual(days.map((d) => d.day), ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  // Nov 23 2026 is a Monday, Nov 24 Tuesday, Nov 25 Wednesday, Nov 20 Friday
  assert.deepEqual(days.map((d) => [d.attempted, d.solved]), [[2, 1], [1, 1], [1, 1], [0, 0], [1, 1], [0, 0], [0, 0]]);
});

test("solve time by difficulty: median, average, fastest and target", () => {
  const [easy, medium, hard] = buildDifficultyTimeStats(sample);
  assert.deepEqual([easy.count, easy.median, easy.average, easy.fastest, easy.target], [2, 8, 8, 5, 15]);
  assert.deepEqual([medium.count, medium.median, medium.target], [1, 40, 30]);
  assert.deepEqual([hard.count, hard.median], [1, 60]); // the failed hard attempt doesn't count
});

test("longest streak over any period", () => {
  assert.equal(longestStreak(["2026-11-20", "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-25"]), 3);
  assert.equal(longestStreak(["2026-02-28", "2026-03-01"]), 2);   // across a month boundary
  assert.equal(longestStreak([]), 0);
});

test("personal records", () => {
  const r = buildPersonalRecords(sample);
  assert.equal(r.longestStreak, 3);
  assert.deepEqual(r.bestDay, { date: "2026-11-25", solved: 1 }); // ties: most recent day
  assert.deepEqual(r.fastest.easy, { name: "Valid Parentheses", seconds: 300 });
  assert.equal(r.fastest.hard.name, "Word Ladder");
  assert.equal(r.totalSolved, 4);
});

test("retry list: attempted but never solved, most recent first", () => {
  const rows = [
    ...sample,
    { problem_name: "n-queens", status: "failed", difficulty: "hard", time_taken: 600, attempts: 1, started_at: at(2026, 11, 25, 8) },
    { problem_name: "trapping-rain-water", status: "in_progress", difficulty: "hard", time_taken: 900, attempts: 0, code_edited: true, started_at: at(2026, 11, 24, 8) },
    // solved later: not a retry candidate
    { problem_name: "two-sum", status: "failed", attempts: 2, started_at: at(2026, 11, 19) },
  ];
  const list = buildRetryList(rows);
  assert.deepEqual(list.map((p) => p.name), ["n-queens", "trapping-rain-water"]);
  assert.deepEqual([list[0].attempts, list[0].seconds, list[0].lastTried], [3, 2400, "2026-11-25"]);
  assert.equal(list[0].url, "https://leetcode.com/problems/n-queens/");
});

test("CSV export escapes quotes, commas and spreadsheet formulas", () => {
  const csv = problemsToCsv([
    { problem_name: "two-sum", problem_title: '1. Two "Sum", again', difficulty: "easy", tags: ["array", "hash table"], time_taken: 90, attempts: 2, status: "accepted", started_at: at(2026, 11, 25), completed_at: null },
    { problem_name: "x", problem_title: "=HYPERLINK(1)", status: "failed", tags: [] },
  ], Date.parse("2026-11-25T12:00:00Z"));
  const lines = csv.split("\r\n");
  assert.equal(lines.length, 3);
  assert.ok(lines[0].startsWith("Problem,Slug,Difficulty"));
  assert.ok(lines[1].startsWith('"1. Two ""Sum"", again",two-sum,easy,array; hash table,90,2,accepted,2026-11-25'));
  assert.ok(lines[2].startsWith("'=HYPERLINK(1),x"));
});

// ─── fetchProblems pagination (with a fake supabase client) ───────────────────
function fakeClient(rows, maxRows) {
  const calls = { count: 0 };
  class Query {
    constructor() { this.filters = []; this.from = 0; this.to = Infinity; this.wantCount = false; }
    select(_c, opts = {}) { this.wantCount = opts.count === "exact"; return this; }
    order() { return this; }
    eq(col, v) { this.filters.push((r) => r[col] === v); return this; }
    gte(col, v) { this.filters.push((r) => r[col] >= v); return this; }
    lte(col, v) { this.filters.push((r) => r[col] <= v); return this; }
    range(from, to) { this.from = from; this.to = to; return this; }
    then(resolve, reject) {
      calls.count++;
      const matching = rows.filter((r) => this.filters.every((f) => f(r)));
      const data = matching.slice(this.from, Math.min(this.to + 1, this.from + maxRows));
      return Promise.resolve({ data, error: null, count: this.wantCount ? matching.length : null }).then(resolve, reject);
    }
  }
  return { client: { from: () => new Query() }, calls };
}

const manyRows = [
  ...Array.from({ length: 2500 }, (_, i) => ({ id: i, user_id: "u1" })),
  { id: 9999, user_id: "u2" },
];

test("fetchProblems pages past the 1000-row cap", async () => {
  const { client, calls } = fakeClient(manyRows, 1000);
  const rows = await fetchProblems({ userId: "u1", client });
  assert.equal(rows.length, 2500);
  assert.equal(new Set(rows.map((r) => r.id)).size, 2500);
  assert.equal(calls.count, 3);
});

test("fetchProblems gets everything even if the server caps lower", async () => {
  const { client } = fakeClient(manyRows, 300);
  assert.equal((await fetchProblems({ userId: "u1", client })).length, 2500);
});

test("fetchProblems with no rows makes one request", async () => {
  const { client, calls } = fakeClient([], 1000);
  assert.deepEqual(await fetchProblems({ userId: "u1", client }), []);
  assert.equal(calls.count, 1);
});
