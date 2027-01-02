-- Everything that someone has earned, for the achievements box (test/achievements.js). It takes over from
-- achievements_of (table.sql), which older versions of achievements.js use.
--
-- There are two places to look:
--   public.achievements        Bug Chaser, ones given by hand, and the ones that this gives, below
--   achievements in bot_data   the ones that the room's bot gives (commands/achievements.js), which it
--                              copies here a few seconds after someone earns one
--
-- The bot can only count what happens in its own room. In roitest2, where there isn't much, what someone
-- already has in v4c counts too: their trivia, duels, rival, traps, claims, votes and chatting. The first
-- time that the box asks about them, this saves the achievements that those prove, so that they stay
-- earned and have a date.
-- It works out the same for everyone who asks, so it doesn't matter who does.
--
-- To remove it: drop function public.achievements_for;

create or replace function public.achievements_for(in_room text, name text)
returns table (code text, earned_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  who text := lower(achievements_for.name);
begin
  if in_room is distinct from 'roitest2' or who !~ '^[a-z0-9_-]{1,20}$' then return; end if;

  insert into public.achievements (username, code)
  with links as (
    select l.room, l.key, l.value ->> 'to' as main from bot_data.entries l
    where l.room in ('roitest2', 'v4c') and l.collection = 'userlinks'
  ), games as ( -- the same two places as in details.sql
    select g.room, lower(g.winner) as winner, lower(g.loser) as loser, g.at from public.recovered_games g where g.game = 'duel'
    union all
    select e.room, split_part(e.key, '|', 1), split_part(e.key, '|', 2), to_timestamp((e.value ->> 'last')::bigint / 1000.0)
    from bot_data.entries e where e.room in ('roitest2', 'v4c') and e.collection = 'highnoon_duels'
  ), duels as ( -- with everyone's main name, and that of who this is for
    select g.room, coalesce(w.main, g.winner) as winner, coalesce(l.main, g.loser) as loser, g.at,
      coalesce((select m.main from links m where m.room = g.room and m.key = who), who) as me
    from games g left join links w on w.room = g.room and w.key = g.winner
      left join links l on l.room = g.room and l.key = g.loser
  )
  select who, p.code from (
    select unnest(case s.stat
      when 'iq' then array[
        case when (s.more ->> 'right')::integer > 0 then 'poindexter' end,
        case when s.score <= -5 then 'fool' end,
        case when s.score >= 10 then 'genius' end,
        case when s.score >= 50 then 'galaxy-brain' end,
        case when s.score >= 100 then 'bell-curve' end,
        case when (s.more ->> 'caught')::integer >= 1 then 'tricked' end,
        case when (s.more ->> 'trapped')::integer >= 1 then 'trickster' end,
        case when (s.more ->> 'trapped')::integer >= 10 then 'master-baiter' end]
      when 'noon' then array[
        case when (s.more ->> 'wins')::integer > 0 then 'quickdraw' end,
        case when (s.more ->> 'wins')::integer >= 10 then 'dueliste' end]
      else array[
        -- Whoever claimed a video was the first to add it
        case when (s.more ->> 'claimed')::integer >= 1 then 'add-videos' end,
        case when (s.more ->> 'claimed')::integer >= 1 then 'claim-jumper' end,
        case when (s.more ->> 'claimed')::integer >= 25 then 'gold-digger' end,
        case when (s.more ->> 'claimed')::integer >= 100 then 'monopolist' end,
        case when (s.more -> 'top' ->> 'score')::integer >= 5 then 'okay-video' end,
        case when (s.more -> 'top' ->> 'score')::integer >= 10 then 'cool-video' end,
        case when (s.more -> 'top' ->> 'score')::integer >= 25 then 'great-video' end,
        case when (s.more -> 'top' ->> 'score')::integer >= 50 then 'kino-video' end,
        case when (s.more -> 'top' ->> 'score')::integer >= 100 then 'classic' end]
    end) as code
    from public.score_details(in_room, who) s
    union
    select 'first-words' from bot_data.entries e -- the bot has emotes or words of theirs
    where e.room in ('roitest2', 'v4c') and e.collection = 'useremotes' and e.key = who
    union
    select 'catlike' from bot_data.entries e -- emotes of theirs with "cat" in the name
      cross join lateral jsonb_object_keys(case jsonb_typeof(e.value -> 'emotes')
        when 'object' then e.value -> 'emotes' else '{}' end) k
    where e.room in ('roitest2', 'v4c') and e.collection = 'useremotes' and e.key = who
      and lower(k) like '%cat%' and lower(k) not in ('/2cat', '/madcat')
    having count(distinct lower(k)) >= 15
    union
    select 'shitposter' from bot_data.entries e -- a video that they claimed
    where e.room in ('roitest2', 'v4c') and e.collection = 'videoscore_videos'
      and (e.value ->> 'score')::integer <= -5 and coalesce((select l.main from links l
        where l.room = e.room and l.key = lower(e.value ->> 'firstAddedBy')), lower(e.value ->> 'firstAddedBy')) =
        coalesce((select l.main from links l where l.room = e.room and l.key = who), who)
    union
    select 'critic' from bot_data.entries e -- different videos. The keys are "video|who added it|who voted"
    where e.room in ('roitest2', 'v4c') and e.collection = 'videoscore_votes'
      and lower(substring(e.key from '[^|]+$')) =
        coalesce((select l.main from links l where l.room = e.room and l.key = who), who)
    having count(distinct regexp_replace(e.key, '[|][^|]+[|][^|]+$', '')) >= 50
    union
    select 'redemption' -- they beat their rival in a duel after losing one to them
    from public.score_details(in_room, who) s
      join duels w on w.winner = w.me and w.loser = lower(s.more -> 'rival' ->> 'name')
      join duels l on l.room = w.room and l.winner = w.loser and l.loser = w.me and l.at < w.at
    where s.stat = 'noon'
  ) p
  where p.code is not null
    and not exists (select 1 from public.achievements a where a.username = who and a.code = p.code)
  on conflict do nothing;

  return query
  select f.code, min(f.earned_at) from (
    select a.code, a.earned_at from public.achievements a where a.username = who
    union all
    select k.key, to_timestamp(k.value::bigint / 1000.0)
    from bot_data.entries e, jsonb_each_text(e.value -> 'earned') k
    where e.room = in_room and e.collection = 'achievements' and e.key = coalesce(
      (select l.value ->> 'to' from bot_data.entries l where l.room = in_room and l.collection = 'userlinks' and l.key = who), who)
  ) f group by f.code;
end $$;
revoke all on function public.achievements_for from public;
grant execute on function public.achievements_for to anon, authenticated;
notify pgrst, 'reload schema';
