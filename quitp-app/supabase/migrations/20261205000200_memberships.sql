-- Memberships: who has paid. One row per user, written only by the Stripe webhook and the
-- billing function (both use the service role). The browser can read its own row and nothing else.

create table public.memberships (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text check (plan in ('year', 'month', 'life')),
  status text not null default 'none',            -- 'none' until paid, then Stripe's own status ('active', 'past_due', 'canceled', …)
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  current_period_end timestamptz,                 -- null for lifetime
  updated_at timestamptz not null default now()
);

alter table public.memberships enable row level security;

revoke all on public.memberships from anon, authenticated;
grant select on public.memberships to authenticated;

create policy "membership own read" on public.memberships for select to authenticated
  using (user_id = (select auth.uid()));
