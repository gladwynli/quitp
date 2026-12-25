-- Yearly ($39.99 a year) replaces Lifetime on the paywall. A membership can now be 'year'.
-- 'life' stays allowed: the people who bought Lifetime keep it.
alter table public.memberships drop constraint memberships_plan_check;
alter table public.memberships add constraint memberships_plan_check check (plan in ('month', 'year', 'life'));
