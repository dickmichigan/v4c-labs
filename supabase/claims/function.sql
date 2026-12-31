-- What the room may read about the playing video, for Claim Flair (test/claim-flair.js): its top emote,
-- who claimed it, its score and rank, and the claimer's score and rank. It only reads. The scores are
-- the bot's own, which it copies to bot_data.entries every 5 minutes (commands/supabasesync.js). That
-- table stays closed, and this answers for one video at a time, so nobody can list it from the room.
--
-- roitest2 has its own bot and scores, so it looks there first and then in v4c's. v4c only has its own.
-- The ranks are worked out as the bot does it for $top5vids and $userscore, and linked names count as one.
--
-- To remove it: drop function public.video_claim;

create function public.video_claim(in_room text, in_key text)
returns table (claimer text, emote text, score integer, rank bigint,
  user_score integer, user_rank bigint, claimed_ago bigint) -- in ms, so that no clock has to match
language sql stable security definer set search_path = '' as $$
  with rated as (
    select e.room, e.key, e.value ->> 'firstAddedBy' as claimer, (e.value ->> 'score')::integer as score,
      e.value -> 'emotes' as emotes
    from bot_data.entries e
    where e.collection = 'videoscore_videos' and e.value ->> 'firstAddedBy' is not null
      and e.room = any(case in_room when 'roitest2' then array['roitest2', 'v4c'] when 'v4c' then array['v4c'] end)
  ), video as (
    select r.* from rated r where r.key = in_key order by r.room = in_room desc limit 1
  ), people as (
    select p.key, (p.value ->> 'score')::integer as score
    from bot_data.entries p join video v on p.room = v.room where p.collection = 'videoscore'
  ), person as (
    select p.score from people p, video v
    where p.key = coalesce(
      (select l.value ->> 'to' from bot_data.entries l
        where l.room = v.room and l.collection = 'userlinks' and l.key = lower(v.claimer)),
      lower(v.claimer))
  )
  select v.claimer,
    (select e.key from jsonb_each_text(case jsonb_typeof(v.emotes) when 'object' then v.emotes else '{}' end) e
      order by e.value::numeric desc limit 1),
    v.score,
    1 + (select count(*) from rated r where r.room = v.room and r.score > v.score),
    (select p.score from person p),
    (select 1 + (select count(*) from people o where o.score > p.score) from person p),
    (select (extract(epoch from now()) * 1000)::bigint - min((t.value ->> 'time')::bigint) from bot_data.entries t
      where t.room = v.room and t.collection = 'videoscore_votes' and starts_with(t.key, v.key || '|'))
  from video v;
$$;
revoke all on function public.video_claim from public, anon, authenticated;
grant execute on function public.video_claim to anon;

notify pgrst, 'reload schema';
