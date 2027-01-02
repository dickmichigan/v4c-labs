-- What opens under someone's $goodvideo score, IQ and noon score in the achievements box
-- (test/achievements.js): the score and rank, who is right above and below them, and more about each.
-- It only reads. The scores are the bot's own, which it copies to bot_data.entries every 5 minutes
-- (commands/supabasesync.js). That table stays closed, and this answers for one person at a time.
--
-- It takes over from scores_of (scores.sql), which older versions of achievements.js use, and works the
-- scores and ranks out in the same way: roitest2's own bot first and then v4c's, for each score apart,
-- with linked names as one. People with the same score share a rank, and are in order of their names.
--
-- more has, for each stat:
--   video  top: the claimed video with the highest score, as in $userscore, and claimed: how many
--   iq     right, wrong, trapped (who fell for their $emotetrap, +1 IQ each), caught (how often they
--          fell for one), defused ($defuse, -3 IQ each), and saved: whether the bot saves these three yet
--   noon   wins, losses, rival: who beat them the most (the latest, if it's a tie), or null, and
--          known: how many of their losses have a record of who won
--
-- The bot's own records only have totals, without who beat or trapped whom. So those come from
--   recovered_games             old duels and traps, taken from the log of the bot in v4c. Made below. A
--                               trap's winner is who set it, or null from before it was worth IQ
--   highnoon_duels in bot_data  what the bot has saved since it began keeping that, if it has. The keys
--                               are "winner|loser" and the values { "wins": 2, "last": 1798254463629 }
--   emotetraps in bot_data      the same for traps: { "trapped": 2, "caught": 1, "defused": 0 } by name
--
-- To remove it: drop function public.score_details; drop table public.recovered_games;

create table if not exists public.recovered_games (
  id bigint generated always as identity primary key,
  room text not null,
  at timestamptz not null,
  game text not null check (game in ('duel', 'trap')),
  winner text,
  loser text not null
);
alter table public.recovered_games enable row level security; -- with no policies, so it is closed
revoke all on public.recovered_games from public, anon, authenticated;

create or replace function public.score_details(in_room text, name text)
returns table (stat text, score integer, rank bigint, above jsonb, below jsonb, more jsonb)
language sql stable security definer set search_path = '' as $$
  with links as materialized (
    select l.room, l.key, l.value ->> 'to' as main from bot_data.entries l where l.collection = 'userlinks'
  ), points as materialized (
    select e.room, e.collection, e.key, e.value, coalesce(e.value ->> 'name', e.key) as shown, case e.collection
      when 'videoscore' then (e.value ->> 'score')::integer
      when 'highnoon' then coalesce((e.value ->> 'wins')::integer, 0) - coalesce((e.value ->> 'losses')::integer, 0)
      -- "lost" is newer than "wrong", so old records don't have it
      else coalesce((e.value ->> 'right')::integer, 0) + coalesce((e.value ->> 'bonus')::integer, 0)
        - coalesce((e.value ->> 'lost')::integer, (e.value ->> 'wrong')::integer, 0)
    end as score
    from bot_data.entries e
    where e.collection in ('videoscore', 'highnoon', 'trivia')
      and e.room = any(case in_room when 'roitest2' then array['roitest2', 'v4c'] when 'v4c' then array['v4c'] end)
  ), ranked as (
    select p.*, rank() over (partition by p.room, p.collection order by p.score desc) as rank,
      row_number() over (partition by p.room, p.collection order by p.score desc, p.key) as place
    from points p
  ), mine as materialized (
    select distinct on (r.collection) r.* from ranked r
    where r.key = coalesce((select l.main from links l where l.room = r.room and l.key = lower(name)), lower(name))
    order by r.collection, r.room = in_room desc
  ), rated as materialized (
    select e.room, e.key, e.value, (e.value ->> 'score')::integer as score,
      coalesce(l.main, lower(e.value ->> 'firstAddedBy')) as claimer
    from bot_data.entries e left join links l on l.room = e.room and l.key = lower(e.value ->> 'firstAddedBy')
    where e.collection = 'videoscore_videos' and e.value ->> 'firstAddedBy' is not null
      and e.room = (select m.room from mine m where m.collection = 'videoscore')
  ), top as (
    select r.* from rated r join mine m on m.collection = 'videoscore' and r.claimer = m.key
    order by r.score desc, r.key limit 1
  ), duels as (
    select d.room, lower(d.winner) as winner, lower(d.loser) as loser, 1 as wins, d.at from public.recovered_games d
    where d.game = 'duel'
    union all
    select e.room, split_part(e.key, '|', 1), split_part(e.key, '|', 2), (e.value ->> 'wins')::integer,
      to_timestamp((e.value ->> 'last')::bigint / 1000.0)
    from bot_data.entries e where e.collection = 'highnoon_duels'
  ), beaten as (
    select coalesce(w.main, d.winner) as winner, sum(d.wins) as times, max(d.at) as last
    from mine m join duels d on d.room = m.room
      left join links w on w.room = d.room and w.key = d.winner
      left join links l on l.room = d.room and l.key = d.loser
    where m.collection = 'highnoon' and coalesce(l.main, d.loser) = m.key
    group by 1
  ), traps as (
    select g.room, lower(g.winner) as key, 1 as trapped, 0 as caught, 0 as defused
      from public.recovered_games g where g.game = 'trap' and g.winner is not null
    union all
    select g.room, lower(g.loser), 0, 1, 0 from public.recovered_games g where g.game = 'trap'
    union all
    select e.room, e.key, coalesce((e.value ->> 'trapped')::integer, 0), coalesce((e.value ->> 'caught')::integer, 0),
      coalesce((e.value ->> 'defused')::integer, 0) from bot_data.entries e where e.collection = 'emotetraps'
  ), trap as (
    select coalesce(sum(t.trapped), 0) as trapped, coalesce(sum(t.caught), 0) as caught, coalesce(sum(t.defused), 0) as defused
    from mine m join traps t on t.room = m.room left join links l on l.room = t.room and l.key = t.key
    where m.collection = 'trivia' and coalesce(l.main, t.key) = m.key
  )
  select case m.collection when 'videoscore' then 'video' when 'highnoon' then 'noon' else 'iq' end, m.score, m.rank,
    (select jsonb_build_object('name', r.shown, 'score', r.score, 'rank', r.rank) from ranked r
      where r.room = m.room and r.collection = m.collection and r.place = m.place - 1),
    (select jsonb_build_object('name', r.shown, 'score', r.score, 'rank', r.rank) from ranked r
      where r.room = m.room and r.collection = m.collection and r.place = m.place + 1),
    case m.collection
      when 'videoscore' then jsonb_build_object(
        'claimed', (select count(*) from rated r where r.claimer = m.key),
        'top', (select jsonb_build_object('title', t.value ->> 'name', 'score', t.score,
            'rank', 1 + (select count(*) from rated r where r.score > t.score),
            'plays', t.value -> 'plays', 'length', t.value ->> 'length',
            'emote', (select e.key from jsonb_each_text(case jsonb_typeof(t.value -> 'emotes')
                when 'object' then t.value -> 'emotes' else '{}' end) e order by e.value::numeric desc limit 1))
          from top t))
      when 'highnoon' then jsonb_build_object(
        'wins', coalesce((m.value ->> 'wins')::integer, 0), 'losses', coalesce((m.value ->> 'losses')::integer, 0),
        'known', (select coalesce(sum(b.times), 0) from beaten b),
        'rival', (select jsonb_build_object('times', b.times, 'name',
            coalesce((select p.shown from points p where p.room = m.room and p.collection = 'highnoon' and p.key = b.winner), b.winner))
          from beaten b order by b.times desc, b.last desc limit 1))
      else (select jsonb_build_object('right', coalesce((m.value ->> 'right')::integer, 0),
          'wrong', coalesce((m.value ->> 'wrong')::integer, 0),
          'trapped', t.trapped, 'caught', t.caught, 'defused', t.defused,
          'saved', exists (select from bot_data.entries e where e.room = m.room and e.collection = 'emotetraps'))
        from trap t)
    end
  from mine m;
$$;
revoke all on function public.score_details from public;
grant execute on function public.score_details to anon, authenticated;
notify pgrst, 'reload schema';
