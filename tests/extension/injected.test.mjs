// Tests for extension/injected.js: runs the real script in a sandbox with a
// fake page (DOM events, fetch, LeetCode's Monaco editor) and a fake clock.
// Run from the repo root: node --test "tests/**/*.test.mjs"  (Node 22+)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const code = fs.readFileSync(new URL("../../extension/injected.js", import.meta.url), "utf8");
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

// ─── fake page ────────────────────────────────────────────────────────────────
let clock = 1_000_000;
class FakeDate extends Date { static now() { return clock; } }

// Two editors, like LeetCode: the solution editor inside #editor and the
// test-case editor elsewhere. Each has a hidden textarea that receives input.
function makeEditor(uri) {
  const textarea = { name: `${uri}-textarea` };
  const element = {
    uri,
    textarea,
    getAttribute: (name) => (name === "data-uri" ? element.uri : null),
    contains: (node) => node === element || node === textarea,
  };
  return element;
}
const solution = makeEditor("inmemory://model/1");
const testcase = makeEditor("inmemory://model/2");
const elsewhere = { name: "problem-description" };

const posted = [];
const win = new EventTarget();
win.location = { pathname: "/problems/two-sum/description/", href: "https://leetcode.com/problems/two-sum/description/" };
win.postMessage = (msg) => posted.push(JSON.parse(JSON.stringify(msg)));
win.fetch = async (url) => ({
  clone: () => ({ json: async () => responses[new URL(url, win.location.href).pathname] ?? {} }),
});
const responses = {};

const doc = new EventTarget();
doc.querySelector = (sel) => (sel === "#editor .monaco-editor" ? solution : null);

let poll = null;
vm.runInNewContext(code, {
  window: win, document: doc, URL, Date: FakeDate, console,
  setInterval: (fn) => { poll = fn; return 1; },
  clearInterval: () => { poll = null; },
});

function fire(type, target, props = {}) {
  const ev = new Event(type);
  Object.defineProperty(ev, "target", { value: target });
  for (const [k, v] of Object.entries(props)) Object.defineProperty(ev, k, { value: v });
  doc.dispatchEvent(ev);
}
const take = () => posted.splice(0);
const edits = () => take().filter((m) => m.type === "CODE_EDIT");

// Monaco models, as LeetCode creates them
function makeModel(uri) {
  const listeners = [];
  return {
    uri: { toString: () => uri },
    onDidChangeContent: (fn) => listeners.push(fn),
    change: (text, extra = {}) => listeners.forEach((fn) => fn({ changes: [{ text }], isFlush: false, ...extra })),
  };
}
const codeModel = makeModel("inmemory://model/1");
const testcaseModel = makeModel("inmemory://model/2");
const created = [];

// ─── submissions ──────────────────────────────────────────────────────────────
test("a submit to this problem's submit URL is reported with its slug", async () => {
  responses["/problems/two-sum/submit/"] = { submission_id: 1234567 };
  await win.fetch("/problems/two-sum/submit/", { method: "POST" });
  await flush();
  assert.deepEqual(take(), [{ source: "leetflow-injected", type: "SUBMIT", slug: "two-sum", submissionId: "1234567" }]);

  await win.fetch("https://leetcode.com/problems/two-sum/submit/", { method: "POST" });
  await flush();
  assert.equal(take()[0].submissionId, "1234567");
});

test("other URLs that merely contain 'submit' are not submissions", async () => {
  responses["/problems/two-sum/submissions/"] = { submission_id: 1 };
  responses["/api/feedback/submit/"] = { submission_id: 2 };
  await win.fetch("/problems/two-sum/submissions/");
  await win.fetch("/api/feedback/submit/");
  await flush();
  assert.deepEqual(take(), []);
});

test("a finished check is reported as the verdict", async () => {
  responses["/submissions/detail/1234567/check/"] = { finished: true, submission_id: 1234567, status_code: 10, status_msg: "Accepted" };
  await win.fetch("/submissions/detail/1234567/check/");
  await flush();
  const [m] = take();
  assert.deepEqual([m.type, m.submissionId, m.statusCode], ["CHECK", "1234567", 10]);
});

// ─── code editing, before Monaco's API is available (DOM fallback) ────────────
test("fallback: typing in the solution editor is reported, without whitespace", () => {
  fire("input", solution.textarea, { inputType: "insertText", data: "a" });
  fire("input", solution.textarea, { inputType: "insertText", data: " " });
  fire("paste", solution.textarea, { clipboardData: { getData: () => "return x + y;" } });
  assert.deepEqual(edits().map((m) => [m.slug, m.chars]), [["two-sum", 1], ["two-sum", 10]]);
});

test("fallback: typing in the test-case box or elsewhere is not code", () => {
  fire("input", testcase.textarea, { inputType: "insertText", data: "[2,7,11,15]" });
  fire("input", elsewhere, { inputType: "insertText", data: "search" });
  fire("input", solution.textarea, { inputType: "deleteContentBackward", data: null });
  assert.deepEqual(edits(), []);
});

// ─── code editing through Monaco ──────────────────────────────────────────────
test("Monaco: attaches once its API appears", () => {
  win.monaco = {
    editor: {
      getModels: () => [codeModel, testcaseModel],
      onDidCreateModel: (fn) => created.push(fn),
    },
  };
  poll();
  assert.equal(poll, null, "stops polling once attached");
});

test("Monaco: what the user types into the solution editor is reported", () => {
  fire("keydown", solution.textarea);
  codeModel.change("int x = 5;");
  assert.deepEqual(edits().map((m) => m.chars), [7]);
});

test("Monaco: the DOM fallback switches off, so nothing is counted twice", () => {
  fire("keydown", solution.textarea);
  fire("input", solution.textarea, { inputType: "insertText", data: "abc" });
  assert.deepEqual(edits(), []);
});

test("Monaco: code LeetCode loads itself is not counted", () => {
  fire("keydown", solution.textarea);
  codeModel.change("class Solution { public: ... };", { isFlush: true }); // template / saved code / language switch
  clock += 5000;                                                          // no recent input from the user
  codeModel.change("vector<int> twoSum(vector<int>& nums, int target) {}");
  assert.deepEqual(edits(), []);
});

test("Monaco: undo/redo and whitespace-only edits are not counted", () => {
  fire("keydown", solution.textarea);
  codeModel.change("abc", { isUndoing: true });
  codeModel.change("abc", { isRedoing: true });
  codeModel.change("   \n\t");
  assert.deepEqual(edits(), []);
});

test("Monaco: typing into the test-case editor is not code", () => {
  fire("keydown", testcase.textarea);
  testcaseModel.change("[3,2,4]");
  codeModel.change("x"); // the last real input was in the test-case box
  assert.deepEqual(edits(), []);
});

test("Monaco: a new model (e.g. language switch) is watched too", () => {
  const pythonModel = makeModel("inmemory://model/3");
  created.forEach((fn) => fn(pythonModel));
  solution.uri = "inmemory://model/3"; // the solution editor now shows it
  fire("keydown", solution.textarea);
  pythonModel.change("return [i, j]");
  codeModel.change("old model"); // no longer the solution editor's model
  assert.deepEqual(edits().map((m) => m.chars), [11]);
});

test("nothing is reported outside a problem page", () => {
  win.location.pathname = "/problemset/";
  fire("keydown", solution.textarea);
  codeModel.change("abc");
  assert.deepEqual(edits(), []);
  win.location.pathname = "/problems/two-sum/description/";
});
