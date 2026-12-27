-- The real links behind the stand-ins made by index.ts. Only the function can read them.
-- To remove it: drop table public.temp_links;
create table public.temp_links (
  id text primary key,
  links jsonb not null,
  info jsonb,
  started_at timestamptz, -- when it first played, or empty if it hasn't
  expires_at timestamptz not null
);
create index temp_links_expires_at on public.temp_links (expires_at);
alter table public.temp_links enable row level security;
revoke all on public.temp_links from anon, authenticated;
grant select, insert, update, delete on public.temp_links to service_role;
