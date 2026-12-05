-- QUITP initial schema. Security model: RLS on every table, the browser holds only
-- the publishable key, and anything that must not be client-controlled (streak start,
-- age check, versioned saves, account deletion) goes through the functions below.

-- ---------- tables ----------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  streak_start timestamptz not null default now(),
  start_set boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.user_state (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.posts (
  id bigint generated always as identity primary key,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 2000),
  tag text not null check (tag in ('Win', 'Question', 'Reset', 'Tip')),
  created_at timestamptz not null default now(),
  hidden boolean not null default false
);
create index posts_created_idx on public.posts (created_at desc);

create table public.comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  hidden boolean not null default false
);
create index comments_post_idx on public.comments (post_id, created_at);

create table public.votes (
  post_id bigint not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  primary key (post_id, user_id)
);

create table public.reports (
  id bigint generated always as identity primary key,
  post_id bigint references public.posts (id) on delete cascade,
  comment_id bigint references public.comments (id) on delete cascade,
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reason text check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, comment_id) = 1),
  unique (reporter_id, post_id),
  unique (reporter_id, comment_id)
);

-- ---------- privileges ----------

revoke all on public.profiles, public.user_state, public.posts, public.comments, public.votes, public.reports from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (username) on public.profiles to authenticated;
grant select on public.user_state to authenticated;
grant select, delete on public.posts to authenticated;
grant insert (author_id, title, body, tag) on public.posts to authenticated;
grant select, delete on public.comments to authenticated;
grant insert (post_id, author_id, body) on public.comments to authenticated;
grant select, delete on public.votes to authenticated;
grant insert (post_id, user_id) on public.votes to authenticated;
grant insert (post_id, comment_id, reporter_id, reason) on public.reports to authenticated;

-- ---------- row-level security ----------

alter table public.profiles enable row level security;
alter table public.user_state enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.votes enable row level security;
alter table public.reports enable row level security;

create function public.account_old_enough() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select created_at < now() - interval '24 hours' from auth.users where id = auth.uid()), false);
$$;

create policy "profiles readable" on public.profiles for select to authenticated using (true);
create policy "profiles own update" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "state own read" on public.user_state for select to authenticated using (user_id = (select auth.uid()));

create policy "posts read" on public.posts for select to authenticated
  using (not hidden or author_id = (select auth.uid()));
create policy "posts own insert" on public.posts for insert to authenticated with check (author_id = (select auth.uid()));
create policy "posts own delete" on public.posts for delete to authenticated using (author_id = (select auth.uid()));

create policy "comments read" on public.comments for select to authenticated
  using (not hidden or author_id = (select auth.uid()));
create policy "comments own insert" on public.comments for insert to authenticated with check (author_id = (select auth.uid()));
create policy "comments own delete" on public.comments for delete to authenticated using (author_id = (select auth.uid()));

create policy "votes read" on public.votes for select to authenticated using (true);
create policy "votes own insert" on public.votes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "votes own delete" on public.votes for delete to authenticated using (user_id = (select auth.uid()));

create policy "reports own insert" on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and public.account_old_enough());

-- ---------- moderation: 3 reports hide the item ----------

create function public.hide_reported() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.post_id is not null and (select count(*) from public.reports where post_id = new.post_id) >= 3 then
    update public.posts set hidden = true where id = new.post_id;
  end if;
  if new.comment_id is not null and (select count(*) from public.reports where comment_id = new.comment_id) >= 3 then
    update public.comments set hidden = true where id = new.comment_id;
  end if;
  return null;
end $$;

create trigger reports_hide after insert on public.reports for each row execute function public.hide_reported();

-- ---------- functions the app calls ----------

create function public.create_profile(p_username text, p_age int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_age is null or p_age < 18 then raise exception 'under_18'; end if;
  if p_username is null or p_username !~ '^[a-z0-9_]{3,20}$' then raise exception 'bad_username'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'profile_exists'; end if;
  begin
    insert into public.profiles (id, username) values (auth.uid(), p_username);
  exception when unique_violation then
    raise exception 'username_taken';
  end;
  insert into public.user_state (user_id) values (auth.uid());
end $$;

create function public.set_start(p_at timestamptz) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare v timestamptz;
begin
  update public.profiles
     set streak_start = least(now(), greatest(p_at, now() - interval '365 days')), start_set = true
   where id = auth.uid() and not start_set
  returning streak_start into v;
  if v is null then raise exception 'start_already_set'; end if;
  return v;
end $$;

create function public.reset_streak() returns timestamptz
language sql security definer set search_path = '' as $$
  update public.profiles set streak_start = now() where id = auth.uid() returning streak_start;
$$;

create function public.save_state(p_data jsonb, p_expected timestamptz) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare v timestamptz;
begin
  if octet_length(p_data::text) > 1000000 then raise exception 'too_large'; end if;
  update public.user_state
     set data = p_data, updated_at = clock_timestamp()
   where user_id = auth.uid() and updated_at is not distinct from p_expected
  returning updated_at into v;
  return v;
end $$;

create function public.delete_me() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;

-- Feed and leaderboard run as the caller so RLS hides hidden posts/comments.
create function public.get_feed(p_sort text default 'new', p_limit int default 50)
returns table (id bigint, title text, body text, tag text, created_at timestamptz, author text,
               author_days int, votes int, comments int, voted boolean, mine boolean)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.title, p.body, p.tag, p.created_at, pr.username,
         floor(extract(epoch from now() - pr.streak_start) / 86400)::int,
         (select count(*) from public.votes v where v.post_id = p.id)::int,
         (select count(*) from public.comments c where c.post_id = p.id)::int,
         exists (select 1 from public.votes v where v.post_id = p.id and v.user_id = auth.uid()),
         p.author_id = auth.uid()
    from public.posts p join public.profiles pr on pr.id = p.author_id
   order by case when p_sort = 'top' then (select count(*) from public.votes v where v.post_id = p.id) end desc nulls last,
            p.created_at desc
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

create function public.get_leaderboard()
returns table (username text, days int, rank int, me boolean)
language sql stable security invoker set search_path = '' as $$
  with ranked as (
    select username, floor(extract(epoch from now() - streak_start) / 86400)::int as days,
           row_number() over (order by streak_start, created_at)::int as rank,
           id = auth.uid() as me
      from public.profiles
  )
  select username, days, rank, me from ranked where rank <= 50 or me order by rank;
$$;

revoke execute on function public.account_old_enough(), public.hide_reported(), public.create_profile(text, int),
  public.set_start(timestamptz), public.reset_streak(), public.save_state(jsonb, timestamptz), public.delete_me(),
  public.get_feed(text, int), public.get_leaderboard() from public, anon;
grant execute on function public.account_old_enough(), public.create_profile(text, int), public.set_start(timestamptz),
  public.reset_streak(), public.save_state(jsonb, timestamptz), public.delete_me(), public.get_feed(text, int),
  public.get_leaderboard() to authenticated;
