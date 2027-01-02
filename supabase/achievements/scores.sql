-- Only for older versions of test/achievements.js, such as those in backups: the newer ones use
-- score_details (details.sql), which has this and more.
--
-- Someone's $goodvideo score, IQ and noon score, with their ranks, for the stats in the achievements
-- box (test/achievements.js). It only reads. The scores are the bot's own, which it copies to
-- bot_data.entries every 5 minutes (commands/supabasesync.js). That table stays closed, and this
-- answers for one person at a time, so nobody can list it from the room.
--
-- roitest2 has its own bot and scores, so it looks there first and then in v4c's, for each score apart.
-- v4c only has its own. The scores and ranks are worked out as the bot does it for $userscore, and a
-- linked name has the scores of the name that it is linked to. A score that someone doesn't have yet is
-- left out.
--
-- To remove it: drop function public.scores_of;
create or replace function public.scores_of(in_room text, name text)
returns table (stat text, score integer, rank bigint)
language sql stable security definer set search_path = '' as $$
  with points as (
    select e.room, e.collection, e.key, case e.collection
      when 'videoscore' then (e.value ->> 'score')::integer
      when 'highnoon' then coalesce((e.value ->> 'wins')::integer, 0) - coalesce((e.value ->> 'losses')::integer, 0)
      -- "lost" is newer than "wrong", so old records don't have it
      else coalesce((e.value ->> 'right')::integer, 0) + coalesce((e.value ->> 'bonus')::integer, 0)
        - coalesce((e.value ->> 'lost')::integer, (e.value ->> 'wrong')::integer, 0)
    end as score
    from bot_data.entries e
    where e.collection in ('videoscore', 'highnoon', 'trivia')
      and e.room = any(case in_room when 'roitest2' then array['roitest2', 'v4c'] when 'v4c' then array['v4c'] end)
  ), mine as (
    select distinct on (p.collection) p.* from points p
    where p.key = coalesce(
      (select l.value ->> 'to' from bot_data.entries l
        where l.room = p.room and l.collection = 'userlinks' and l.key = lower(name)),
      lower(name))
    order by p.collection, p.room = in_room desc
  )
  select case m.collection when 'videoscore' then 'video' when 'highnoon' then 'noon' else 'iq' end, m.score,
    1 + (select count(*) from points o where o.room = m.room and o.collection = m.collection and o.score > m.score)
  from mine m;
$$;
revoke all on function public.scores_of from public;
grant execute on function public.scores_of to anon, authenticated;
notify pgrst, 'reload schema';
