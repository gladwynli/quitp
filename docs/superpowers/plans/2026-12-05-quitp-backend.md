# QUITP Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `quitp-app/` from a localStorage demo into a real app: Google sign-in, per-user data in Supabase, a real community, no Sage, deployed on Vercel.

**Architecture:** The static site keeps its plain-script structure and talks to Supabase directly with `supabase-js` (UMD from CDN). Row-level security plus a few `security definer` RPCs are the whole security boundary. Private data is one JSONB row per user saved with an optimistic version check; community data lives in normal tables.

**Tech Stack:** Vanilla JS, Supabase (Postgres, Auth with Google), `@supabase/supabase-js@2.120.0`, Node 24 `node:test` + `pg@8` for tests, Supabase CLI via `npx supabase`, Vercel CLI.

**Spec:** `docs/superpowers/specs/2026-12-05-quitp-backend-design.md`

## Global Constraints

- Supabase project ref `ijnyzamrmwjwnfjptqej`, URL `https://ijnyzamrmwjwnfjptqej.supabase.co`. Only the publishable key (`sb_publishable_…`) ever ships to the browser. DB password / DB URL live only in the gitignored root `.env.local`.
- Sign-in: Google only. No email links.
- 18+ only, enforced by `create_profile`.
- Public identity is `username` only (3–20 chars, `^[a-z0-9_]{3,20}$`). Never show Google name or email to other users.
- `profiles.streak_start` is never written by the client directly; only `set_start` (once, ≤ 365 days back) and `reset_streak` (server `now()`).
- Limits: post title ≤ 120, post body ≤ 2000, comment ≤ 1000 chars. Tags: `Win`, `Question`, `Reset`, `Tip`.
- 3 reports hide a post/comment. Reporter account must be > 24 hours old. One report per reporter per item.
- Deleting an account cascades to everything the user wrote.
- No AI and no "Sage" anywhere (code, CSS, copy). No fake data, fake testimonials, fake counts.
- Paywall stays a demo that charges nothing; blocker stays a saved list labeled "interface only".
- Migrations live in `quitp-app/supabase/migrations/` and are applied with `npx supabase db push --db-url "$SUPABASE_DB_URL"`.

## Review Focus

1. A tab left open on a second device saves stale data → must not overwrite newer data; it reloads instead (Task 1 `save_state conflict` test, Task 3 `sync` tests).
2. A signed-in user calling the REST API by hand to read another user's `user_state`, set their own `streak_start`, or vote/post as someone else → refused (Task 1 RLS tests).
3. First visit with an expired/missing session or a user who signed in but never finished onboarding → lands in onboarding, not a broken home screen (Task 4 manual check list).
4. Network failure during a save → user sees a toast, data stays in localStorage cache and is retried on the next save (Task 3 test `queues retry after failure`).
5. A user typing HTML/script into posts, comments, or username → rendered as text (existing `esc()`; Task 6 checks every new render path uses it).

---

## File Structure

- Create `quitp-app/supabase/migrations/20261205000000_init.sql` — all tables, RLS, RPCs, triggers.
- Create `quitp-app/package.json` — `"test": "node --test tests/"`, devDependency `pg@8.23.1`.
- Create `quitp-app/tests/db.test.js` — RLS/RPC tests against the live DB inside rolled-back transactions.
- Create `quitp-app/tests/sync.test.js` — pure client logic tests.
- Create `quitp-app/js/config.js` — `SUPA_URL`, `SUPA_KEY` (publishable).
- Create `quitp-app/js/sync.js` — pure helpers usable in browser (globals) and Node (`module.exports` guard).
- Create `quitp-app/js/supa.js` — Supabase client + all network calls.
- Create `quitp-app/js/auth.js` — sign-in screen, username screen, session boot.
- Modify `quitp-app/index.html`, `js/data.js`, `js/app.js`, `js/features.js`, `js/onboarding.js`, `styles.css`.
- Create `quitp-app/.vercelignore` — `server.js`, `tests/`, `supabase/`, `node_modules/`.

---

### Task 1: Database schema, RLS and RPCs

**Files:**
- Create: `quitp-app/supabase/migrations/20261205000000_init.sql`
- Create: `quitp-app/package.json`, `quitp-app/tests/db.test.js`

**Interfaces (Produces — the only DB surface the client may use):**
- Table `profiles(id uuid pk → auth.users on delete cascade, username text unique, streak_start timestamptz, start_set bool default false, created_at timestamptz default now())`. Select: any `authenticated`. Update: only column `username`, own row (column grant). No client insert/delete.
- Table `user_state(user_id uuid pk → auth.users cascade, data jsonb not null, updated_at timestamptz)`. Select own row only. No direct client insert/update (use RPCs).
- Table `posts(id bigint identity pk, author_id uuid → auth.users cascade default auth.uid(), title, body, tag, created_at, hidden bool default false)`.
- Table `comments(id bigint identity pk, post_id → posts cascade, author_id uuid default auth.uid() → auth.users cascade, body, created_at, hidden bool default false)`.
- Table `votes(post_id → posts cascade, user_id uuid default auth.uid() → auth.users cascade, pk(post_id,user_id))`.
- Table `reports(id, post_id null, comment_id null, reporter_id default auth.uid(), reason text ≤ 200, created_at; exactly one target; unique(reporter_id, post_id), unique(reporter_id, comment_id))`.
- Select policy posts/comments: `not hidden or author_id = auth.uid()`. Insert/delete: own rows. Votes: select all, insert/delete own. Reports: insert own when `account_old_enough()`; no select.
- `create_profile(p_username text, p_age int) returns void` — raises `'under_18'` if age < 18, `'bad_username'` if regex fails, `'username_taken'` on conflict. Inserts profile (streak_start = now()) and `user_state(data='{}')`.
- `set_start(p_at timestamptz) returns timestamptz` — only when `start_set = false`; clamps to `[now()-365 days, now()]`; sets `start_set = true`; returns stored value. Raises `'start_already_set'` otherwise.
- `reset_streak() returns timestamptz` — sets `streak_start = now()`, returns it.
- `save_state(p_data jsonb, p_expected timestamptz) returns timestamptz` — updates own row only if `updated_at is not distinct from p_expected`; returns new `updated_at`, or `null` on conflict.
- `get_feed(p_sort text default 'new', p_limit int default 50) returns table(id, title, body, tag, created_at, author text, author_days int, votes int, comments int, voted bool, mine bool)` — `'top'` sorts by votes desc.
- `get_leaderboard() returns table(username text, days int, rank int, me bool)` — top 50 by days, plus the caller's row if not in top 50.
- `delete_me() returns void` — deletes `auth.users` row for `auth.uid()`.
- Trigger on `reports` insert: when a target has ≥ 3 reports, set its `hidden = true`.
- All RPCs `security definer`, `set search_path = ''`, `execute` granted to `authenticated` only (revoked from `anon`, `public`).

- [ ] **Step 1: Get a DB URL.** In the Supabase dashboard → Connect, copy the *Session pooler* URI, substitute the password from `.env.local`, add `SUPABASE_DB_URL=…` to root `.env.local`. Verify: `node -e "new (require('pg').Client)({connectionString:process.env.SUPABASE_DB_URL}).connect().then(()=>console.log('ok'))"` prints `ok`.

- [ ] **Step 2: Write failing tests** in `tests/db.test.js`. Helper `asUser(client, uid)` runs `set local role authenticated; select set_config('request.jwt.claims', json_build_object('sub',uid,'role','authenticated')::text, true)`; each test runs in `begin … rollback`, creating users with `insert into auth.users(id, email, created_at) values (...)`. Tests:
  - `create_profile rejects under 18` → error message contains `under_18`.
  - `create_profile rejects bad username` (`'Bad Name!'`) → `bad_username`.
  - `user A cannot read user B user_state` → select returns 0 rows.
  - `client cannot update streak_start` → `update profiles set streak_start = '2010-01-01'` raises permission denied.
  - `set_start clamps to 365 days and only works once` → `set_start('2000-01-01')` returns ≈ now()-365d; second call raises `start_already_set`.
  - `save_state conflict returns null` → save with correct expected returns timestamp; second save with the old expected returns null.
  - `hidden post invisible to others, visible to author`.
  - `three reports hide a post` (reporters created with `created_at = now()-2 days`).
  - `new account cannot report` (created_at = now()) → RLS violation.
  - `cannot post as someone else` → insert with other author_id fails.
  - `get_feed counts votes and flags voted/mine`.
  - `delete_me cascades posts` → after `delete_me()` (as postgres check) the user's posts are gone.

- [ ] **Step 3: Run** `cd quitp-app && npm i && set -a && . ../.env.local && npm test` → Expected: FAIL (functions/tables do not exist).

- [ ] **Step 4: Write the migration** with the interfaces above. Also `alter table … enable row level security` on every table; revoke `insert, update, delete` on `profiles`, `user_state` from `authenticated`, then `grant update (username) on profiles`.

- [ ] **Step 5: Apply** `npx supabase db push --db-url "$SUPABASE_DB_URL"` → Expected: `Finished supabase db push.`

- [ ] **Step 6: Run** `npm test` → Expected: all `db.test.js` tests pass.

- [ ] **Step 7: Commit** migration, package.json, package-lock.json, tests: `git commit -m "Add Supabase schema, RLS and RPCs for QUITP"`.

---

### Task 2: Google sign-in configuration (browser, owner's accounts)

**Files:** none in repo (dashboard config). Record client id (not secret) in the commit message of Task 4.

**Produces:** Google provider enabled in Supabase; redirect allowlist contains `http://localhost:4173/**` (production URL added in Task 7).

- [ ] **Step 1:** In Google Cloud Console (owner signed in), create project `quitp`. Configure the OAuth consent screen: External, app name `QUITP`, support email = owner's, scopes `openid email profile` only. Set publishing status to **In production** (basic scopes need no verification) so non-test users can sign in. Stop and ask the owner at any password/MFA/consent prompt.
- [ ] **Step 2:** Create OAuth client ID, type Web, authorized redirect URI `https://ijnyzamrmwjwnfjptqej.supabase.co/auth/v1/callback`.
- [ ] **Step 3:** Supabase → Authentication → Sign In / Providers → Google: enable, paste client id + secret, save. Authentication → URL Configuration: Site URL `http://localhost:4173`, add redirect `http://localhost:4173/**`. Disable the Email provider's sign-up.
- [ ] **Step 4: Verify:** `curl -s -o /dev/null -w "%{redirect_url}" "https://ijnyzamrmwjwnfjptqej.supabase.co/auth/v1/authorize?provider=google&redirect_to=http://localhost:4173"` → Expected: starts with `https://accounts.google.com/`.

---

### Task 3: Client data layer (`config.js`, `sync.js`, `supa.js`)

**Files:**
- Create: `quitp-app/js/config.js`, `quitp-app/js/sync.js`, `quitp-app/js/supa.js`, `quitp-app/tests/sync.test.js`
- Modify: `quitp-app/index.html` (script order: supabase UMD `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js`, `config.js`, `data.js`, `sync.js`, `supa.js`, `app.js`, `features.js`, `onboarding.js`, `auth.js`)

**Interfaces:**
- Consumes: Task 1 RPCs/tables.
- Produces (`sync.js`, pure):
  - `PRIVATE_KEYS: string[]` — `name, age, score, reasons, firstDay, best, relapses, pledges, checkins, urges, todos, journal, goals, symptoms, lessonsDone, blocker, settings, plan, onboarded`.
  - `blankState(): object` — empty user (no seed data): `onboarded:false`, empty collections, `settings {reminder:true, milestones:true, discreet:false}`, `blocker {on:false, cats:{adult:true,dating:false,social:false,gambling:false}, custom:[]}`, `startAt: Date.now()`, `firstDay: Date.now()`, `best:0`, `name:''`, `age:null`, `score:null`, `reasons:''`, `plan:'year'`, `goals:[]`, `symptoms:[]`, `lessonsDone:[]`.
  - `toServer(S): object` — picks `PRIVATE_KEYS` only.
  - `fromServer(data: object, streakStart: string|null): object` — `{...blankState(), ...data, startAt: Date.parse(streakStart) || Date.now()}`.
  - `makeSaver(sendFn: (data, expected) => Promise<string|null>, {delay=800, onConflict, onError}) → {queue(S), flush(): Promise, setVersion(v)}` — debounces; on `null` result calls `onConflict()`; on throw calls `onError(err)` and keeps the latest payload so the next `queue`/`flush` retries.
- Produces (`supa.js`, global `DB`): `DB.client`, `DB.session()`, `DB.signInGoogle()`, `DB.signOut()`, `DB.loadMe() → {profile, state, version} | null`, `DB.createProfile(username, age)`, `DB.setStart(ms) → ms`, `DB.resetStreak() → ms`, `DB.saveState(data, expected) → string|null`, `DB.setUsername(u)`, `DB.deleteMe()`, `DB.feed(sort)`, `DB.post({title, body, tag})`, `DB.deletePost(id)`, `DB.comments(postId)`, `DB.comment(postId, body)`, `DB.deleteComment(id)`, `DB.vote(postId, on: bool)`, `DB.report({postId|commentId, reason})`, `DB.leaderboard()`, `DB.stats() → {members, postsToday}`. All throw `Error` with the Postgres message on failure.

- [ ] **Step 1: Write failing tests** `tests/sync.test.js` (load `js/sync.js` via `require`):
  - `toServer drops startAt and unknown keys`.
  - `fromServer fills blanks and takes startAt from streak_start`.
  - `saver debounces two queues into one send` (fake timers via `node:test` `mock.timers`).
  - `saver calls onConflict when send returns null`.
  - `saver queues retry after failure` → first send throws, `onError` called once, next `flush()` sends the same payload.
- [ ] **Step 2: Run** `npm test` → FAIL (`Cannot find module`).
- [ ] **Step 3: Implement** `sync.js` (ends with `if (typeof module !== 'undefined') module.exports = {...}`), then `config.js` and `supa.js` per the interfaces.
- [ ] **Step 4: Run** `npm test` → all pass.
- [ ] **Step 5: Commit** `"Add Supabase client and state sync helpers"`.

---

### Task 4: Auth flow, onboarding and private data wiring

**Files:**
- Create: `quitp-app/js/auth.js`
- Modify: `js/app.js` (`loadState`, `save`, `boot`, profile screen, demo slider removal), `js/features.js` (`confirm-reset`, `profile-save`, `reset-demo*`, add `sign-out`, `delete-account`), `js/onboarding.js` (`finishOnboarding`, name/age step, copy), `js/data.js` (remove `seedState`, `mulberry32` stays for stars), `styles.css` (sign-in screen)

**Interfaces:**
- Consumes: `DB.*`, `blankState`, `toServer`, `fromServer`, `makeSaver` (Task 3).
- Produces: global `ME = {id, email, username}`; `save()` signature unchanged (callers untouched).

**Flow (boot):**
1. No session → run onboarding as today but on a blank state (quiz is pre-sign-in). The name/age step blocks age < 18 with copy "QUITP is for adults 18 and over." and adds a "Days already clean" number input (0–365, default 0) stored in `OB.cleanDays`. At the paywall's Continue, save `OB` answers to `sessionStorage['quitp.pending']` and show the sign-in screen (Google button only).
2. Session, but `DB.loadMe()` is null → username screen (input + Continue; show `username_taken` / `bad_username` inline). Then `createProfile(username, pending.age ?? form age)`, `setStart(Date.now() - cleanDays*DAY)`, apply pending onboarding answers, `onboarded:true`, `flush()`. If no pending answers exist (signed in on a new device), run onboarding first, then this.
3. Session and profile → `S = fromServer(state, profile.streak_start)`, render home. On `visibilitychange` to visible, re-`loadMe()` and re-render.
4. `onConflict` → reload from server, re-render, toast "Updated from your other device".
5. `onError` → toast "Couldn't save. Will retry." (localStorage cache at key `quitp.v2:<uid>` keeps working).

- [ ] **Step 1:** Implement `auth.js` + boot changes; remove `seedState`, demo slider, "Reset demo data", "Skip to the demo", and all "demo data" / "nothing leaves this device" copy. `confirm-reset` calls `DB.resetStreak()` and sets `S.startAt` to the returned value. Profile screen: username (editable via `DB.setUsername`), Google email (private), Sign out, Delete my account (confirm sheet → `DB.deleteMe()` → sign out → reload).
- [ ] **Step 2: Verify manually** with `node server.js` and real Google sign-in in the browser:
  - fresh browser → quiz → age 16 blocked; age 25 → Google → username → home shows 0 days (or entered clean days);
  - add a journal entry, reload → still there; open in a second browser profile signed in as same user → same entry;
  - edit in tab B, switch to tab A, edit → A reloads first (toast), no data lost;
  - reset timer → Supabase `profiles.streak_start` ≈ now;
  - sign out → sign-in screen; delete account → row gone from `auth.users` in dashboard.
- [ ] **Step 3: Run** `npm test` → still all pass.
- [ ] **Step 4: Commit** `"Real accounts: Google sign-in, onboarding to profile, synced private data"`.

---

### Task 5: Remove Sage and fake content

**Files:** `js/data.js`, `js/app.js:178,307`, `js/features.js:2,143,210,217-252`, `js/onboarding.js:159,226`, `styles.css:353+`, `index.html` meta description.

- [ ] **Step 1:** Delete `SAGE_INTRO`, `sageReply`, `chatPage`, `sendChat`, `scrollChat`, `open-chat`/`chat-quick` actions, chat submit handler, every "Talk to Sage" button, `.chat`/`.bubble`/`.quick`/chatov CSS, `chat` state key; paywall bullet becomes `'Lessons and journal'`. Delete `TESTIMONIALS` and the review grid step (adjust `OB_STEPS`/`obPhases` indices so the stepper still lines up), `NAMES`, `POST_TEMPLATES`, `COMMENTS`. Meta description: "QUITP: a private streak tracker to help you quit porn." Blocker page tag reads "interface only" with one line "A website can't block other sites; this saves your list."
- [ ] **Step 2: Verify** `grep -rniE "sage|scripted|demo data|TESTIMONIAL|POST_TEMPLATES" js index.html styles.css` → Expected: only the paywall's "Demo paywall. Nothing is charged…" line and the word "message" style false positives (check each hit).
- [ ] **Step 3:** Click through every tab and the onboarding in the browser; no console errors (`read console` via harness).
- [ ] **Step 4: Commit** `"Remove Sage and fake content"`.

---

### Task 6: Real community

**Files:** `js/app.js` (`communityScreen`, `postCard`, `vote` action), `js/features.js` (`open-post`, `addComment`, `post-del`, `compose`, `post-save`, `open-board`), `styles.css` (report button, "[hidden]" note).

**Interfaces:** Consumes `DB.feed/post/deletePost/comments/comment/deleteComment/vote/report/leaderboard/stats`. Community data is held in module-level `FEED`, `BOARD`, `STATS` (not in `S`), fetched on entering the Community tab and after each write.

- [ ] **Step 1:** Replace local posts/votes/board with `DB` calls. Show a loading state and an empty state ("No posts yet. Be the first."). `cstats` shows real `members`, `postsToday`, and posts by you. Post composer limits match Global Constraints (title 120, body 2000); comment 1000. Each post and comment not yours gets a "Report" action → sheet with optional reason (≤ 200) → `DB.report` → toast "Reported. Thanks." Own posts/comments get Delete. Leaderboard renders `DB.leaderboard()` and marks `me`. Every user-supplied string goes through `esc()`.
- [ ] **Step 2: Verify** with two Google accounts (or the owner plus a second account): A posts, B sees it, B votes (count +1 for both after refresh), B comments, A sees the comment, B reports — after 3 reporting accounts (use DB test helper or dashboard) post disappears for B, still visible to A. Post a title `<img src=x onerror=alert(1)>` → shows as text.
- [ ] **Step 3: Commit** `"Real community: posts, comments, votes, reports, leaderboard"`.

---

### Task 7: Deploy and final verification

**Files:** Create `quitp-app/.vercelignore`.

- [ ] **Step 1:** `cd quitp-app && vercel deploy --prod --yes` (project name `quitp`) → note the production URL.
- [ ] **Step 2:** Supabase URL Configuration: Site URL = production URL; add `https://<prod-host>/**` to redirects (keep localhost).
- [ ] **Step 3: Verify** on the production URL: full onboarding → Google sign-in → home; post; reload; sign out/in. No console errors.
- [ ] **Step 4:** `npm test` all pass; commit `"Deploy config for Vercel"`.
