-- What viewers send with the suggestion box (test/suggest.js), saved by index.ts. Only the function
-- and the project's owner can read any of it.
-- To remove it: drop function public.claim_suggestion; drop table public.suggestions,
-- public.suggestion_waits; and delete the suggestion-screenshots bucket under Storage.
create table public.suggestions (
  id bigint generated always as identity primary key,
  sent_at timestamptz not null default now(),
  username text not null check (char_length(username) between 1 and 20),
  message text not null check (char_length(message) between 1 and 500),
  screenshot text -- a link to the picture, if there is one
);
alter table public.suggestions enable row level security;
revoke all on public.suggestions from anon, authenticated;
grant select, insert, update, delete on public.suggestions to service_role;

-- Who has to wait: one row for the name and one for a scrambled form of the internet address, which
-- are deleted after the wait
create table public.suggestion_waits (
  who text primary key,
  sent_at timestamptz not null default now()
);
alter table public.suggestion_waits enable row level security;
revoke all on public.suggestion_waits from anon, authenticated;
grant select, insert, update, delete on public.suggestion_waits to service_role;

-- Returns how many seconds are left to wait, or 0 if it can be sent now, and then starts the wait.
-- One at a time, so that sending twice at once doesn't get around it.
create function public.claim_suggestion(names text[]) returns integer
language plpgsql set search_path = '' as $$
declare
  wait constant interval := interval '5 minutes';
  latest timestamptz;
begin
  perform pg_advisory_xact_lock(7203551);
  delete from public.suggestion_waits where sent_at <= now() - wait;
  select max(sent_at) into latest from public.suggestion_waits where who = any(names);
  if latest is not null then
    return greatest(1, ceil(extract(epoch from latest + wait - now())))::integer;
  end if;
  insert into public.suggestion_waits (who) select distinct unnest(names);
  return 0;
end $$;
revoke all on function public.claim_suggestion from public, anon, authenticated;
grant execute on function public.claim_suggestion to service_role;

-- The screenshots. Not public: they only open with the links in the table.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('suggestion-screenshots', 'suggestion-screenshots', false, 1500000, array['image/jpeg']);
