-- A monthly member can cancel and keep access to the end of the month they paid for.
-- True from the moment they cancel until the subscription runs out (Stripe then reports it 'canceled').
alter table public.memberships add column cancel_at_period_end boolean not null default false;
