# QUITP: real backend (Supabase) design

Date: 2026-12-05. Status: approved by owner in conversation.

## Intent

`quitp-app/` is a working prototype of a porn-quitting tracker, but all data is
seeded fake data ("Jordan") in one browser's localStorage. The owner wants the
site to be "working fully": real accounts with Google sign-in, real data stored
per user, and a real community. No AI anywhere.

## Goals

- Sign in with Google.
- Every user's personal data is stored in Supabase and follows them across devices.
- Community is real: posts, comments, votes and a leaderboard from real users.
- Remove all fake/seeded data and every trace of "Sage".
- Deployed to a public URL.

## Non-goals (stay as they are)

- Paywall: stays a non-charging demo screen (Stripe is a later project).
- Blocker: settings are saved, but a website cannot block other sites. Keep the UI, label it honestly.
- Panic button, breathing, sounds, lessons: unchanged (client-only content).

## Anti-goals

- One user able to read or change another user's private data (journal, relapses, check-ins, etc.).
- Real names or Google emails shown publicly. Public identity is a chosen username only.
- Anyone under 18 using it (onboarding already asks age; enforce 18+).

## Constraints

- Supabase project `quitp`, ref `ijnyzamrmwjwnfjptqej`, free plan. RLS is on for new tables.
- The repo (`gladwynli/quitp`) is not linked to Supabase, so schema changes are applied
  with the Supabase CLI / SQL, and the SQL is kept in the repo under `quitp-app/supabase/migrations/`.
- The site stays plain HTML/CSS/JS with no build step. The browser uses `@supabase/supabase-js`
  loaded from a CDN as an ES-module-free UMD script. Only the publishable key ships to the browser.

## Approaches considered

1. **Browser talks to Supabase directly, RLS enforces access** (chosen). Matches the existing
   no-build static site; Supabase Auth handles Google; RLS is the security boundary.
2. Route everything through our own Node server (`server.js`). More code and a server to host,
   no security gain over RLS.
3. Rewrite in Next.js. Large rewrite of a working UI for no user-visible gain.

## Design

### Data model

- `profiles` (one row per user, id = auth user id). Public-readable columns only:
  `username` (unique, 3–20 chars `[a-z0-9_]`), `streak_start` (timestamptz), `created_at`.
  Readable by any signed-in user (needed for leaderboard and post authors); writable only by owner.
- `user_state` (one row per user). `data jsonb` holds the private part of today's `S` object:
  name, age, score, reasons, startAt, firstDay, best, relapses, pledges, checkins, urges, todos,
  journal, goals, symptoms, lessonsDone, blocker, settings, plan, onboarded. Owner-only read/write.
  Chosen over normalized tables because the app already treats this as one object; it keeps
  client changes small. `profiles.streak_start` is kept in sync from `startAt` for the leaderboard.
- `posts` (id, author_id, title, body, tag in Win/Question/Reset/Tip, created_at, hidden bool).
- `comments` (id, post_id, author_id, body, created_at, hidden bool).
- `votes` (post_id, user_id, primary key both). Toggle = insert/delete.
- `reports` (post_id or comment_id, reporter_id, reason, created_at; one per reporter per item).
  A trigger hides a post/comment once it has 3 reports.
- A view (or RPC) `post_feed` returning posts with author username, author streak days,
  vote count, comment count, and whether the caller voted. Hidden rows excluded.
- RLS: authors can insert/delete their own posts/comments/votes; everyone signed in can read
  non-hidden ones. Length limits enforced with CHECK constraints (title ≤ 120, body ≤ 2000, comment ≤ 1000).

### Client changes

- New `js/supa.js`: creates the client, exposes `auth`, `loadUserState`, `saveUserState`
  (debounced ~800 ms upsert, called from existing `save()`), and community calls.
- `save()` keeps writing localStorage as an offline cache and also queues the upsert.
- Boot: if no session, show a sign-in screen (Google button + email link). After sign-in, load
  `user_state`; if none exists, run onboarding (the quiz), then ask for a username, then create
  `profiles` + `user_state`. Existing anonymous localStorage data is discarded (it is all demo data).
- Onboarding age input enforces 18+; under 18 cannot continue.
- Community screen reads from `post_feed`, comments and leaderboard from Supabase; posting,
  commenting, voting, deleting own, and a "Report" action write to Supabase. Fake "online now"
  counts are removed or replaced with real counts (posts today, members).
- Leaderboard: top 50 profiles by current streak (from `streak_start`), plus the user's own rank.
- Profile: shows username and Google email (private), a Sign out button, and "Delete my account"
  (deletes user data via an RPC that removes the auth user; security-definer function).
- Remove: `seedState()` fake data, `NAMES`, `POST_TEMPLATES`, `COMMENTS`, `TESTIMONIALS` (fake reviews
  would mislead real visitors), Sage (chat page, SAGE_INTRO, sageReply, all
  "Talk to Sage" buttons, chat CSS, paywall bullet text), the demo days slider, and "Demo data
  loaded" toasts.

### Auth setup

- Google OAuth client created in Google Cloud Console (owner's account, in their browser),
  client id/secret entered in Supabase Auth → Providers → Google.
- Redirect URLs: `http://localhost:4173` and the production URL.

### Hosting

- Deploy `quitp-app/` as a static site on Vercel (owner already uses Vercel). `server.js` stays for local dev.

## Left to the builder

- Exact SQL, function names, CDN version pin, UI wording for the sign-in and username screens
  (match the existing visual style), and how to show save errors (a toast is fine).

## Decisions after builder review (builder's calls, owner can override)

1. **Two devices at once:** `user_state` has `updated_at`. The client reloads state when the tab
   regains focus/visibility, and before saving checks that the server copy is not newer than the
   copy it loaded; if it is, it reloads and re-applies nothing (last write from a fresh tab wins).
   Good enough for one person on a phone and a laptop.
2. **Leaderboard can't be faked:** the client never writes `profiles.streak_start` directly.
   RPCs set it on server time: `set_start(at)` at onboarding, allowed once, at most 365 days back;
   `reset_streak()` sets it to `now()`. The client's `startAt` mirrors the server value.
3. **18+ enforced on the server:** onboarding asks age before sign-in (quiz is pre-sign-in already).
   `create_profile(username, age)` refuses age < 18; nothing is stored for under-18s, and the client
   signs them out with a message.
4. **Moderation:** 3 reports hide an item. Only accounts older than 24 hours can report. The owner
   reviews and unhides in the Supabase dashboard (Table editor → `hidden`). No admin UI for now.
5. **Deleted accounts:** deleting an account deletes everything they wrote, posts and comments
   included (cascade). Simpler, and it is what a user deleting a sensitive account expects.
6. **Sign-in:** Google only. Email magic links are dropped: Supabase's built-in email is rate-limited
   to a few per hour on the free plan and would need a mail provider.
7. **Access:** migrations are applied by Claude using the DB password in the gitignored
   `.env.local`. Deploy to Vercel on its default `*.vercel.app` domain; that URL plus
   `http://localhost:4173` go in the auth redirect list.
