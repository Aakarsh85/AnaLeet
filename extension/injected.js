/**
 * LeetFlow Injected Script
 * Runs in the MAIN world (page context) — not the isolated content script world.
 * This is the only way to intercept LeetCode's fetch calls and to read
 * LeetCode's code editor (Monaco).
 *
 * Communicates back to content.js via window.postMessage.
 * Never touches chrome.* APIs — those are not available in the MAIN world.
 */

(function () {
  "use strict";

  function post(message) {
    window.postMessage({ source: "leetflow-injected", ...message }, "*");
  }

  // ─── Network: submissions and verdicts ─────────────────────────────────────
  const _origFetch = window.fetch;

  window.fetch = async function (...args) {
    const response = await _origFetch.apply(this, args);

    try {
      const input = args[0];
      const url = typeof input === "string" ? input : input?.url ?? String(input ?? "");
      const path = new URL(url, window.location.href).pathname;

      // ── REST: submit/ ──────────────────────────────────────────────────────
      // POST /problems/<slug>/submit/ returns { submission_id } right after
      // clicking Submit. The slug lets content.js ignore anything that isn't
      // the problem it is tracking.
      const submit = path.match(/\/problems\/([\w-]+)\/submit\/?$/);
      if (submit) {
        const clone = response.clone();
        clone.json().then((data) => {
          const submissionId = data?.submission_id;
          if (!submissionId) return;
          post({ type: "SUBMIT", slug: submit[1], submissionId: String(submissionId) });
        }).catch(() => {});
      }

      // ── REST: check/ ──────────────────────────────────────────────────────
      // Polled until finished === true. Final response has status_code + status_msg.
      if (path.includes("/check/")) {
        const clone = response.clone();
        clone.json().then((data) => {
          if (!data?.finished) return; // Ignore intermediate polls

          post({
            type: "CHECK",
            submissionId: String(data?.submission_id ?? ""),
            statusCode: data?.status_code,
            statusMsg: data?.status_msg,
            statusRuntime: data?.status_runtime ?? null,
          });
        }).catch(() => {});
      }

      // ── GraphQL fallback ───────────────────────────────────────────────────
      // Only forward submission-related responses; this script runs on every
      // LeetCode page and most GraphQL traffic is irrelevant.
      if (path.includes("/graphql")) {
        const clone = response.clone();
        clone.json().then((data) => {
          if (!data?.data?.submitCode && !data?.data?.submissionDetails) return;
          post({ type: "GRAPHQL", data });
        }).catch(() => {});
      }

    } catch (_) {
      // Never throw — this must be invisible to LeetCode
    }

    return response;
  };

  // ─── Code editing ──────────────────────────────────────────────────────────
  // Reports characters the user types into the solution editor, so content.js
  // can tell "worked on it" from "just read it". Not counted:
  //  - the test-case input box (a second, plaintext editor);
  //  - code LeetCode puts in the editor itself (starter template, restoring
  //    saved code, switching language, Reset);
  //  - undo / redo, and whitespace.
  // Each report is { type: "CODE_EDIT", slug, chars }.

  // An editor change only counts if real input in the editor (key, paste,
  // drop, click) happened this recently — LeetCode's own edits don't qualify.
  const USER_INPUT_WINDOW_MS = 1500;
  let lastUserInputAt = 0;
  let monacoAttached = false;

  // The solution editor; the test-case editor lives elsewhere on the page.
  function solutionEditor() {
    return document.querySelector("#editor .monaco-editor");
  }

  function inSolutionEditor(target) {
    const editor = solutionEditor();
    try {
      return !!editor && !!target && editor.contains(target);
    } catch (_) {
      return false;
    }
  }

  function currentSlug() {
    const match = window.location.pathname.match(/\/problems\/([\w-]+)/);
    return match ? match[1] : "";
  }

  function nonWhitespaceLength(text) {
    return (text || "").replace(/\s/g, "").length;
  }

  function reportEdit(chars) {
    const slug = currentSlug();
    if (chars > 0 && slug) post({ type: "CODE_EDIT", slug, chars });
  }

  // Input anywhere else (test-case box, buttons, page) ends the window, so a
  // change right after it isn't credited to the user.
  for (const type of ["keydown", "paste", "drop", "cut", "compositionend", "mousedown"]) {
    document.addEventListener(type, (event) => {
      lastUserInputAt = inSolutionEditor(event.target) ? Date.now() : 0;
    }, true);
  }

  // Preferred: Monaco's own change events, which see every edit to the model.
  function isSolutionModel(model) {
    const editor = solutionEditor();
    return !!editor && editor.getAttribute("data-uri") === String(model.uri);
  }

  function watchModel(model) {
    try {
      model.onDidChangeContent((event) => {
        if (event.isFlush || event.isUndoing || event.isRedoing) return;
        if (Date.now() - lastUserInputAt > USER_INPUT_WINDOW_MS) return;
        if (!isSolutionModel(model)) return;
        reportEdit(event.changes.reduce((sum, change) => sum + nonWhitespaceLength(change.text), 0));
      });
    } catch (_) {}
  }

  const monacoPoll = setInterval(() => {
    const editorApi = window.monaco?.editor;
    if (typeof editorApi?.getModels !== "function" || typeof editorApi.onDidCreateModel !== "function") return;
    clearInterval(monacoPoll);
    monacoAttached = true;
    try {
      editorApi.getModels().forEach(watchModel);
      editorApi.onDidCreateModel(watchModel);
    } catch (_) {}
  }, 500);

  // Fallback while Monaco's API isn't available: text typed or pasted into the
  // solution editor's input element.
  document.addEventListener("input", (event) => {
    if (monacoAttached || !inSolutionEditor(event.target)) return;
    if (typeof event.inputType === "string" && event.inputType.startsWith("insert")) {
      reportEdit(nonWhitespaceLength(event.data));
    }
  }, true);

  document.addEventListener("paste", (event) => {
    if (monacoAttached || !inSolutionEditor(event.target)) return;
    reportEdit(nonWhitespaceLength(event.clipboardData?.getData("text")));
  }, true);
})();
