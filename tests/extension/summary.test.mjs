// Tests for extension/summary.js (popup numbers, shared by background.js and popup.js).
// Run from the repo root: node --test "tests/**/*.test.mjs"  (Node 22+)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildSummary, streakFromDays, formatAgo, pickInsight, isValidGoal, localDateKey,
} from "../../extension/summary.js";

const today = new Date(2026, 11, 3, 15, 0); // Thu 3 Dec 2026, local
const at = (daysAgo, hour = 10) => new Date(2026, 11, 3 - daysAgo, hour).toISOString();

test("today, streak, total and the last 7 days come from accepted rows in local days", () => {
  const rows = [
    { problem_name: "two-sum", started_at: at(0) },
    { problem_name: "lru-cache", started_at: at(0, 9) },
    { problem_name: "two-sum", started_at: at(1) },        // solved again: total counts it once
    { problem_name: "n-queens", started_at: at(2) },
    { problem_name: "old", started_at: at(10) },
  ];
  const s = buildSummary(rows, today);
  assert.equal(s.todaySolved, 2);
  assert.equal(s.streak, 3);
  assert.equal(s.totalSolved, 4);
  assert.deepEqual(s.week.map((d) => d.solved), [0, 0, 0, 0, 1, 1, 2]);
  assert.deepEqual(s.week.map((d) => d.label).join(""), "FSSMTWT");
  assert.equal(s.week.at(-1).day, localDateKey(today));
});

test("the streak survives until today ends, then breaks", () => {
  assert.equal(streakFromDays(["2026-12-02", "2026-12-01"], today), 2, "nothing yet today");
  assert.equal(streakFromDays(["2026-12-01"], today), 0, "missed yesterday");
  assert.equal(streakFromDays([], today), 0);
});

test("bad rows are skipped", () => {
  const s = buildSummary([null, {}, { started_at: "not a date" }, { problem_name: "x", started_at: at(0) }], today);
  assert.deepEqual([s.todaySolved, s.totalSolved], [1, 1]);
  assert.equal(buildSummary(undefined, today).todaySolved, 0);
});

test("daily goals are whole numbers from 1 to 50", () => {
  for (const ok of [1, 3, 50]) assert.equal(isValidGoal(ok), true, String(ok));
  for (const bad of [0, 51, 2.5, "3", null, undefined]) assert.equal(isValidGoal(bad), false, String(bad));
});

test("relative times read naturally", () => {
  const now = Date.now();
  assert.equal(formatAgo(now - 20_000, now), "just now");
  assert.equal(formatAgo(now - 5 * 60_000, now), "5 min ago");
  assert.equal(formatAgo(now - 3 * 3600_000, now), "3 h ago");
  assert.equal(formatAgo(now - 26 * 3600_000, now), "1 day ago");
  assert.equal(formatAgo(null, now), "");
});

test("the tip celebrates a solve or a finished goal, otherwise gives advice", () => {
  assert.match(pickInsight({ todaySolved: 0, dailyGoal: 3 }, { status: "accepted" }), /Accepted/);
  assert.match(pickInsight({ todaySolved: 3, dailyGoal: 3 }), /goal done/i);
  const first = pickInsight({ todaySolved: 1, dailyGoal: 3 }, null, () => 0);
  const last = pickInsight({ todaySolved: 1, dailyGoal: 3 }, null, () => 0.999);
  assert.ok(first.length > 10 && last.length > 10);
  assert.notEqual(first, last);
  assert.doesNotMatch(first, /more to/);
});
