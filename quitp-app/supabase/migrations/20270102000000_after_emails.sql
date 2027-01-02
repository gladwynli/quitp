-- Addresses typed into the "after" page (after.html, the ClickAdilla pop-under): "Not now? Email it to yourself".
-- Only the after-email function (service role) reads or writes this table: row-level security is on and there are no
-- policies, so the browser's key can't see or add a row. Kept to count what the ad brings in and to follow up later.

create table public.after_emails (
  id bigint generated always as identity primary key,
  email text not null check (char_length(email) <= 254),
  source text not null default 'after',   -- ?src= from the ad's address, else "after"
  ip_hash text,                            -- keyed hash of the sender's IP, for the limit of 5 an hour; never the IP itself
  sent boolean not null default false,     -- true once Resend took the email
  created_at timestamptz not null default now()
);
create index after_emails_email_idx on public.after_emails (email, created_at desc);
create index after_emails_ip_idx on public.after_emails (ip_hash, created_at desc);

alter table public.after_emails enable row level security;
revoke all on public.after_emails from anon, authenticated;
