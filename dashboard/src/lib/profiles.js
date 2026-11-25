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

export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 32;

/** An error message for an invalid display name, or null if it's fine. */
export function validateDisplayName(name) {
  const length = (name ?? "").trim().length;
  if (length < DISPLAY_NAME_MIN || length > DISPLAY_NAME_MAX) {
    return `Use ${DISPLAY_NAME_MIN}–${DISPLAY_NAME_MAX} characters.`;
  }
  return null;
}

/** Changes the signed-in user's display name. */
export async function updateDisplayName(userId, name) {
  const invalid = validateDisplayName(name);
  if (invalid) throw new Error(invalid);
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: name.trim() })
    .eq("user_id", userId);
  if (error) throw error;
}
