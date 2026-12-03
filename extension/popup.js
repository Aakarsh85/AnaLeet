/**
 * LeetFlow popup.
 *
 * Home: the current problem (on a LeetCode problem page), today's goal,
 * streak, the last 7 days and a tip. Numbers come from the account via the
 * background worker (cached, so the popup draws instantly); signed out, they
 * come from this device.
 *
 * Settings: account, daily goal (shared with the dashboard), theme, pausing
 * tracking, and sync status.
 */

import { DASHBOARD_URL } from "./config.js";
import {
  DEFAULT_DAILY_GOAL, MIN_DAILY_GOAL, MAX_DAILY_GOAL, isValidGoal, formatAgo, pickInsight,
} from "./summary.js";

const $ = (id) => document.getElementById(id);
const dashboardUrl = (path = "") => new URL(path, DASHBOARD_URL).href;
const LEETCODE_PROBLEMS = "https://leetcode.com/problemset/";

// ─── State ────────────────────────────────────────────────────────────────────
let prefs = { theme: "dark", paused: false, dailyGoal: DEFAULT_DAILY_GOAL };
let summary = null;      // latest numbers (account or this device)
let session = null;      // the open problem, from content.js
let liveTimer = null;
let tipSeed = Math.random();

const send = (msg) => chrome.runtime.sendMessage(msg).catch(() => null);

// ─── Theme ────────────────────────────────────────────────────────────────────
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  try { localStorage.setItem("lf_theme", theme); } catch (_) {}
  for (const button of document.querySelectorAll("[data-theme-option]")) {
    button.setAttribute("aria-checked", String(button.dataset.themeOption === theme));
  }
}

// ─── Small helpers ────────────────────────────────────────────────────────────
const pad = (n) => String(Math.floor(n)).padStart(2, "0");
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function openTab(url) {
  chrome.tabs.create({ url });
  window.close();
}

function setIcon(useEl, id) {
  useEl.setAttribute("href", `#${id}`);
}

// ─── Banner: paused / signed out / offline ───────────────────────────────────
let bannerAction = null;

function renderBanner() {
  const banner = $("banner");
  let config = null;
  if (prefs.paused) {
    config = { tone: "warn", icon: "i-pause", title: "Tracking is paused", desc: "Nothing is recorded until you resume.", action: "Resume", run: () => setPaused(false) };
  } else if (summary && !summary.signedIn) {
    config = summary.reconnect
      ? { tone: "info", icon: "i-cloud-off", title: "Sign in again to sync", desc: "Your session expired. Open the dashboard to reconnect.", action: "Open", run: () => openTab(dashboardUrl("login")) }
      : { tone: "info", icon: "i-login", title: "Sign in to sync", desc: "Solves are kept on this device until you sign in.", action: "Sign in", run: () => openTab(dashboardUrl("login")) };
  } else if (summary?.stale) {
    config = { tone: "info", icon: "i-cloud-off", title: "Showing saved numbers", desc: "LeetFlow couldn't be reached just now.", action: "", run: null };
  }

  banner.classList.toggle("hidden", !config);
  if (!config) return;
  banner.classList.toggle("warn", config.tone === "warn");
  setIcon($("banner-icon"), config.icon);
  $("banner-title").textContent = config.title;
  $("banner-desc").textContent = config.desc;
  $("banner-action").textContent = config.action;
  bannerAction = config.run;
}

$("banner-action").addEventListener("click", () => bannerAction?.());

// ─── Current problem (content.js, refreshed every second) ────────────────────
function sessionState(s) {
  if (s.status === "accepted") return { chip: "Accepted", tone: "accepted", note: "Solved and saved — the timer stopped at Accepted." };
  if (s.attempts > 0) return { chip: plural(s.attempts, "submission"), tone: "submitted", note: "Recorded. Time counts until Accepted." };
  if (s.attempted) return { chip: "Coding", tone: "coding", note: "Recorded. Submit when you're ready." };
  return { chip: "Reading", tone: "", note: "Saved once you write code or submit." };
}

function renderSession() {
  const onProblem = !!session?.problemName && !prefs.paused;
  $("session-card").classList.toggle("hidden", !onProblem);
  $("idle-hint").classList.toggle("hidden", onProblem || prefs.paused);
  if (!onProblem) return;

  $("problem-name").textContent = session.problemTitle || session.problemName;
  const diff = (session.difficulty || "").toLowerCase();
  const badge = $("difficulty-badge");
  badge.textContent = ["easy", "medium", "hard"].includes(diff) ? diff : "";
  badge.className = `diff ${diff}`;

  const totalSec = Math.floor((session.activeMs || 0) / 1000);
  $("timer-min").textContent = pad(totalSec / 60);
  $("timer-sec").textContent = pad(totalSec % 60);

  const state = sessionState(session);
  const chip = $("session-state");
  chip.textContent = state.chip;
  chip.className = `state-chip ${state.tone}`;
  $("session-note").textContent = state.note;

  const live = $("live-badge");
  const done = session.status === "accepted";
  live.className = `live ${done ? "done" : session.isTracking ? "on" : ""}`;
  $("live-label").textContent = done ? "Done" : session.isTracking ? "Live" : "Starting";
}

async function refreshSession() {
  let next = null;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url?.startsWith("https://leetcode.com/problems/")) {
      next = await chrome.tabs.sendMessage(tab.id, { type: "GET_CURRENT_SESSION" });
    }
  } catch (_) {
    next = null; // content script not loaded yet (e.g. the tab was open before install)
  }
  const wasAccepted = session?.status === "accepted";
  session = next?.problemName ? next : null;
  renderSession();
  if (!wasAccepted && session?.status === "accepted") renderInsight();
}

function startLiveUpdates() {
  clearInterval(liveTimer);
  refreshSession();
  liveTimer = setInterval(refreshSession, 1000);
}

function stopLiveUpdates() {
  clearInterval(liveTimer);
  liveTimer = null;
}

// ─── Today / streak / week ────────────────────────────────────────────────────
function goalOf(s) {
  return isValidGoal(s?.dailyGoal) ? s.dailyGoal : prefs.dailyGoal;
}

function renderStats() {
  const s = summary ?? { todaySolved: 0, streak: 0 };
  const goal = goalOf(s);
  const today = s.todaySolved ?? 0;

  $("today-solved").textContent = today;
  $("daily-goal").textContent = goal;
  const fill = $("goal-bar");
  fill.style.width = `${Math.min(100, (today / goal) * 100)}%`;
  fill.classList.toggle("done", today >= goal);
  $("goal-note").textContent = today >= goal ? "Goal reached 🎯" : `${goal - today} more to go`;

  const streak = s.streak ?? 0;
  $("streak-count").textContent = streak;
  $("streak-unit").textContent = streak === 1 ? "day" : "days";
  $("streak-note").textContent =
    streak === 0 ? "Solve one to start" : today === 0 ? "Solve today to keep it" : streak >= 7 ? "On fire — keep going" : "Kept alive today";

  renderWeek();
}

function renderWeek() {
  const card = $("week-card");
  const week = summary?.week;
  card.classList.toggle("hidden", !Array.isArray(week));
  if (!Array.isArray(week)) return;

  const max = Math.max(1, ...week.map((d) => d.solved));
  const bars = week.map((d, i) => {
    const day = document.createElement("div");
    day.className = `week-day${i === week.length - 1 ? " today" : ""}`;
    day.title = `${d.day}: ${plural(d.solved, "problem")} solved`;

    const count = document.createElement("span");
    count.className = "week-count";
    count.textContent = d.solved || "";

    const col = document.createElement("div");
    col.className = "week-col";
    const fill = document.createElement("div");
    fill.className = `week-fill${d.solved ? " has" : ""}`;
    fill.style.height = d.solved ? `${Math.max(18, (d.solved / max) * 100)}%` : "4px";
    col.append(fill);

    const label = document.createElement("span");
    label.className = "week-label";
    label.textContent = d.label;

    day.append(count, col, label);
    return day;
  });
  $("week-bars").replaceChildren(...bars);

  const weekTotal = week.reduce((sum, d) => sum + d.solved, 0);
  const total = $("total-solved");
  total.replaceChildren();
  const strong = document.createElement("b");
  strong.textContent = weekTotal;
  total.append(strong, ` this week`);
  if (Number.isInteger(summary.totalSolved)) total.append(` · ${summary.totalSolved} all time`);
}

function renderInsight() {
  const s = summary ?? {};
  $("insight-text").textContent = pickInsight(
    { todaySolved: s.todaySolved ?? 0, dailyGoal: goalOf(s) },
    session,
    () => tipSeed
  );
}

// ─── Sync status ──────────────────────────────────────────────────────────────
function syncText(s) {
  if (!s) return { title: "Checking…", detail: "" };
  if (!s.signedIn) return { title: "Not syncing", detail: "Sign in on the dashboard to sync this device." };
  if (s.pending > 0) return { title: `${plural(s.pending, "record")} waiting`, detail: "They'll sync automatically, or sync now." };
  return { title: "All synced", detail: s.lastSyncAt ? `Last sync ${formatAgo(s.lastSyncAt)}` : "Nothing to sync yet" };
}

function renderSyncStatus() {
  const { title, detail } = syncText(summary);
  $("sync-title").textContent = title;
  $("sync-detail").textContent = detail;

  // One short line under the home buttons
  let line = "";
  if (summary && !summary.signedIn) line = summary.pending > 0 ? `${plural(summary.pending, "record")} waiting — sign in to sync` : "Not syncing";
  else if (summary?.pending > 0) line = `${plural(summary.pending, "record")} waiting to sync`;
  else if (summary) line = summary.lastSyncAt ? `All synced · ${formatAgo(summary.lastSyncAt)}` : "All synced";
  $("sync-status").textContent = line;
}

async function syncNow(button) {
  button.classList.add("syncing");
  button.disabled = true;
  await send({ type: "SYNC_NOW" });
  await loadSummary();
  button.classList.remove("syncing");
  button.disabled = false;
}

$("sync-btn").addEventListener("click", (e) => syncNow(e.currentTarget));
$("sync-now").addEventListener("click", (e) => syncNow(e.currentTarget));

// ─── Rendering everything that depends on the summary ───────────────────────
function renderAll() {
  renderBanner();
  renderStats();
  renderInsight();
  renderSyncStatus();
  renderSettings();
}

async function loadSummary() {
  const fresh = await send({ type: "GET_SUMMARY" });
  if (fresh) {
    summary = fresh;
    renderAll();
  }
}

// ─── Settings ─────────────────────────────────────────────────────────────────
function renderSettings() {
  const s = summary;
  const signedIn = !!s?.signedIn;
  const name = s?.displayName || (signedIn ? "Signed in" : "Not signed in");
  $("avatar").textContent = signedIn ? (s?.displayName || s?.email || "?").trim().charAt(0) : "?";
  $("account-name").textContent = name;
  $("account-email").textContent = signedIn ? s?.email ?? "" : "Sign in on the dashboard to sync";
  const action = $("account-action");
  action.textContent = signedIn ? "Edit profile" : "Sign in";
  action.href = dashboardUrl(signedIn ? "settings" : "login");
  action.classList.toggle("primary", !signedIn);

  if (!goalDirty) renderGoal(goalOf(s));
  $("goal-hint").textContent = goalHint ?? (signedIn ? "Shared with your dashboard" : "Saved on this device");
  $("goal-hint").classList.toggle("ok", !!goalHint);

  $("tracking-toggle").checked = !prefs.paused;
  $("tracking-hint").textContent = prefs.paused ? "Paused — nothing is being recorded" : "On — time and submissions are recorded";
}

// Daily goal stepper: updates immediately, saves after a short pause.
let goalDirty = false;
let goalHint = null;
let goalSaveTimer = null;

function renderGoal(goal) {
  $("goal-value").textContent = goal;
  $("goal-minus").disabled = goal <= MIN_DAILY_GOAL;
  $("goal-plus").disabled = goal >= MAX_DAILY_GOAL;
}

function changeGoal(delta) {
  const current = Number($("goal-value").textContent) || DEFAULT_DAILY_GOAL;
  const goal = Math.min(MAX_DAILY_GOAL, Math.max(MIN_DAILY_GOAL, current + delta));
  if (goal === current) return;
  goalDirty = true;
  goalHint = null;
  renderGoal(goal);
  clearTimeout(goalSaveTimer);
  goalSaveTimer = setTimeout(async () => {
    const result = await send({ type: "SET_DAILY_GOAL", goal });
    goalDirty = false;
    if (result?.ok) {
      prefs.dailyGoal = goal;
      if (summary) summary.dailyGoal = goal;
      goalHint = result.synced ? "Saved · shared with your dashboard" : "Saved on this device";
    } else {
      goalHint = null;
    }
    renderAll();
  }, 500);
}

$("goal-minus").addEventListener("click", () => changeGoal(-1));
$("goal-plus").addEventListener("click", () => changeGoal(1));

for (const button of document.querySelectorAll("[data-theme-option]")) {
  button.addEventListener("click", async () => {
    prefs.theme = button.dataset.themeOption;
    applyTheme(prefs.theme);
    await send({ type: "SET_PREFS", prefs: { theme: prefs.theme } });
  });
}

async function setPaused(paused) {
  prefs.paused = paused;
  renderAll();
  renderSession();
  await send({ type: "SET_PREFS", prefs: { paused } });
  setTimeout(refreshSession, 300); // content.js restarts or stops tracking
}

$("tracking-toggle").addEventListener("change", (e) => setPaused(!e.target.checked));

// ─── Navigation between views ─────────────────────────────────────────────────
function showSettings(show) {
  $("home").classList.toggle("hidden", show);
  $("settings").classList.toggle("hidden", !show);
  $("brand").classList.toggle("hidden", show);
  $("back-btn").classList.toggle("hidden", !show);
  $("btn-settings").classList.toggle("active", show);
  if (show) {
    stopLiveUpdates();
    renderSettings();
  } else {
    startLiveUpdates();
  }
  window.scrollTo(0, 0);
}

$("btn-settings").addEventListener("click", () => showSettings($("settings").classList.contains("hidden")));
$("back-btn").addEventListener("click", () => showSettings(false));
$("btn-dashboard").addEventListener("click", () => openTab(dashboardUrl("dashboard")));

$("open-dashboard").href = dashboardUrl("dashboard");
$("link-dashboard").href = dashboardUrl("dashboard");
$("link-guide").href = dashboardUrl("guide#setup");
$("idle-hint").href = LEETCODE_PROBLEMS;
$("version").textContent = `v${chrome.runtime.getManifest().version}`;

// ─── Init ─────────────────────────────────────────────────────────────────────
async function init() {
  const stored = await chrome.storage.local.get({ prefs: {}, summary: null, session: null, lastSyncAt: null });
  prefs = { ...prefs, ...stored.prefs };
  applyTheme(prefs.theme);

  // Draw the last known numbers straight away (same account only).
  const userId = stored.session?.user?.id;
  if (stored.summary && userId && stored.summary.userId === userId) {
    summary = { ...stored.summary, signedIn: true, lastSyncAt: stored.lastSyncAt };
  }
  renderAll();
  startLiveUpdates();
  loadSummary();
}

init();
