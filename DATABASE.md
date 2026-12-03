# 🗄️ LeetFlow Database

LeetFlow uses a Supabase (Postgres) project. Everything is created by two SQL files,
run in the Supabase **SQL Editor** in this order:

| Order | File | Creates |
|---|---|---|
| 1st | `supabase/schema.sql` | `problems`, `bookmarks`, RLS policies, constraints, `updated_at` trigger |
| 2nd | `supabase/leaderboard.sql` | `profiles`, signup trigger, `get_leaderboard()`, `get_public_profile()` |

**Both files are safe to re-run.** To apply changes to an existing project, run both again
in the same order — they use `if not exists` / `drop … if exists` throughout and never
delete your data.

---

## Tables

### `problems`

One row per **user + attempted problem + day**. The extension creates and updates rows
through the REST API (an upsert on `(user_id, problem_name, session_id)`), so repeat
visits to a problem on the same day update one row. A problem is *attempted* once it's
accepted, submitted (`attempts > 0`) or has code typed in the editor (`code_edited`);
the extension never sends anything else. Rows older versions stored for problems that
were only viewed have none of the three — the dashboard and `get_leaderboard()` ignore
them, and they are not deleted.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | Primary key |
| `user_id` | uuid | → `auth.users`, cascades on delete |
| `problem_name` | text | URL slug, e.g. `two-sum` — the problem's identity |
| `problem_title` | text | Display title, e.g. `1. Two Sum`; null on older rows |
| `difficulty` | text | `easy` / `medium` / `hard` / `unknown` |
| `tags` | text[] | Topic tags, lowercased |
| `time_taken` | integer | Active seconds; 0–86400 |
| `attempts` | integer | Distinct submissions up to and including the accepted one; 0–1000, default 0 |
| `code_edited` | boolean | Code was typed in the solution editor (not the test-case box) |
| `status` | text | `in_progress` / `accepted` / `failed` |
| `started_at` | timestamptz | First opened that day |
| `completed_at` | timestamptz | Accepted at |
| `session_id` | text | `session_YYYY-MM-DD` (the user's local day) |
| `created_at`, `updated_at` | timestamptz | `updated_at` is set by a trigger on every update |

Unique key: `(user_id, problem_name, session_id)`.
Indexes: `(user_id, started_at desc)`, `(user_id, status)`.

The `time_taken` and `attempts` range checks are `NOT VALID`: they apply to new and
updated rows without rejecting anything already stored.

### `bookmarks`

Problems flagged for retry from the Problems page. Unique on `(user_id, problem_name)`;
`problem_name` is the slug, matching `problems.problem_name`.

### `profiles`

| Column | Notes |
|---|---|
| `user_id` | Primary key → `auth.users` |
| `public_id` | Random id used in profile links (`/profile/<public_id>`); unique |
| `display_name` | Shown on the leaderboard and profile pages; 2–32 characters |
| `daily_goal` | Problems per day the user is aiming for; 1–50, default 3 |
| `bio` | Optional, up to 160 characters |
| `organization`, `location` | Optional, up to 80 / 60 characters |
| `experience_level` | `beginner`, `intermediate` or `advanced` (optional) |
| `goal` | `interview`, `contest`, `learning` or `fun` (optional) |
| `preferred_language` | `cpp`, `java`, `python`, `javascript`, `typescript`, `c`, `csharp`, `go`, `kotlin`, `rust`, `swift` or `other` (optional) |
| `leetcode_username`, `github_username` | Optional; letters, digits, `_` / `-` as each site allows |
| `onboarded_at` | When the user saved or skipped the welcome form; `null` sends them to `/welcome` |
| `created_at`, `updated_at` | Timestamps |

The value rules are enforced by the `profiles_details_valid` check constraint, and the
dashboard validates the same rules before saving.

A row is created on signup by the `on_auth_user_created` trigger, with an anonymous
handle like `coder-3f9a1c` (`default_display_name()`). New users fill in the rest on the
welcome page and change any of it later from **Settings** (click your name in the
sidebar) or the Leaderboard page.

> Earlier versions used the part of the email before the `@` as the display name, which
> exposed it to every user, and let any signed-in user read every profile row (including
> user ids). Re-running `leaderboard.sql` replaces any name that still equals the user's
> email prefix with the anonymous handle, restricts the table to each user's own row, and
> marks existing users as already onboarded so they aren't sent to the welcome page.

---

## Row Level Security

RLS is enabled on every table.

| Table | Who can do what |
|---|---|
| `problems` | Users select, insert, update and delete only their own rows |
| `bookmarks` | Users select, insert and delete only their own rows |
| `profiles` | Users read, insert and update only their own row; other users' names and details reach the app only through the functions below |

---

## Functions

### `get_leaderboard(date_from timestamptz, date_to timestamptz)`

Cross-user rankings. It runs with owner rights (`SECURITY DEFINER`) to aggregate
across users, and returns only aggregates — no problem rows and no user ids:

| Column | Meaning |
|---|---|
| `rank` | 1 = best (ties broken by solved, accuracy, then name) |
| `public_id` | The profile's public id, for profile links |
| `display_name` | From `profiles` |
| `is_current_user` | True on the caller's own row |
| `total_submissions` | Sum of `attempts` (an accepted row counts at least 1) |
| `total_solved` | Distinct problems with an accepted row |
| `easy_solved`, `medium_solved`, `hard_solved` | Distinct solved problems by difficulty |
| `accuracy` | Accepted submissions ÷ submissions × 100 |
| `points` | Easy 1, Medium 3, Hard 5 — per distinct solved problem |

Only attempted problems count (see `problems` above). Rows are filtered by `started_at`
and ordered by rank. Only the `authenticated` role can call it (execute is revoked from
`anon`).

### `get_public_profile(profile_id uuid)`

What the profile page shows for `/profile/<public_id>`. Also `SECURITY DEFINER`, also
signed-in users only, and returns `null` when no profile has that id. Returns JSON:

| Key | Contents |
|---|---|
| `public_id`, `display_name`, `is_current_user` | Identity (no user id or email) |
| `details` | The optional profile fields: `bio`, `location`, `organization`, `leetcode_username`, `github_username`, `preferred_language`, `experience_level`, `goal` |
| `member_since` | When the account was created |
| `stats` | The user's all-time `get_leaderboard` row (rank, solved by difficulty, points, accuracy, submissions) plus `participants`; `null` if they haven't solved anything |
| `activity` | `[{ day, solved }]` — accepted solves per day for the last year, by the solver's local day |
| `topics` | `[{ tag, solved }]` — top 8 tags by distinct problems solved |
| `recent` | `[{ problem_name, problem_title, difficulty, solved_on }]` — 10 most recently solved problems |

Time spent per problem, failed attempts and in-progress work are never included.

### Others

| Function | Purpose |
|---|---|
| `set_updated_at()` | Trigger: keeps `problems.updated_at` current |
| `handle_new_user()` | Trigger on `auth.users`: creates the `profiles` row |
| `default_display_name(uuid)` | The anonymous `coder-xxxxxx` handle |

All functions pin `search_path`, so they can't be redirected to objects in other schemas.

---

## Security notes

- Rows are written by each user's own extension with their own token, so leaderboard
  stats are self-reported: RLS stops users writing to *other* accounts, not inflating
  their own. The range checks only catch impossible values.
- The publishable/anon key in `extension/config.js` and the dashboard is meant to be
  public; RLS is what protects the data.

---

## Removed objects (existing projects)

Re-running `schema.sql` cleans these up where it can:

- **`upsert_problem()`** — dropped automatically. It ran with owner rights and accepted a
  user id parameter, so any client could write into any account. Nothing used it.
- **`sessions` table** — never written to and no longer created. It's left in place on
  existing projects; remove it with `drop table if exists public.sessions;` if you like.
