# 🌊 LeetFlow

> **What is LeetFlow?**
> A personal LeetCode analytics platform. A Chrome extension silently tracks your
> solving activity and syncs it to a database. A React dashboard gives you deep
> analytics on your performance, patterns, and progress — plus a leaderboard to
> compare with other users. No manual input. No setup per problem. Just solve and review.

---

## How it works

LeetFlow has three parts that work together:

| Part | What it does |
|---|---|
| **Chrome Extension** | Runs on `leetcode.com`, tracks active time on `/problems/*` pages, detects submissions, queues records locally, syncs to Supabase every 5 minutes or immediately on accept |
| **Supabase** | Postgres database with Row Level Security. Each user can only read/write their own data. The leaderboard is the only cross-user surface |
| **React Dashboard** | Reads from Supabase, processes everything client-side, renders analytics. No backend server required |

---

## What you'll need before starting

- [Node.js](https://nodejs.org) v18 or later (v22 or later to run the tests)
- A free [Supabase account](https://supabase.com)
- Google Chrome (for the extension)
- Your LeetFlow project files

---

## Part 1 — Set up Supabase

**Step 1 — Create a project**

Go to [supabase.com](https://supabase.com), click **New Project**, give it a name like
`leetflow`, and wait for it to provision (about 30 seconds).

**Step 2 — Get your credentials**

Go to your project → **Settings → API** and copy:
- **Project URL** — looks like `https://abcdefgh.supabase.co`
- **anon / publishable key**

You'll need these in both Part 2 and Part 3.

**Step 3 — Run the schema files**

Go to your project → **SQL Editor** and run these two files in order.
Paste the contents of each and click **Run**.

| Order | File | What it creates |
|---|---|---|
| 1st | `supabase/schema.sql` | `problems` and `bookmarks` tables, RLS policies, constraints |
| 2nd | `supabase/leaderboard.sql` | `profiles` table, signup trigger, `get_leaderboard` function |

> ⚠️ **Run them in order.** `leaderboard.sql` depends on tables created by `schema.sql`.
> Both files are safe to re-run: **after pulling changes, run both again** to update an
> existing project. See [DATABASE.md](DATABASE.md) for what each one sets up.

**Step 4 — Enable Google Auth (optional)**

If you want Google sign-in on the dashboard:
1. Go to **Authentication → Providers → Google**
2. Enable it and follow the setup instructions
3. Add `http://localhost:5173` as a redirect URL under **Authentication → URL Configuration**

> If you prefer email/password login only, skip this step entirely.

---

## Part 2 — Set up the Extension

**Step 5 — Point the extension at your project**

`extension/config.js` ships with the values for the original LeetFlow deployment.
To use your own project, replace them:

```js
export const SUPABASE_URL      = "https://your-project-id.supabase.co";
export const SUPABASE_ANON_KEY = "your-anon-key-here";
export const DASHBOARD_URL     = "https://your-dashboard.example.com/";
```

Then put the same dashboard address in `extension/manifest.json` — in
`host_permissions` and in the `matches` of the `auth-bridge.js` content script — since a
manifest can't read `config.js`.

> The anon/publishable key is designed to be public; access is enforced by RLS.

**Step 6 — Load the extension in Chrome**

1. Open Chrome and go to `chrome://extensions/`
2. Enable **Developer mode** using the toggle in the top right
3. Click **Load unpacked**
4. Select the `extension/` folder from your project

> ✅ You should see the LeetFlow extension appear in your extensions list and toolbar.

**Step 7 — Sign in to the dashboard**

The extension has no login of its own: it uses the session from the dashboard at
`DASHBOARD_URL`. Sign in there (Part 3, or your deployed dashboard) and the extension
picks it up automatically; signing out of the dashboard signs the extension out too.

> **Local development:** the extension only talks to the dashboard address in its
> manifest. To use it with a dashboard on `http://localhost:5173`, set `DASHBOARD_URL`
> to that address and add `http://localhost:5173/*` to the `auth-bridge.js` matches in
> `manifest.json`, then reload the extension.

**The popup**

Click the LeetFlow icon in Chrome's toolbar (pin it from the puzzle-piece menu):

- **On a LeetCode problem:** a live timer for the problem, its difficulty, and whether
  it's being recorded yet (*Reading* → *Coding* → *N submissions* → *Accepted*).
- **Always:** today's progress towards your daily goal, your streak, the last 7 days and
  a practice tip. Signed in, these are your account's numbers, the same as the
  dashboard's (solves from other computers included); signed out, this device's.
- **Settings** (gear icon): your account, the daily goal (shared with the dashboard's
  *Today's goal*), Light / Dark / System appearance, a switch to pause tracking, and
  sync status with a **Sync now** button. While tracking is paused the toolbar icon
  shows **OFF**.

---

## Part 3 — Set up the Dashboard

**Step 8 — Install dependencies**

Open a terminal inside the `dashboard/` folder and run:

```bash
npm install
```

**Step 9 — Configure environment variables**

Copy the example file:

```bash
cp .env.example .env
```

Then open `.env` and fill in your values from Step 2:

```
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

> ⚠️ The `VITE_` prefix is required. Vite only exposes variables that start with `VITE_`
> to your frontend code. Without them the dashboard logs a configuration error in the
> browser console and can't connect to Supabase.

**Step 10 — Run locally**

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in Chrome, sign in, and you're ready.

> ✅ Go to a LeetCode problem and submit a solution. It appears in your dashboard within
> 5 minutes, or right after an accepted submission. The dashboard refreshes its data
> when you come back to the tab.

---

## Part 4 — Deploy to production

See **DEPLOY.md** for full instructions on deploying the dashboard to Vercel and
updating the extension to point to your live URL.

`npm run build` also packages `extension/` into `dashboard/public/leetflow-extension.zip`
— the file behind the dashboard's **Download Extension** link — so the download always
matches the extension source.

---

## Dashboard pages

Every page has a light / dark toggle (top right; the choice is remembered per browser),
and the site has its own favicon and link-preview image.

### Home `/` and setup guide `/guide`
The public landing page: what LeetFlow does, how the extension and dashboard fit
together, a 5-step setup guide (download the zip, unzip, load it in
`chrome://extensions`, create an account, solve on LeetCode) and an FAQ. Signed-in users
who open `/` go straight to their dashboard; `/guide` always shows the page, and the
sidebar's **Setup guide** link jumps to its setup section.

### Welcome `/welcome`
Shown once, right after signing up: a short profile form (display name, daily goal,
bio, school or company, location, experience level, main goal, preferred language,
LeetCode and GitHub usernames). Only the display name is required, and it starts as an
anonymous handle like `coder-3f9a1c`. **Skip for now** keeps that name.

### Settings `/settings`
Open it by clicking your name and email at the bottom of the sidebar. Edit everything
from the welcome form, switch between light and dark, and open your public profile.

### Dashboard `/dashboard`
Your overview: today's progress towards your daily goal, distinct problems solved,
current and longest streak, average solve time, a one-year activity heatmap, the solve
time trend, difficulty split, recent activity, and smart insights.

### Problems `/problems`
Full table of every tracked problem (one row per problem per day). Search by name,
filter by difficulty, status, topic or bookmarked, sort by name, date, time or attempts,
bookmark problems to retry, and export the filtered rows as CSV. The side panel shows
smart insights and topic mastery (click a topic to filter by it).

### Analytics `/analytics`
Deep performance analysis with a 7d / 30d / 90d / All range filter:

| Card | What it shows |
|---|---|
| Summary strip | Time practised, problems attempted and solved, acceptance, tries per solve, active days |
| Peak Hours | Which hours of the day you start and solve problems |
| Burnout Risk | Flags if you've had too many 2h+ days in the last 14 days |
| Topic-wise Analysis | One row per topic, ranked by most practised, weakest (lowest acceptance) or slowest; shows 8 at a time with **Show all** |
| Attempts to Success | First-try rate, plus how many solves took 1, 2, 3-5 or 6+ submissions |
| Practice by Weekday | Problems attempted and solved on each day of the week |
| Solve Time by Difficulty | Median, average and best solve time per difficulty, against 15 / 30 / 45 min targets |
| Session Timeline | Time and problems on your 10 most recent practice days |
| This Week vs Last Week | Solved count and avg time, last 7 days vs the 7 before |
| First-Try Rate Over Time | Weekly % of problems solved on the first attempt |
| Difficulty Progression | Weekly stacked bar of easy / medium / hard solves |
| Personal Records | Longest streak, best day, fastest easy / medium / hard solve |
| Worth a Retry | Problems you attempted but haven't solved yet, with links back to LeetCode |
| Slowest Accepted Solves | The 8 problems that took longest to accept (each problem once) |

### Leaderboard `/leaderboard`
Cross-user rankings. Shows a top-3 podium, full rankings table, and your personal
rank strip at the bottom, where you can change your display name or open Settings.
Filterable by This Week, This Month, or All Time (kept in the URL, e.g. `?range=week`).
Click anyone — on the podium or in the table — to open their profile.

### Profile `/profile/:id`
A user's public profile, opened from the leaderboard: display name, rank, member-since
date, the details they chose to share (bio, school or company, location, level, goal,
language, LeetCode and GitHub links), problems solved by difficulty, points, accuracy,
current streak, a one-year activity heatmap, top topics, and recently solved problems.
**Back to Leaderboard** returns to the same leaderboard view. On your own profile an
**Edit profile** button opens Settings. Profiles are visible to signed-in users; a
signed-out visitor following a profile link is asked to sign in and then taken to that
profile.

> Profiles never show time spent per problem, failed attempts, email addresses or user ids.
> The `:id` is a random profile id, not the account id.

#### Points system
| Difficulty | Points per solved problem |
|---|---|
| Easy | 1 |
| Medium | 3 |
| Hard | 5 |

Each problem counts once, however many days you solve it. **Submissions** is the total
number of submissions made, and **accuracy** is accepted submissions as a percentage of
all submissions.

> Points weights are defined in the `get_leaderboard` SQL function in Supabase.
> To change them, update the function there — no dashboard code changes needed.

> Display names default to an anonymous handle like `coder-3f9a1c`; nobody's email is
> shown to other users. Stats are reported by each user's extension, so the leaderboard
> is only as trustworthy as its participants.

---

## How tracking works

- **Only attempted problems are recorded.** A problem counts as attempted once you type
  code in the solution editor (about one line — 10 non-space characters) or submit.
  Just reading a problem records nothing, however long it's open. Typing in the test-case
  box, code LeetCode loads itself (starter template, your saved code, switching language,
  Reset) and undo/redo don't count as writing code.
- **One row per problem per day** (in your local time zone). Reloading the page or coming
  back to a problem later the same day continues the same row.
- **Active time** counts while the tab is visible, from when you open the problem —
  reading is part of solving. Time between two moments of activity (typing, mouse,
  scrolling, switching tabs) counts only if the gap is under 30 minutes — a longer gap
  means you were away. Time stops at the accepted submission.
- **Attempts** are distinct submissions up to and including the accepted one; Run doesn't
  count. Each submission is counted once, even if LeetCode reports it twice or the page
  is reloaded. Charts that show attempts to solve a problem also include submissions made
  on earlier days.
- **Status:** `in_progress` while you work; `accepted` once accepted; `failed` when you
  leave an attempted problem without an accepted submission. The dashboard also shows an
  `in_progress` row as Failed once it hasn't been updated for an hour (e.g. the tab was
  closed before the extension could report).
- Older extension versions also stored problems that were only viewed. The dashboard and
  leaderboard ignore those rows (they're not deleted).

---

## Database tables

See [DATABASE.md](DATABASE.md) for the full reference.

### `problems`
The core table everything is built from.

| Column | Type | Notes |
|---|---|---|
| `problem_name` | text | The problem's URL slug, e.g. `"two-sum"` — its identity |
| `problem_title` | text | Display title, e.g. `"1. Two Sum"` (older rows: derived from the slug) |
| `difficulty` | text | `easy`, `medium`, `hard`, `unknown` |
| `tags` | text[] | e.g. `["array", "hash table"]` |
| `time_taken` | integer | Active solving time in seconds |
| `attempts` | integer | Number of distinct submissions |
| `code_edited` | boolean | You typed code in the editor |
| `status` | text | `in_progress`, `accepted`, `failed` |
| `started_at` | timestamptz | When the problem was first opened that day |
| `completed_at` | timestamptz | When it was accepted |
| `session_id` | text | `session_YYYY-MM-DD` — the day; part of the row's unique key |

### `bookmarks`
Problems flagged for retry from the Problems page. Stores `problem_name`, `difficulty`, `tags`, and an optional `note`.

### `profiles`
One row per user, created automatically on signup. Stores the `display_name` shown on
the leaderboard and profile pages, the `public_id` used in profile links, the daily
goal, the optional profile details from the welcome / settings form, and `onboarded_at`
(empty until the welcome form is saved or skipped).

---

## Project structure

```
leetflow/
│
├── extension/
│   ├── manifest.json        # Permissions and content script rules
│   ├── config.js            # ← Supabase project + dashboard URL
│   ├── content.js           # Tracks time and submissions on leetcode.com
│   ├── injected.js          # Reads LeetCode's network responses (runs in MAIN world)
│   ├── background.js        # Queues records, syncs, manages the auth session
│   ├── auth-bridge.js       # Shares the sign-in session with the dashboard
│   ├── popup.html/js/css    # Extension popup — live timer, today's stats, settings
│   ├── summary.js           # Popup numbers (today, streak, last 7 days) — shared, tested
│   ├── theme-init.js        # Applies the popup theme before it's drawn
│   ├── fonts/               # Inter, bundled (no requests to Google from the popup)
│   └── icons/               # 16, 32, 48, 128px PNGs (+ SVG source)
│
├── dashboard/
│   ├── scripts/
│   │   └── build-extension-zip.mjs   # Packages extension/ for the download link
│   └── src/
│       ├── App.jsx                       # Router, auth context, onboarding redirect
│       ├── lib/
│       │   ├── supabase.js               # Supabase client
│       │   ├── dataProcessor.js          # All data transforms — add analytics here
│       │   ├── useProblems.js            # Shared data provider used by every page
│       │   ├── profiles.js               # Leaderboard, public profiles, profile fields + validation
│       │   ├── useMyProfile.js           # The signed-in user's own profile (shared provider)
│       │   ├── theme.js                  # Light / dark theme + chart colours
│       │   └── bookmarks.js              # Bookmark system
│       ├── components/
│       │   ├── Layout.jsx                # Sidebar + header — add nav items here
│       │   ├── UI.jsx                    # Design tokens and shared components
│       │   ├── DateRangeFilter.jsx       # 7d / 30d / 90d / All selector
│       │   ├── DisplayNameEditor.jsx     # Change your display name
│       │   ├── ProfileForm.jsx           # Profile fields, used by /welcome and /settings
│       │   └── charts/                   # Heatmap, difficulty bars, Recharts wrappers
│       └── pages/
│           ├── LandingPage.jsx           # / and /guide — about + setup guide
│           ├── LoginPage.jsx
│           ├── OnboardingPage.jsx        # /welcome — first-time profile form
│           ├── SettingsPage.jsx          # /settings
│           ├── DashboardPage.jsx
│           ├── ProblemsPage.jsx
│           ├── AnalyticsPage.jsx
│           ├── LeaderboardPage.jsx
│           └── ProfilePage.jsx           # /profile/:id
│
├── supabase/
│   ├── schema.sql            # Run first (safe to re-run)
│   └── leaderboard.sql       # Run second (safe to re-run)
│
├── tests/                    # node:test suites for the dashboard and the extension
└── .github/workflows/ci.yml  # Runs the tests and the build on every push
```

---

## Development

From the `dashboard/` folder:

| Command | What it does |
|---|---|
| `npm run dev` | Start the dashboard on `localhost:5173` |
| `npm test` | Run all tests (Node 22+): dashboard data processing, the extension's tracker, background worker and auth bridge |
| `npm run build` | Rebuild the extension zip, then build the dashboard into `dist/` |
| `npm run build:extension` | Only rebuild `public/leetflow-extension.zip` |

## Adding a new dashboard page

1. Create `dashboard/src/pages/YourPage.jsx` and get data with `const { problems } = useProblems();`
2. Add the route in `App.jsx`:
```jsx
<Route path="/your-path" element={<YourPage />} />
```
3. Add the nav item in `Layout.jsx`:
```js
{ to: "/your-path", label: "Your Page", icon: "icon_name" }
```
Icons are from [Google Material Symbols](https://fonts.google.com/icons). Use the
symbol name as the `icon` string.

## Adding a new analytics chart

1. Add a data function to `dataProcessor.js` — export it as a named function, and add a test in `tests/dashboard/`
2. Import it in `AnalyticsPage.jsx`
3. Write a component that uses `BentoCard` from `UI.jsx` and your data function
4. Add a grid item inside the 12-column grid in `AnalyticsPage.jsx`

---

## Troubleshooting

**Extension isn't tracking problems**
→ If the toolbar icon shows **OFF**, tracking is paused: click **Resume** in the popup.
Otherwise make sure you're signed in to the dashboard at the address in `config.js`. Open
the popup's settings to see whether it's signed in, and use **Sync now** to sync.

**Dashboard shows "Error loading data"**
→ Check your `.env` file has both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
set correctly with no extra spaces or quotes, and that both SQL files have been run.

**Extension console says "Database has no problem_title column" (or `code_edited`)**
→ Re-run `supabase/schema.sql`. Syncing keeps working without the column, but titles (or
the "code typed" flag) aren't stored.

**A problem I only looked at doesn't appear**
→ That's intended: problems appear once you type code in the editor or submit.

**Leaderboard shows only my own entry**
→ Other users need to sign up and solve problems before they appear. The leaderboard
only shows users who have at least one problem row in the database.

**Session Timeline shows "No session data yet"**
→ This is expected if you haven't solved any problems through the extension yet.

**The same problem appears more than once in the table**
→ There's one row per problem per day, so it was worked on on different days, which is correct.

---

## Setup checklist

- [ ] Supabase project created
- [ ] `supabase/schema.sql` executed in SQL Editor
- [ ] `supabase/leaderboard.sql` executed in SQL Editor
- [ ] `extension/config.js` (and the dashboard URL in `manifest.json`) point at your project
- [ ] Extension loaded via `chrome://extensions/` → Load unpacked
- [ ] `dashboard/.env` filled in with Supabase credentials
- [ ] `npm install` run inside `dashboard/`
- [ ] Dashboard opens and sign-in works
- [ ] First problem tracked — appears in dashboard within 5 minutes
