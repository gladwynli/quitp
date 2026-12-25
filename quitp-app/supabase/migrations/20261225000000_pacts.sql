-- Pacts: up to four people doing the 30 days together. Everyone keeps their own streak; the pact has a count of
-- its own that starts when the second person joins and goes back to day 1 when anyone in it logs a relapse.
-- The browser never touches these tables: it goes through the functions below, which run as the owner.

create table public.pacts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9]{12}$'),            -- the invite link carries this
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,          -- when the count last started: the second person joining, or the latest relapse. Null while one person waits for a friend.
  best_day int not null default 0, -- the highest day the count had reached when it was sent back
  broken_by uuid references public.profiles (id) on delete set null,    -- whose relapse last sent it back to day 1
  broken_at timestamptz,
  broken_day int                   -- the day it was on when that happened
);

create table public.pact_members (
  user_id uuid primary key references public.profiles (id) on delete cascade,   -- one pact per person
  pact_id uuid not null references public.pacts (id) on delete cascade,
  joined_at timestamptz not null default now()
);
create index pact_members_pact_idx on public.pact_members (pact_id);

alter table public.pacts enable row level security;
alter table public.pact_members enable row level security;
revoke all on public.pacts, public.pact_members from anon, authenticated;      -- and no policies: functions only

-- ---------- keeping a pact in step with its people ----------

-- Someone left, or deleted their account. Nobody left: the pact goes. One person left: the count stops until a friend joins.
create function public.pact_member_left() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_left int;
begin
  select count(*) into v_left from public.pact_members where pact_id = old.pact_id;
  if v_left = 0 then
    delete from public.pacts where id = old.pact_id;
  elsif v_left = 1 then
    update public.pacts set started_at = null where id = old.pact_id;
  end if;
  return null;
end $$;

create trigger pact_members_left after delete on public.pact_members
  for each row execute function public.pact_member_left();

-- A relapse (reset_streak moves streak_start forward) sends the person's pact back to day 1 and notes who and when.
-- set_start, the one-time "when did you last watch" at sign-up, also moves streak_start but flips start_set, so it
-- is not counted. Nothing here may stop a relapse from being logged, so any error is swallowed.
create function public.pact_on_relapse() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.pacts p
     set broken_by = new.id,
         broken_at = now(),
         broken_day = floor(extract(epoch from now() - p.started_at) / 86400)::int + 1,
         best_day = greatest(p.best_day, floor(extract(epoch from now() - p.started_at) / 86400)::int + 1),
         started_at = now()
   where p.started_at is not null
     and p.id = (select m.pact_id from public.pact_members m where m.user_id = new.id);
  return null;
exception when others then
  return null;
end $$;

create trigger profiles_pact_relapse after update of streak_start on public.profiles
  for each row when (new.streak_start > old.streak_start and new.start_set = old.start_set)
  execute function public.pact_on_relapse();

-- ---------- functions the app calls ----------

-- Starts a pact with the caller as its first person and returns its invite code. Someone already in a pact gets
-- that pact's code back, so asking twice never makes two.
create function public.pact_create() returns text
language plpgsql security definer set search_path = '' as $$
declare v_code text; v_pact uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'no_profile'; end if;
  select p.code into v_code from public.pact_members m join public.pacts p on p.id = m.pact_id where m.user_id = auth.uid();
  if v_code is not null then return v_code; end if;
  v_code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
  insert into public.pacts (code, created_by) values (v_code, auth.uid()) returning id into v_pact;
  insert into public.pact_members (user_id, pact_id) values (auth.uid(), v_pact);
  return v_code;
end $$;

-- What the page behind an invite link shows, to anyone who has the code: who is asking, their streak, and whether
-- there is still a seat. The person shown is whoever started the pact, or its longest-standing member once they left.
create function public.pact_invite(p_code text)
returns table (username text, streak_start timestamptz, members int, is_full boolean)
language sql stable security definer set search_path = '' as $$
  select pr.username, pr.streak_start,
         (select count(*) from public.pact_members m where m.pact_id = p.id)::int,
         (select count(*) from public.pact_members m where m.pact_id = p.id) >= 4
    from public.pacts p
    join lateral (select m.user_id from public.pact_members m where m.pact_id = p.id
                   order by (m.user_id = p.created_by) desc, m.joined_at limit 1) host on true
    join public.profiles pr on pr.id = host.user_id
   where p.code = lower(p_code);
$$;

-- Takes a seat in the pact behind a code. The count starts when the second person sits down; a third or fourth
-- joins a count already running. Someone holding an invite of their own that nobody took up swaps it for this one.
create function public.pact_join(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_pact uuid; v_mine uuid; v_count int;
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'no_profile'; end if;
  select id into v_pact from public.pacts where code = lower(p_code) for update;
  if v_pact is null then raise exception 'bad_code'; end if;
  select pact_id into v_mine from public.pact_members where user_id = auth.uid();
  if v_mine = v_pact then return; end if;
  if v_mine is not null then
    if (select count(*) from public.pact_members where pact_id = v_mine) > 1 then raise exception 'in_a_pact'; end if;
    delete from public.pacts where id = v_mine;
  end if;
  select count(*) into v_count from public.pact_members where pact_id = v_pact;
  if v_count >= 4 then raise exception 'pact_full'; end if;
  insert into public.pact_members (user_id, pact_id) values (auth.uid(), v_pact);
  if v_count = 1 then update public.pacts set started_at = now() where id = v_pact; end if;
end $$;

create function public.pact_leave() returns void
language sql security definer set search_path = '' as $$
  delete from public.pact_members where user_id = auth.uid();
$$;

-- The caller's pact, or null. People in a pact see each other's username, streak start and the last day they
-- pledged (a day key such as 2026-12-25, taken from their saved pledges); nothing else of anyone's state.
create function public.pact_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'code', p.code,
    'started_at', p.started_at,
    'best_day', p.best_day,
    'broken_at', p.broken_at,
    'broken_day', p.broken_day,
    'broken_by', (select b.username from public.profiles b where b.id = p.broken_by),
    'members', (
      select jsonb_agg(jsonb_build_object(
               'username', pr.username,
               'streak_start', pr.streak_start,
               'me', pr.id = auth.uid(),
               'pledged', case when jsonb_typeof(us.data -> 'pledges') = 'object'
                               then (select max(k) from jsonb_object_keys(us.data -> 'pledges') k) end)
             order by m.joined_at, pr.username)
        from public.pact_members m
        join public.profiles pr on pr.id = m.user_id
        left join public.user_state us on us.user_id = m.user_id
       where m.pact_id = p.id))
    from public.pact_members mine
    join public.pacts p on p.id = mine.pact_id
   where mine.user_id = auth.uid();
$$;

revoke execute on function public.pact_member_left(), public.pact_on_relapse(), public.pact_create(), public.pact_invite(text),
  public.pact_join(text), public.pact_leave(), public.pact_state() from public, anon, authenticated;
grant execute on function public.pact_create(), public.pact_join(text), public.pact_leave(), public.pact_state() to authenticated;
grant execute on function public.pact_invite(text) to anon, authenticated;
