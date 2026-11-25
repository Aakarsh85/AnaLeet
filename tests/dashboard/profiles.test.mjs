// Tests for dashboard/src/lib/profiles.js (the parts that don't call Supabase).
// Run from the repo root: node --test "tests/**/*.test.mjs"  (Node 22+)
import { test } from "node:test";
import assert from "node:assert/strict";

// supabase.js logs a config error when the Vite env vars are absent; silence it.
const originalError = console.error;
console.error = () => {};
const { isProfileId, profilePath, validateDisplayName, fetchPublicProfile } =
  await import("../../dashboard/src/lib/profiles.js");
console.error = originalError;

const ID = "3f9a1c2e-0b4d-4c8a-9e21-6b7d5a4c3b2a";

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

test("display names must be 2–32 characters after trimming", () => {
  assert.equal(validateDisplayName("ok"), null);
  assert.equal(validateDisplayName("  a  "), "Use 2–32 characters.");
  assert.equal(validateDisplayName("x".repeat(33)), "Use 2–32 characters.");
  assert.equal(validateDisplayName(undefined), "Use 2–32 characters.");
});
