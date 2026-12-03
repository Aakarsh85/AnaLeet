// Tests for extension/content.js: runs the real script in a sandbox with a
// fake clock, a fake LeetCode page, and a mocked chrome API.
// Run from the repo root: node --test "tests/**/*.test.mjs"  (Node 22+)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const code = fs.readFileSync(new URL("../../extension/content.js", import.meta.url), "utf8");

// ─── fake clock + timers (shared by all page instances) ───────────────────────
const RealDate = Date;
let clock = new RealDate(2026, 10, 25, 10, 0, 0).getTime(); // local 10:00
class FakeDate extends RealDate {
  constructor(...args) { if (args.length === 0) super(clock); else super(...args); }
  static now() { return clock; }
}
let timers = [];
let nextTimerId = 1;
const flush = async () => { for (let i = 0; i < 50; i++) await Promise.resolve(); };
function timerApi(owner) {
  const add = (fn, ms, repeat) => { const id = nextTimerId++; timers.push({ id, owner, at: clock + (ms || 0), ms: ms || 0, fn, repeat }); return id; };
  const clear = (id) => { timers = timers.filter((t) => t.id !== id); };
  return { setTimeout: (fn, ms) => add(fn, ms, false), setInterval: (fn, ms) => add(fn, ms, true), clearTimeout: clear, clearInterval: clear };
}
async function advance(ms) {
  const target = clock + ms;
  for (;;) {
    timers.sort((a, b) => a.at - b.at || a.id - b.id);
    const t = timers[0];
    if (!t || t.at > target) break;
    clock = t.at;
    if (t.repeat) t.at += t.ms; else timers.shift();
    t.fn();
    await flush();
  }
  clock = target;
  await flush();
}

// ─── shared chrome.storage + message log ──────────────────────────────────────
let store = {};
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const storage = {
  async get(keys) {
    if (keys === null) return clone(store);
    if (typeof keys === "string") return keys in store ? { [keys]: clone(store[keys]) } : {};
    const out = {};
    for (const [k, def] of Object.entries(keys)) out[k] = k in store ? clone(store[k]) : def;
    return out;
  },
  async set(items) { Object.assign(store, clone(items)); },
  async remove(keys) { for (const k of [].concat(keys)) delete store[k]; },
};
let sent = [];

// chrome.storage.onChanged listeners of open pages; setPaused() is what the
// popup's tracking switch does.
let changeListeners = [];
function setPaused(paused) {
  store.prefs = { ...(store.prefs ?? {}), paused };
  for (const { fn } of changeListeners) fn({ prefs: { newValue: clone(store.prefs) } }, "local");
}

// ─── one LeetCode tab running content.js ──────────────────────────────────────
// `page` describes what's rendered: the URL path, and which problem's title
// link / difficulty / tags are on screen (they can lag behind the URL).
let pageCount = 0;
function openPage(page) {
  const owner = ++pageCount;
  const dom = { difficulty: "easy", tags: ["Array"], ...page };
  const win = new EventTarget();
  win.location = { get pathname() { return dom.path; } };
  const doc = new EventTarget();
  doc.visibilityState = "visible";
  doc.readyState = "complete";
  doc.body = {};
  doc.querySelector = (sel) => {
    const link = sel.match(/^a\[href="\/problems\/([\w-]+)\/"\]$/);
    if (link) return dom.titleSlug === link[1] && dom.title ? { textContent: dom.title } : null;
    if (sel.includes("difficulty") && dom.difficulty) return { className: `text-difficulty-${dom.difficulty}`, textContent: dom.difficulty };
    return null;
  };
  doc.querySelectorAll = () => (dom.tags || []).map((t) => ({ textContent: t }));
  let popupListener = null;
  vm.runInNewContext(code, {
    window: win, document: doc, Date: FakeDate, console,
    MutationObserver: class { observe() {} disconnect() {} },
    chrome: {
      runtime: {
        id: "ext",
        sendMessage: (msg) => { sent.push(clone(msg)); return Promise.resolve(); },
        onMessage: { addListener: (fn) => { popupListener = fn; } },
      },
      storage: { local: storage, onChanged: { addListener: (fn) => changeListeners.push({ owner, fn }) } },
    },
    ...timerApi(owner),
  });

  const currentSlug = () => dom.path.match(/\/problems\/([\w-]+)/)?.[1] ?? "";
  const tab = {
    render(next) { Object.assign(dom, next); },
    interact() { doc.dispatchEvent(new Event("keydown")); },
    setVisible(v) { doc.visibilityState = v ? "visible" : "hidden"; doc.dispatchEvent(new Event("visibilitychange")); },
    post(data) {
      const ev = new Event("message");
      Object.defineProperty(ev, "data", { value: { source: "leetflow-injected", ...data } });
      Object.defineProperty(ev, "source", { value: win });
      win.dispatchEvent(ev);
    },
    // what injected.js reports when the user types into the solution editor
    typeCode(chars, slug = currentSlug()) { tab.interact(); tab.post({ type: "CODE_EDIT", slug, chars }); },
    submit(id, verdict, slug = currentSlug()) {
      tab.post({ type: "SUBMIT", slug, submissionId: String(id) });
      if (verdict) tab.post({ type: "CHECK", submissionId: String(id), statusCode: verdict === "AC" ? 10 : 11, statusMsg: verdict === "AC" ? "Accepted" : "Wrong Answer" });
    },
    popup() { let out; popupListener({ type: "GET_CURRENT_SESSION" }, {}, (r) => { out = r; }); return out; },
    seconds() { return Math.round(tab.popup().activeMs / 1000); },
    close() {
      win.dispatchEvent(new Event("beforeunload"));
      timers = timers.filter((t) => t.owner !== owner);
      changeListeners = changeListeners.filter((l) => l.owner !== owner);
    },
  };
  return tab;
}

const today = "2026-11-25";
const messages = (filter = {}) => sent.filter((m) => Object.entries(filter).every(([k, v]) => (k in m ? m[k] === v : m.data?.[k] === v)));
const problem = (slug, title, extra = {}) => ({ path: `/problems/${slug}/description/`, titleSlug: slug, title, ...extra });
async function readFor(tab, ms) {
  // stay active: interact every 5 minutes
  for (let left = ms; left > 0; left -= 300_000) { tab.interact(); await advance(Math.min(left, 300_000)); }
}

// ─── scenarios (run in order; they share one tab) ─────────────────────────────
const tab = openPage(problem("two-sum", "1. Two Sum"));
await flush();

test("reading a problem, even for 10 minutes, records nothing", async () => {
  await readFor(tab, 10 * 60_000);
  assert.deepEqual(sent, []);
  const s = tab.popup();
  assert.equal(s.attempted, false);
  assert.equal(Math.round(s.activeMs / 1000), 600, "reading time is still measured");
});

test("a few stray characters in the editor don't count", async () => {
  tab.typeCode(5);
  assert.deepEqual(sent, []);
  assert.equal(tab.popup().attempted, false);
});

test("code typed for a different problem is ignored", async () => {
  tab.typeCode(50, "some-other-problem");
  assert.deepEqual(sent, []);
});

test("writing code makes it attempted; the first record includes the reading time", async () => {
  tab.typeCode(6); // 5 + 6 = 11 characters ≥ 10
  const [m] = sent;
  assert.equal(sent.length, 1);
  assert.equal(m.event, "code_edited");
  assert.deepEqual(
    [m.data.problem_name, m.data.problem_title, m.data.code_edited, m.data.attempts, m.data.status, m.data.session_id],
    ["two-sum", "1. Two Sum", true, 0, "in_progress", `session_${today}`]
  );
  assert.ok(m.data.time_taken >= 600, `time ${m.data.time_taken}`);
  assert.equal(tab.popup().attempted, true);
});

test("a submission is counted once, however it's reported", async () => {
  sent = [];
  tab.submit(1001, "WA");
  tab.post({ type: "SUBMIT", slug: "two-sum", submissionId: "1001" });            // reported again
  tab.post({ type: "GRAPHQL", data: { data: { submitCode: { submissionId: 1001 } } } }); // and as a number via GraphQL
  assert.equal(tab.popup().attempts, 1);
  assert.equal(messages({ event: "submission_attempt" }).length, 1);
});

test("a submit for a different problem is ignored", async () => {
  tab.submit(2002, "WA", "add-two-numbers");
  assert.equal(tab.popup().attempts, 1);
});

test("an accepted submission sends one final record with the right attempts", async () => {
  await advance(30_000);
  sent = [];
  tab.submit(1002, "AC");
  await flush();
  const final = messages({ type: "LEETFLOW_FLUSH", final: true });
  assert.equal(final.length, 1);
  assert.deepEqual([final[0].data.status, final[0].data.attempts, final[0].data.code_edited], ["accepted", 2, true]);
  assert.ok(final[0].data.completed_at);
});

test("after acceptance: timer stops, nothing more is sent, later submits aren't attempts", async () => {
  const time = tab.seconds();
  sent = [];
  tab.interact();
  await advance(11 * 60_000);
  tab.submit(1003, "AC");
  tab.typeCode(40);
  await flush();
  assert.equal(sent.length, 0, `unexpected: ${JSON.stringify(sent.map((m) => m.event || m.type))}`);
  assert.deepEqual([tab.seconds(), tab.popup().attempts, tab.popup().isTracking], [time, 2, false]);
});

test("SPA navigation is detected, and the previous problem's title is never reused", async () => {
  sent = [];
  tab.render({ path: "/problems/add-two-numbers/description/" }); // old title still on screen
  await advance(2500);
  assert.deepEqual(sent, [], "opening alone sends nothing");
  assert.deepEqual([tab.popup().problemName, tab.popup().problemTitle], ["add-two-numbers", ""]);
  tab.render({ titleSlug: "add-two-numbers", title: "2. Add Two Numbers", difficulty: "medium" });
  await advance(3000);
  assert.deepEqual([tab.popup().problemTitle, tab.popup().difficulty], ["2. Add Two Numbers", "medium"]);
});

test("switching tabs within a problem keeps the same visit", async () => {
  tab.typeCode(12);
  assert.equal(messages({ event: "code_edited" }).length, 1);
  sent = [];
  tab.render({ path: "/problems/add-two-numbers/submissions/" });
  await advance(3000);
  assert.deepEqual(sent, []);
  assert.equal(tab.popup().attempted, true);
});

test("time away from the keyboard for 30+ minutes is not counted", async () => {
  tab.interact();
  const before = tab.seconds();
  await advance(40 * 60_000);
  tab.interact();
  assert.equal(tab.seconds(), before);
});

test("thinking without input for under 30 minutes is counted", async () => {
  tab.interact();
  const before = tab.seconds();
  await advance(20 * 60_000);
  tab.interact();
  assert.equal(tab.seconds(), before + 20 * 60);
});

test("leaving an attempted but unsolved problem records it as failed (no minimum time)", async () => {
  sent = [];
  tab.render({ path: "/problemset/", titleSlug: null, title: null });
  await advance(1500);
  const final = messages({ type: "LEETFLOW_FLUSH", final: true });
  assert.equal(final.length, 1);
  assert.deepEqual([final[0].data.status, final[0].data.code_edited, final[0].data.attempts], ["failed", true, 0]);
  assert.equal(store[`lf_visit_${today}_add-two-numbers`].status, "in_progress", "saved progress stays resumable");
});

test("reading a problem for a long time and leaving records nothing", async () => {
  tab.render(problem("just-reading", "5. Just Reading"));
  await advance(2000);
  sent = [];
  await readFor(tab, 15 * 60_000);
  tab.render({ path: "/problemset/", titleSlug: null, title: null });
  await advance(1500);
  assert.deepEqual(sent, []);
});

test("submitting untouched starter code still counts as an attempt", async () => {
  tab.render(problem("starter-only", "6. Starter Only"));
  await advance(2000);
  sent = [];
  tab.submit(3001, "WA");
  const [m] = messages({ event: "submission_attempt" });
  assert.deepEqual([m.data.problem_name, m.data.attempts, m.data.code_edited], ["starter-only", 1, false]);
  tab.render({ path: "/problemset/", titleSlug: null, title: null });
  await advance(1500);
  assert.equal(messages({ type: "LEETFLOW_FLUSH", final: true })[0].data.status, "failed");
});

test("coming back the same day resumes the record and doesn't recount old submissions", async () => {
  sent = [];
  tab.render(problem("starter-only", "6. Starter Only"));
  await advance(2000);
  const opened = messages({ event: "problem_opened" })[0];
  assert.deepEqual([opened.data.attempts, opened.data.status], [1, "in_progress"]);
  tab.submit(3001); // the same submission reported again after the reload
  assert.equal(tab.popup().attempts, 1);
  tab.submit(3002, "WA");
  assert.equal(tab.popup().attempts, 2);
});

test("reopening a problem already accepted today doesn't track or send anything", async () => {
  sent = [];
  tab.render(problem("two-sum", "1. Two Sum"));
  await advance(5000);
  tab.typeCode(30);
  await advance(6 * 60_000);
  assert.equal(sent.filter((m) => m.data?.problem_name === "two-sum").length, 0);
  assert.equal(tab.popup().status, "accepted");
});

test("missing metadata is filled in before a record is sent", async () => {
  tab.render(problem("late-render", "", { difficulty: null, tags: [] }));
  await advance(2000);
  assert.equal(tab.popup().difficulty, "unknown");
  tab.render({ title: "7. Late Render", difficulty: "hard", tags: ["Graph"] });
  sent = [];
  tab.typeCode(12);
  const [m] = messages({ event: "code_edited" });
  assert.deepEqual([m.data.problem_title, m.data.difficulty, m.data.tags], ["7. Late Render", "hard", ["graph"]]);
});

test("periodic flushes send in_progress snapshots once attempted", async () => {
  sent = [];
  tab.interact();
  await advance(5 * 60_000 + 1000);
  const periodic = messages({ type: "LEETFLOW_FLUSH", final: false });
  assert.equal(periodic.length, 1);
  assert.deepEqual([periodic[0].data.status, periodic[0].data.code_edited], ["in_progress", true]);
});

test("reloading keeps both the day's time and the attempted state", async () => {
  tab.render(problem("reload-me", "4. Reload Me"));
  await advance(2000);
  tab.typeCode(12);
  await readFor(tab, 200_000);
  tab.interact();
  tab.close();
  await flush();
  sent = [];
  const reloaded = openPage(problem("reload-me", "4. Reload Me"));
  await flush();
  const opened = messages({ event: "problem_opened" })[0];
  assert.equal(opened.data.code_edited, true);
  assert.ok(opened.data.time_taken >= 200, `time after reload ${opened.data.time_taken}`);
  reloaded.close();
});

test("reading time before a reload still counts once coding starts", async () => {
  const first = openPage(problem("read-then-code", "8. Read Then Code"));
  await flush();
  await readFor(first, 120_000);
  first.interact();
  first.close();
  await flush();
  sent = [];
  const second = openPage(problem("read-then-code", "8. Read Then Code"));
  await flush();
  assert.deepEqual(sent, [], "still only read");
  second.typeCode(15);
  const [m] = messages({ event: "code_edited" });
  assert.ok(m.data.time_taken >= 120, `time ${m.data.time_taken}`);
  second.close();
});

test("progress from previous days is pruned on load", async () => {
  store["lf_visit_2026-11-20_old"] = { activeMs: 1 };
  const p = openPage({ path: "/problemset/" });
  await flush();
  assert.ok(!("lf_visit_2026-11-20_old" in store));
  assert.ok(`lf_visit_${today}_two-sum` in store);
  p.close();
});

test("pausing stops tracking like leaving the page; resuming picks the problem up again", async () => {
  sent = [];
  const t = openPage(problem("pause-me", "9. Pause Me"));
  await flush();
  t.typeCode(15);
  await readFor(t, 120_000);
  setPaused(true);
  await flush();
  assert.equal(t.popup().problemName, "", "the popup sees no active problem");
  assert.equal(messages({ type: "LEETFLOW_FLUSH", final: true }).at(-1).data.problem_name, "pause-me");

  sent = [];
  t.typeCode(30);
  t.submit(901, "WA");
  await advance(60_000);
  assert.deepEqual(sent, [], "nothing is recorded while paused");

  setPaused(false);
  await flush();
  const s = t.popup();
  assert.equal(s.problemName, "pause-me");
  assert.equal(s.attempts, 0, "the submission made while paused wasn't counted");
  assert.ok(Math.round(s.activeMs / 1000) >= 120, `time from before the pause is kept (${Math.round(s.activeMs / 1000)}s)`);
  t.close();
});

test("a problem opened while paused records nothing", async () => {
  setPaused(true);
  sent = [];
  const t = openPage(problem("while-paused", "10. While Paused"));
  await flush();
  t.typeCode(30);
  t.submit(902, "AC");
  await advance(60_000);
  assert.deepEqual(sent, []);
  assert.equal(t.popup().problemName, "");
  t.close();
  delete store.prefs;
});
