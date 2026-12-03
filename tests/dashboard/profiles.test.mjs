// Tests for dashboard/src/lib/profiles.js (the parts that don't call Supabase).
// Run from the repo root: node --test "tests/**/*.test.mjs"  (Node 22+)
import { test } from "node:test";
import assert from "node:assert/strict";

// supabase.js logs a config error when the Vite env vars are absent; silence it.
const originalError = console.error;
console.error = () => {};
const {
  isProfileId, profilePath, validateDisplayName, defaultDisplayName, fetchPublicProfile,
  validateProfile, normalizeProfile, optionLabel, needsOnboarding, LANGUAGES, GOALS, EXPERIENCE_LEVELS,
} = await import("../../dashboard/src/lib/profiles.js");
console.error = originalError;

const ID = "3f9a1c2e-0b4d-4c8a-9e21-6b7d5a4c3b2a";

test("new accounts get an anonymous coder-xxxxxx name, never the email", () => {
  // Same rule as default_display_name() in supabase/leaderboard.sql.
  assert.equal(defaultDisplayName("3f9a1c2e-0b4d-4c8a-9e21-6b7d5a4c3b2a"), "coder-3f9a1c");
  assert.equal(validateDisplayName(defaultDisplayName(ID)), null);
});

test("profile links use the public id", () => {
  assert.equal(profilePath(ID), `/profile/${ID}`);
  assert.equal(isProfileId(ID.toUpperCase()), true);
});

test("entries without a valid public id get no link", () => {
  for (const bad of [undefined, null, "", "user-1", "../leaderboard", `${ID}x`]) {
    assert.equal(profilePath(bad), null, String(bad));
  }
});

test("a malformed profile id in the URL is 'not found' without calling the server", async () => {
  assert.equal(await fetchPublicProfile("not-a-uuid"), null);
});

test("profile details: empty fields become null, @ is stripped, goal is a number", () => {
  assert.deepEqual(
    normalizeProfile({ display_name: "  Aakarsh ", bio: "   ", leetcode_username: "@aakarsh85", daily_goal: "4", location: "Delhi" }),
    { display_name: "Aakarsh", bio: null, leetcode_username: "aakarsh85", daily_goal: 4, location: "Delhi" }
  );
});

test("valid profile details pass", () => {
  assert.deepEqual(validateProfile({
    display_name: "Aakarsh", bio: "Grinding for internships", location: "Delhi", organization: "IIT",
    leetcode_username: "aakarsh_85", github_username: "Aakarsh85", preferred_language: "cpp",
    experience_level: "intermediate", goal: "interview", daily_goal: "3",
  }), {});
  assert.deepEqual(validateProfile({ display_name: "ok", daily_goal: "1", bio: "", goal: "" }), {});
});

test("invalid profile details are reported per field", () => {
  const errors = validateProfile({
    display_name: "x", bio: "b".repeat(161), leetcode_username: "bad name!", github_username: "under_score",
    preferred_language: "cobol", goal: "world-domination", experience_level: "god", daily_goal: "0",
  });
  assert.deepEqual(Object.keys(errors).sort(), [
    "bio", "daily_goal", "display_name", "experience_level", "github_username", "goal", "leetcode_username", "preferred_language",
  ]);
  assert.ok(validateProfile({ daily_goal: "2.5" }).daily_goal);
  assert.ok(validateProfile({ daily_goal: "51" }).daily_goal);
});

test("option lists match the database's allowed values", () => {
  // Must stay in sync with the profiles_details_valid check in supabase/leaderboard.sql
  assert.deepEqual(LANGUAGES.map((o) => o.value), ["cpp", "java", "python", "javascript", "typescript", "c", "csharp", "go", "kotlin", "rust", "swift", "other"]);
  assert.deepEqual(GOALS.map((o) => o.value), ["interview", "contest", "learning", "fun"]);
  assert.deepEqual(EXPERIENCE_LEVELS.map((o) => o.value), ["beginner", "intermediate", "advanced"]);
  assert.equal(optionLabel(LANGUAGES, "csharp"), "C#");
  assert.equal(optionLabel(LANGUAGES, undefined), null);
});

test("only new users are sent to the welcome page", () => {
  assert.equal(needsOnboarding({ onboarded_at: null }), true);   // signed up, not onboarded
  assert.equal(needsOnboarding(null), true);                     // no profile row yet
  assert.equal(needsOnboarding({ onboarded_at: "2026-12-01T00:00:00Z" }), false);
  assert.equal(needsOnboarding({ display_name: "x" }), false);   // database not updated yet: no onboarded_at field
  assert.equal(needsOnboarding(null, "network error"), false);   // couldn't load: don't block the app
});

test("display names must be 2–32 characters after trimming", () => {
  assert.equal(validateDisplayName("ok"), null);
  assert.equal(validateDisplayName("  a  "), "Use 2–32 characters.");
  assert.equal(validateDisplayName("x".repeat(33)), "Use 2–32 characters.");
  assert.equal(validateDisplayName(undefined), "Use 2–32 characters.");
});
