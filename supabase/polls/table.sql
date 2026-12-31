-- The last 10 closed polls of a room, for Poll History (test/poll-history.js).
--
-- The browsers in the room save each poll once it closes, and the first one to do it wins, so a poll
-- is never in here twice. CyTube doesn't tell this database who someone is, so somebody who sets out
-- to do it could save a poll that never happened. The checks below only keep it small and tidy, and the
-- room shows everything in here as plain text. To take a poll out, run this in the SQL Editor:
--   delete from public.polls where room = 'roitest2' and title = 'the title';
--
-- Each room has its own 10. To let another room save its polls, add it to ROOMS in save_poll, and run
-- that function again with "create or replace".
-- To remove all of this: drop function public.save_poll, public.poll_history; drop table public.polls;

create table public.polls (
  room text not null,
  opened_at bigint not null, -- CyTube's own time for the poll, in ms, which tells polls apart
  opener text not null check (char_length(opener) <= 20),
  title text not null check (char_length(title) <= 500),
  options jsonb not null, -- [{ "text", "votes" }]
  saved_at timestamptz not null default now(),
  primary key (room, opened_at)
);
alter table public.polls enable row level security;
revoke all on public.polls from anon, authenticated;

create function public.poll_history(in_room text)
returns table (opened_at bigint, opener text, title text, options jsonb)
language sql stable security definer set search_path = '' as $$
  select p.opened_at, p.opener, p.title, p.options from public.polls p
  where p.room = lower(in_room) order by p.opened_at desc limit 10;
$$;
revoke all on function public.poll_history from public, anon, authenticated;
grant execute on function public.poll_history to anon;

create function public.save_poll(in_room text, in_opened_at bigint, in_opener text, in_title text, in_options jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  rooms constant text[] := array['roitest2', 'v4c']; -- ROOMS
  keep constant integer := 10;
  clean jsonb;
begin
  if (nullif(current_setting('request.headers', true), '')::json ->> 'origin') is distinct from 'https://cytu.be'
    or in_room is null or not in_room = any(rooms) then
    raise exception 'Only for the room';
  end if;
  if in_opened_at is null or in_opened_at not between 1400000000000 and extract(epoch from now()) * 1000 + 300000 then
    raise exception 'That is not a time a poll was opened';
  end if;
  if jsonb_typeof(in_options) is distinct from 'array' or jsonb_array_length(in_options) not between 1 and 100 then
    raise exception 'Those are not options';
  end if;
  if exists (
    select from jsonb_array_elements(in_options) o
    where jsonb_typeof(o -> 'text') is distinct from 'string' or char_length(o ->> 'text') > 500
      or jsonb_typeof(o -> 'votes') is distinct from 'number' or (o ->> 'votes') !~ '^[0-9]{1,5}$'
  ) then
    raise exception 'Those are not options';
  end if;
  -- Only what is needed, in case there was more
  select jsonb_agg(jsonb_build_object('text', o -> 'text', 'votes', o -> 'votes') order by n) into clean
  from jsonb_array_elements(in_options) with ordinality as t(o, n);

  perform pg_advisory_xact_lock(7203552);
  if exists (select from public.polls p where p.room = in_room and p.opened_at = in_opened_at) then
    return;
  end if;
  -- In case someone floods it
  if (select count(*) from public.polls p where p.room = in_room and p.saved_at > now() - interval '2 minutes') >= 5 then
    raise exception 'Too many polls at once';
  end if;
  insert into public.polls (room, opened_at, opener, title, options)
  values (in_room, in_opened_at, in_opener, in_title, clean);
  delete from public.polls p where p.room = in_room and p.opened_at not in (
    select k.opened_at from public.polls k where k.room = in_room order by k.opened_at desc limit keep
  );
end $$;
revoke all on function public.save_poll from public, anon, authenticated;
grant execute on function public.save_poll to anon;

notify pgrst, 'reload schema';
