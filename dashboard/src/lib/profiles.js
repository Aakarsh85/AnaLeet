import { supabase } from "./supabase.js";

// Profiles are identified in links by public_id — a random id separate from
// the auth user id, which is never sent to other users.

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True if `value` has the shape of a profile id (a UUID). */
export function isProfileId(value) {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/** Route of a profile page, e.g. /profile/3f9a…; null without an id. */
export function profilePath(publicId) {
  return isProfileId(publicId) ? `/profile/${publicId}` : null;
}

// ─── Leaderboard and public profiles ──────────────────────────────────────────

/**
 * Leaderboard rows (see get_leaderboard in supabase/leaderboard.sql), best
 * first. `days` limits it to recent activity; omit for all time.
 */
export async function fetchLeaderboard({ days } = {}) {
  const dateFrom = days
    ? new Date(Date.now() - days * 86_400_000).toISOString()
    : null;
  const { data, error } = await supabase.rpc("get_leaderboard", {
    date_from: dateFrom,
    date_to: null,
  });
  if (error) throw error;
  return data || [];
}

/**
 * A user's public profile (see get_public_profile in leaderboard.sql), or
 * null if there's no profile with that id.
 */
export async function fetchPublicProfile(publicId) {
  if (!isProfileId(publicId)) return null;
  const { data, error } = await supabase.rpc("get_public_profile", { profile_id: publicId });
  if (error) throw error;
  return data ?? null;
}

// ─── Profile details ──────────────────────────────────────────────────────────
// Options must match the checks in supabase/leaderboard.sql.

export const LANGUAGES = [
  { value: "cpp", label: "C++" },
  { value: "java", label: "Java" },
  { value: "python", label: "Python" },
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "c", label: "C" },
  { value: "csharp", label: "C#" },
  { value: "go", label: "Go" },
  { value: "kotlin", label: "Kotlin" },
  { value: "rust", label: "Rust" },
  { value: "swift", label: "Swift" },
  { value: "other", label: "Other" },
];

export const EXPERIENCE_LEVELS = [
  { value: "beginner", label: "Beginner", hint: "Learning the basics" },
  { value: "intermediate", label: "Intermediate", hint: "Comfortable with common patterns" },
  { value: "advanced", label: "Advanced", hint: "Hard problems and contests" },
];

export const GOALS = [
  { value: "interview", label: "Interview prep" },
  { value: "contest", label: "Contest rating" },
  { value: "learning", label: "Learning DSA" },
  { value: "fun", label: "Just for fun" },
];

/** Label of an option value (e.g. "cpp" → "C++"), or null. */
export function optionLabel(options, value) {
  return options.find((o) => o.value === value)?.label ?? null;
}

export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 32;
export const LIMITS = { bio: 160, location: 60, organization: 80 };
export const DEFAULT_DAILY_GOAL = 3;

const TEXT_FIELDS = ["bio", "location", "organization", "leetcode_username", "github_username", "preferred_language", "experience_level", "goal"];

/**
 * The anonymous name a new account starts with, e.g. "coder-3f9a1c" — the same
 * value as default_display_name() in supabase/leaderboard.sql. Never based on
 * the email address.
 */
export function defaultDisplayName(userId) {
  return `coder-${String(userId ?? "").replace(/-/g, "").slice(0, 6)}`;
}

/** An error message for an invalid display name, or null if it's fine. */
export function validateDisplayName(name) {
  const length = (name ?? "").trim().length;
  if (length < DISPLAY_NAME_MIN || length > DISPLAY_NAME_MAX) {
    return `Use ${DISPLAY_NAME_MIN}–${DISPLAY_NAME_MAX} characters.`;
  }
  return null;
}

/** Trims the form values, turns empty strings into null and the goal into a number. */
export function normalizeProfile(fields) {
  const out = {};
  if ("display_name" in fields) out.display_name = (fields.display_name ?? "").trim();
  for (const key of TEXT_FIELDS) {
    if (!(key in fields)) continue;
    let value = (fields[key] ?? "").toString().trim();
    if (key.endsWith("_username")) value = value.replace(/^@/, "");
    out[key] = value === "" ? null : value;
  }
  if ("daily_goal" in fields) out.daily_goal = Number(fields.daily_goal);
  return out;
}

/** { field: message } for every invalid field; empty when everything is valid. */
export function validateProfile(fields) {
  const p = normalizeProfile(fields);
  const errors = {};
  if ("display_name" in p) {
    const nameError = validateDisplayName(p.display_name);
    if (nameError) errors.display_name = nameError;
  }
  for (const [key, max] of Object.entries(LIMITS)) {
    if (p[key] && p[key].length > max) errors[key] = `Keep it under ${max} characters.`;
  }
  if (p.leetcode_username && !/^[A-Za-z0-9_-]{1,40}$/.test(p.leetcode_username)) {
    errors.leetcode_username = "Letters, numbers, - and _ only.";
  }
  if (p.github_username && !/^[A-Za-z0-9-]{1,39}$/.test(p.github_username)) {
    errors.github_username = "Letters, numbers and - only.";
  }
  if (p.preferred_language && !LANGUAGES.some((o) => o.value === p.preferred_language)) errors.preferred_language = "Pick a language from the list.";
  if (p.experience_level && !EXPERIENCE_LEVELS.some((o) => o.value === p.experience_level)) errors.experience_level = "Pick a level from the list.";
  if (p.goal && !GOALS.some((o) => o.value === p.goal)) errors.goal = "Pick a goal from the list.";
  if ("daily_goal" in p && !(Number.isInteger(p.daily_goal) && p.daily_goal >= 1 && p.daily_goal <= 50)) {
    errors.daily_goal = "A whole number from 1 to 50.";
  }
  return errors;
}

/**
 * True when the user still has to go through the welcome page: their profile
 * row has no onboarded_at yet, or there's no row at all. If loading failed, or
 * the database doesn't have onboarded_at yet (leaderboard.sql not re-run, so
 * the field is missing rather than null), nobody is sent there.
 */
export function needsOnboarding(profile, error) {
  if (error) return false;
  return profile === null || profile.onboarded_at === null;
}

/** The signed-in user's own profile row, or null if there isn't one yet. */
export async function fetchMyProfile(userId) {
  const { data, error } = await supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data ?? null;
}

/**
 * Saves the signed-in user's profile and returns the saved row. `exists` says
 * whether the row is already there (normally created at signup); `onboard`
 * marks the welcome step as done.
 */
export async function saveMyProfile(userId, fields, { exists = true, onboard = false } = {}) {
  const errors = validateProfile(fields);
  const firstError = Object.values(errors)[0];
  if (firstError) throw new Error(firstError);

  const now = new Date().toISOString();
  const row = { ...normalizeProfile(fields), updated_at: now, ...(onboard ? { onboarded_at: now } : {}) };
  const query = exists
    ? supabase.from("profiles").update(row).eq("user_id", userId)
    : supabase.from("profiles").insert({ user_id: userId, ...row });
  const { data, error } = await query.select().single();
  if (error) throw error;
  return data;
}
