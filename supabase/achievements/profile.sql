-- What opens under someone's level in the achievements box (test/achievements.js): when they joined, how
-- long they have been in the room, how much of that they weren't AFK, how many videos they have added,
-- and their most used emotes. It only
-- reads, and answers for one person at a time, like score_details (details.sql).
--
--   joined        CyTube doesn't tell anyone when an account was made, so this is the first day that a bot
--                 saw them: in v4c from December 10, 2026, when its log begins, or in roitest2
--   room_seconds, active_seconds
--                 counted by the room's bot (commands/roomtimer.js) every 30 seconds since January 1,
--                 2027, in "roomtime" in bot_data: { "bob": { name, first: <ms>, room: 90, active: 60 } }.
--                 v4c's bot counts too. "roomtime_start" has the exact time that each room's began
--   videos        every video they added, in v4c since December 10, 2026: from recovered_adds, below, and
--                 what the bot has counted since, in "videos_added" in bot_data: { "bob": { name, count: 12 } }
--   emotes        up to 10, as [{ "name": "/wew", "uses": 41 }], most used first. The bot's count, as in
--                 $userscore: using one several times within 5 minutes counts once
--
-- In roitest2, v4c's emotes and videos count too. Linked names are one person.
--
-- It takes over from profile_of, which older versions of achievements.js use, and which has no videos.
--
-- To remove it: drop function public.profile_for; drop table public.first_visits; drop table public.recovered_adds;

-- From v4c's log of December 10 to 25, 2026. Filled by hand, and not in this repository
create table if not exists public.first_visits (
  room text not null,
  username text not null check (username = lower(username)),
  day date not null,
  primary key (room, username)
);
alter table public.first_visits enable row level security; -- with no policies, so it is closed
revoke all on public.first_visits from public, anon, authenticated;

-- How many videos each name added before the bot counted them, from the bot's logs. Filled by hand too
create table if not exists public.recovered_adds (
  room text not null,
  username text not null check (username = lower(username)),
  videos integer not null,
  primary key (room, username)
);
alter table public.recovered_adds enable row level security;
revoke all on public.recovered_adds from public, anon, authenticated;

create or replace function public.profile_for(in_room text, name text)
returns table (joined date, room_seconds integer, active_seconds integer, videos integer, emotes jsonb)
language sql stable security definer set search_path = '' as $$
  with rooms as (
    select unnest(case in_room when 'roitest2' then array['roitest2', 'v4c'] when 'v4c' then array['v4c'] end) as room
  ), me as materialized ( -- their main name in each room
    select r.room, coalesce((select l.value ->> 'to' from bot_data.entries l
      where l.room = r.room and l.collection = 'userlinks' and l.key = lower(profile_for.name)), lower(profile_for.name)) as key
    from rooms r
  ), names as ( -- and every name of theirs
    select m.room, m.key from me m
    union
    select l.room, l.key from me m join bot_data.entries l
      on l.room = m.room and l.collection = 'userlinks' and l.value ->> 'to' = m.key
  ), times as (
    select e.room, e.value from me m join bot_data.entries e
      on e.room = m.room and e.collection = 'roomtime' and e.key = m.key
  ), used as (
    select u.key as emote, sum(u.value::integer) as uses
    from me m join bot_data.entries e on e.room = m.room and e.collection = 'useremotes' and e.key = m.key,
      jsonb_each_text(coalesce(e.value -> 'emotes', '{}')) u
    group by u.key order by uses desc, u.key limit 10
  )
  select
    (select min(d.day) from (
      select f.day from public.first_visits f join names n on n.room = f.room and n.key = f.username
      union all
      select (to_timestamp((t.value ->> 'first')::bigint / 1000.0) at time zone 'America/Los_Angeles')::date from times t
    ) d),
    coalesce((select (t.value ->> 'room')::integer from times t where t.room = in_room), 0),
    coalesce((select (t.value ->> 'active')::integer from times t where t.room = in_room), 0),
    (coalesce((select sum(a.videos) from public.recovered_adds a join names n on n.room = a.room and n.key = a.username), 0)
      + coalesce((select sum((e.value ->> 'count')::integer) from names n join bot_data.entries e
        on e.room = n.room and e.collection = 'videos_added' and e.key = n.key), 0))::integer,
    coalesce((select jsonb_agg(jsonb_build_object('name', u.emote, 'uses', u.uses) order by u.uses desc, u.emote) from used u), '[]');
$$;
revoke all on function public.profile_for from public;
grant execute on function public.profile_for to anon, authenticated;
notify pgrst, 'reload schema';
