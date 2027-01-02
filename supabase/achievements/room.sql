-- Everything that someone has earned, for the achievements box (test/achievements.js). It takes over from
-- achievements_of (table.sql), which older versions of achievements.js use.
--
-- There are two places to look:
--   public.achievements        Bug Chaser, ones given by hand, and the ones that this gives, below
--   achievements in bot_data   the ones that the room's bot gives (commands/achievements.js), which it
--                              copies here a few seconds after someone earns one
--
-- The bot can only count what happens in its own room. In roitest2, where there isn't much, what someone
-- already has in v4c counts too: their trivia, duels, claims and chatting. The first time that the box
-- asks about them, this saves the achievements that those prove, so that they stay earned and have a date.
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
  select who, p.code from (
    select unnest(case s.stat
      when 'iq' then array[
        case when (s.more ->> 'right')::integer > 0 then 'poindexter' end,
        case when s.score <= -5 then 'fool' end,
        case when s.score >= 10 then 'genius' end,
        case when s.score >= 50 then 'galaxy-brain' end,
        case when s.score >= 100 then 'bell-curve' end]
      when 'noon' then array[case when (s.more ->> 'wins')::integer > 0 then 'quickdraw' end]
      else array[
        -- Whoever claimed a video was the first to add it
        case when (s.more ->> 'claimed')::integer >= 1 then 'add-videos' end,
        case when (s.more ->> 'claimed')::integer >= 1 then 'claim-jumper' end,
        case when (s.more ->> 'claimed')::integer >= 25 then 'gold-digger' end,
        case when (s.more ->> 'claimed')::integer >= 100 then 'monopolist' end]
    end) as code
    from public.score_details(in_room, who) s
    union
    select 'first-words' from bot_data.entries e -- the bot has emotes or words of theirs
    where e.room in ('roitest2', 'v4c') and e.collection = 'useremotes' and e.key = who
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
