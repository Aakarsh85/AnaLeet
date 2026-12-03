-- ============================================================
-- LeetFlow Leaderboard — Run this in Supabase SQL Editor
-- Run schema.sql first. Safe to re-run: use it again to apply updates.
-- ============================================================

-- ─── 1. Profiles table ───────────────────────────────────────────────────────
create table if not exists public.profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  public_id    uuid not null default gen_random_uuid(),
  display_name text not null,
  created_at   timestamptz default now()
);

-- public_id identifies a profile in links (/profile/<public_id>) so the auth
-- user id is never exposed to other users. Added after the first release.
alter table public.profiles add column if not exists public_id uuid not null default gen_random_uuid();
create unique index if not exists profiles_public_id_key on public.profiles (public_id);

-- Display names are shown to every signed-in user. NOT VALID: applies to new
-- and changed names without failing on existing ones.
alter table public.profiles drop constraint if exists profiles_display_name_length;
alter table public.profiles add constraint profiles_display_name_length
  check (char_length(btrim(display_name)) between 2 and 32) not valid;

-- Profile details, filled in on the welcome page after signing up and
-- editable later in Profile settings. All optional.
alter table public.profiles add column if not exists bio                text;
alter table public.profiles add column if not exists location           text;
alter table public.profiles add column if not exists organization       text;
alter table public.profiles add column if not exists leetcode_username  text;
alter table public.profiles add column if not exists github_username    text;
alter table public.profiles add column if not exists preferred_language text;
alter table public.profiles add column if not exists experience_level   text;
alter table public.profiles add column if not exists goal               text;
alter table public.profiles add column if not exists daily_goal         integer not null default 3;
alter table public.profiles add column if not exists updated_at         timestamptz default now();

alter table public.profiles drop constraint if exists profiles_details_valid;
alter table public.profiles add constraint profiles_details_valid check (
  (bio is null or char_length(bio) <= 160) and
  (location is null or char_length(location) <= 60) and
  (organization is null or char_length(organization) <= 80) and
  (leetcode_username is null or leetcode_username ~ '^[A-Za-z0-9_-]{1,40}$') and
  (github_username is null or github_username ~ '^[A-Za-z0-9-]{1,39}$') and
  (preferred_language is null or preferred_language in
    ('cpp','java','python','javascript','typescript','c','csharp','go','kotlin','rust','swift','other')) and
  (experience_level is null or experience_level in ('beginner','intermediate','advanced')) and
  (goal is null or goal in ('interview','contest','learning','fun')) and
  daily_goal between 1 and 50
);

-- onboarded_at: set once the user has been through the welcome page. Users
-- who signed up before it existed are marked as onboarded (only when the
-- column is first added), so only new sign-ups are asked for details.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'onboarded_at'
  ) then
    alter table public.profiles add column onboarded_at timestamptz;
    update public.profiles set onboarded_at = coalesce(created_at, now());
  end if;
end;
$$;

-- ─── 2. Default display name ─────────────────────────────────────────────────
-- An anonymous handle such as "coder-3f9a1c" (users can change it). Names are
-- never based on the email address, so no part of it is shown to other users.
-- (A short-lived version took the email as a second argument; drop that one.)
drop function if exists public.default_display_name(uuid, text);
create or replace function public.default_display_name(uid uuid)
returns text language sql immutable
set search_path = ''
as $$
  select 'coder-' || substr(replace(uid::text, '-', ''), 1, 6);
$$;

-- ─── 3. Auto-create profile on new signup ────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name)
  values (new.id, public.default_display_name(new.id))
  on conflict (user_id) do nothing;
  return new;
end;
$$;

-- Create the trigger only if it's missing. It is never dropped and recreated:
-- Supabase lets the SQL Editor create triggers on auth.users but not drop
-- them ("must be owner of relation users"), and an existing trigger already
-- runs the function replaced above.
do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'on_auth_user_created'
      and tgrelid = 'auth.users'::regclass
      and not tgisinternal
  ) then
    create trigger on_auth_user_created
      after insert on auth.users
      for each row execute function public.handle_new_user();
  end if;
end;
$$;

-- ─── 4. Backfill and anonymise existing profiles ─────────────────────────────
-- Give users who signed up before this script a profile row (as onboarded).
insert into public.profiles (user_id, display_name, onboarded_at)
select id, public.default_display_name(id), now()
from auth.users
on conflict (user_id) do nothing;

-- Replace names that are still the email prefix (whole, or cut to the 32
-- character limit) with the anonymous handle. Names users picked themselves
-- are left alone; anyone can choose a new name in Settings.
update public.profiles pr
set display_name = public.default_display_name(pr.user_id)
from auth.users u
where u.id = pr.user_id
  and pr.display_name in (
    split_part(u.email, '@', 1),
    btrim(left(split_part(u.email, '@', 1), 32))
  );

-- ─── 5. RLS on profiles ──────────────────────────────────────────────────────
alter table public.profiles enable row level security;

-- Users read only their own profile row. Other users' display names reach the
-- app through get_leaderboard() / get_public_profile(), which never return
-- user ids. (Earlier versions let any signed-in user read every row.)
drop policy if exists "profiles_select_authenticated" on public.profiles;
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = user_id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Lets the welcome page create the row if the signup trigger didn't.
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = user_id);

-- ─── 6. Leaderboard RPC function ─────────────────────────────────────────────
-- SECURITY DEFINER bypasses per-row RLS to aggregate across all users.
-- Only aggregated stats are returned — no problem rows and no user ids; each
-- row carries the profile's public_id (for profile links), its rank, and the
-- caller's own row is flagged with is_current_user.
--
-- Only attempted problems count (accepted, submitted, or code typed — see
-- problems.code_edited in schema.sql). Each problems row is one problem on one
-- day. Solving the same problem on
-- several days counts once: total_solved and points are per distinct problem.
-- total_submissions sums the attempts column (an accepted row always counts at
-- least its accepted submission); accuracy is accepted submissions as a
-- percentage of all submissions.
drop function if exists public.get_leaderboard(timestamptz, timestamptz);
create function public.get_leaderboard(
  date_from timestamptz default null,
  date_to   timestamptz default null
)
returns table (
  rank              bigint,
  public_id         uuid,
  display_name      text,
  is_current_user   boolean,
  total_submissions bigint,
  total_solved      bigint,
  easy_solved       bigint,
  medium_solved     bigint,
  hard_solved       bigint,
  accuracy          numeric,
  points            bigint
)
language sql stable security definer
set search_path = ''
as $$
  with per_problem as (
    select
      p.user_id,
      p.problem_name,
      bool_or(p.status = 'accepted')                                   as solved,
      max(p.difficulty) filter (
        where p.status = 'accepted' and p.difficulty in ('easy', 'medium', 'hard')
      )                                                                 as difficulty,
      count(*) filter (where p.status = 'accepted')                     as accepted_submissions,
      sum(
        case when p.status = 'accepted' then greatest(coalesce(p.attempts, 0), 1)
             else coalesce(p.attempts, 0) end
      )                                                                 as submissions
    from public.problems p
    where
      -- attempted problems only (viewed-only rows from older versions are ignored)
      (p.status = 'accepted' or p.attempts > 0 or p.code_edited) and
      (date_from is null or p.started_at >= date_from) and
      (date_to   is null or p.started_at <= date_to)
    group by p.user_id, p.problem_name
  ),
  per_user as (
    select
      pp.user_id,
      pr.public_id,
      pr.display_name,
      coalesce(sum(pp.submissions), 0)::bigint                          as total_submissions,
      coalesce(sum(pp.accepted_submissions), 0)::bigint                 as accepted_submissions,
      count(*) filter (where pp.solved)                                 as total_solved,
      count(*) filter (where pp.solved and pp.difficulty = 'easy')      as easy_solved,
      count(*) filter (where pp.solved and pp.difficulty = 'medium')    as medium_solved,
      count(*) filter (where pp.solved and pp.difficulty = 'hard')      as hard_solved
    from per_problem pp
    join public.profiles pr on pr.user_id = pp.user_id
    group by pp.user_id, pr.public_id, pr.display_name
  ),
  scored as (
    select
      u.*,
      coalesce(round(u.accepted_submissions::numeric / nullif(u.total_submissions, 0) * 100, 1), 0)
                                                                        as accuracy,
      (u.easy_solved * 1 + u.medium_solved * 3 + u.hard_solved * 5)     as points
    from per_user u
  )
  select
    row_number() over (
      order by s.points desc, s.total_solved desc, s.accuracy desc, s.display_name, s.public_id
    )                                                                   as rank,
    s.public_id,
    s.display_name,
    s.user_id = auth.uid()                                              as is_current_user,
    s.total_submissions,
    s.total_solved,
    s.easy_solved,
    s.medium_solved,
    s.hard_solved,
    s.accuracy,
    s.points
  from scored s
  order by rank;
$$;

-- Only signed-in users may call it. Supabase grants EXECUTE on new functions
-- to the anon role by default, so revoke that explicitly.
revoke all on function public.get_leaderboard(timestamptz, timestamptz) from public, anon;
grant execute on function public.get_leaderboard(timestamptz, timestamptz) to authenticated;

-- ─── 7. Public profile RPC ───────────────────────────────────────────────────
-- What other signed-in users see on /profile/<public_id>. Returns null when
-- the profile doesn't exist. Built from the same leaderboard figures (all
-- time), plus:
--   activity — accepted solves per day for the last year (the solver's local
--              day, taken from session_id; older rows fall back to the UTC date)
--   topics   — top 8 tags by distinct problems solved
--   recent   — the 10 most recently solved distinct problems
-- Never returned: user ids, problem rows, time spent, failed attempts.
drop function if exists public.get_public_profile(uuid);
create function public.get_public_profile(profile_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  with target as (
    select pr.user_id, pr.public_id, pr.display_name, u.created_at as member_since,
           pr.bio, pr.location, pr.organization, pr.leetcode_username, pr.github_username,
           pr.preferred_language, pr.experience_level, pr.goal
    from public.profiles pr
    join auth.users u on u.id = pr.user_id
    where pr.public_id = profile_id
  ),
  board as (
    select lb.*, count(*) over () as participants
    from public.get_leaderboard(null, null) lb
  ),
  solved as (
    select
      p.problem_name,
      p.problem_title,
      p.difficulty,
      coalesce(p.tags, '{}') as tags,
      coalesce(
        substring(p.session_id from '^session_(\d{4}-\d{2}-\d{2})')::date,
        (p.started_at at time zone 'UTC')::date
      ) as day
    from public.problems p
    join target t on t.user_id = p.user_id
    where p.status = 'accepted'
  ),
  activity as (
    select s.day, count(*) as solved
    from solved s
    where s.day > current_date - 372
    group by s.day
  ),
  topics as (
    select tg.tag, count(distinct s.problem_name) as solved
    from solved s
    cross join lateral unnest(s.tags) as tg(tag)
    group by tg.tag
    order by count(distinct s.problem_name) desc, tg.tag
    limit 8
  ),
  recent as (
    select r.problem_name, r.problem_title, r.difficulty, r.day
    from (
      select distinct on (s.problem_name) s.problem_name, s.problem_title, s.difficulty, s.day
      from solved s
      where s.day is not null
      order by s.problem_name, s.day desc
    ) r
    order by r.day desc, r.problem_name
    limit 10
  )
  select jsonb_build_object(
    'public_id',       t.public_id,
    'display_name',    t.display_name,
    'member_since',    t.member_since,
    'is_current_user', t.user_id = auth.uid(),
    'details',         jsonb_build_object(
                         'bio', t.bio, 'location', t.location, 'organization', t.organization,
                         'leetcode_username', t.leetcode_username, 'github_username', t.github_username,
                         'preferred_language', t.preferred_language,
                         'experience_level', t.experience_level, 'goal', t.goal
                       ),
    'stats',           (select to_jsonb(b) - 'public_id' - 'display_name' - 'is_current_user'
                        from board b where b.public_id = t.public_id),
    'activity',        coalesce((select jsonb_agg(jsonb_build_object('day', a.day, 'solved', a.solved) order by a.day)
                                 from activity a), '[]'::jsonb),
    'topics',          coalesce((select jsonb_agg(jsonb_build_object('tag', tp.tag, 'solved', tp.solved) order by tp.solved desc, tp.tag)
                                 from topics tp), '[]'::jsonb),
    'recent',          coalesce((select jsonb_agg(jsonb_build_object(
                                   'problem_name', r.problem_name, 'problem_title', r.problem_title,
                                   'difficulty', r.difficulty, 'solved_on', r.day
                                 ) order by r.day desc, r.problem_name)
                                 from recent r), '[]'::jsonb)
  )
  from target t;
$$;

revoke all on function public.get_public_profile(uuid) from public, anon;
grant execute on function public.get_public_profile(uuid) to authenticated;
