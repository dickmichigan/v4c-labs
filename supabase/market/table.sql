-- The Market's unlocks (test/market.js): who has reached the level of which tier. Once saved here, a tier
-- stays unlocked, also if levels or XP change later and someone ends up below it.
--
-- market_for answers with what someone has unlocked, and first saves the tiers that they have the level
-- for now. It works the level out from what they have earned (achievements_for, in
-- supabase/achievements/room.sql), and never from anything that the page says. So it is the same whoever
-- asks. The levels are as in levelFor in test/achievements.js: 100 XP for level 2, and 50 more for each
-- level after that.
--
-- achievement_xp has the XP of each achievement. IT HAS TO MATCH xp IN LIST in test/achievements.js. For a
-- new or changed one, run this with its code and XP:
--   insert into public.achievement_xp values ('some-code', 50) on conflict (code) do update set xp = excluded.xp;
-- With one missing, the page still opens tiers by the level that it shows. They just aren't saved yet.
--
-- To unlock a tier by hand, with the name in small letters:
--   insert into public.market_unlocks (username, tier) values ('somebody', 'videos') on conflict do nothing;
-- To take it back (it returns if they have the level):
--   delete from public.market_unlocks where username = 'somebody' and tier = 'videos';
-- To remove all of this:
--   drop function public.market_for; drop table public.market_unlocks, public.achievement_xp;

create table if not exists public.achievement_xp (
  code text primary key,
  xp integer not null check (xp >= 0)
);
alter table public.achievement_xp enable row level security; -- with no policies, so it is closed
revoke all on public.achievement_xp from public, anon, authenticated;

create table if not exists public.market_unlocks (
  username text not null check (username = lower(username) and char_length(username) between 1 and 20),
  tier text not null check (tier in ('videos', 'masks', 'cards', 'morshu', 'prestige')),
  unlocked_at timestamptz not null default now(),
  primary key (username, tier)
);
alter table public.market_unlocks enable row level security;
revoke all on public.market_unlocks from public, anon, authenticated;

insert into public.achievement_xp (code, xp) values
  ('bug-chaser', 50),
  ('first-words', 10),
  ('add-videos', 50),
  ('film-enjoyer', 40),
  ('night-owl', 15),
  ('poindexter', 20),
  ('i-voted', 25),
  ('emotional', 75),
  ('regular', 100),
  ('watchable', 75),
  ('holiday-spirit', 50),
  ('quickdraw', 30),
  ('bump-pls', 25),
  ('contributor', 50),
  ('certified-video-adder', 100),
  ('playlist-savior', 150),
  ('lil-skipper', 15),
  ('lil-stinker', 15),
  ('hotstreak', 30),
  ('quality-poster', 50),
  ('join-the-spam', 30),
  ('quotable', 10),
  ('claim-jumper', 20),
  ('gold-digger', 40),
  ('monopolist', 100),
  ('fool', 25),
  ('genius', 25),
  ('galaxy-brain', 100),
  ('bell-curve', 300),
  ('hello-there', 10),
  ('teachers-pet', 25),
  ('bump-beggar', 75),
  ('soak-up', 15),
  ('drink-up', 15),
  ('shiny', 100),
  ('redemption', 40),
  ('correction', 15),
  ('jinx', 60),
  ('contrarian', 15)
on conflict (code) do update set xp = excluded.xp;

create or replace function public.market_for(in_room text, name text)
returns table (tier text, unlocked_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  who text := lower(market_for.name);
  total bigint;
begin
  if in_room is distinct from 'roitest2' or who !~ '^[a-z0-9_-]{1,20}$' then return; end if;

  select coalesce(sum(x.xp), 0) into total
  from public.achievements_for(in_room, who) a join public.achievement_xp x on x.code = a.code;

  insert into public.market_unlocks (username, tier)
  select who, t.tier
  from (values ('videos', 5), ('masks', 10), ('cards', 15), ('morshu', 25), ('prestige', 50)) t (tier, level)
  where total >= (t.level - 1) * 100 + 50 * (t.level - 1) * (t.level - 2) / 2
  on conflict do nothing;

  return query select u.tier, u.unlocked_at from public.market_unlocks u where u.username = who;
end $$;
revoke all on function public.market_for from public;
grant execute on function public.market_for to anon, authenticated;
notify pgrst, 'reload schema';
