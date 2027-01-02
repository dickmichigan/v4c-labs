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
  ('first-words', 10),
  ('hello-there', 10),
  ('quotable', 10),
  ('left-behind', 20),
  ('one-hundred', 10),
  ('sleeper', 10),
  ('night-owl', 15),
  ('lil-skipper', 15),
  ('lil-stinker', 15),
  ('soak-up', 15),
  ('drink-up', 15),
  ('contrarian', 15),
  ('cattle', 15),
  ('i-voted', 25),
  ('tricked', 15),
  ('trickster', 20),
  ('master-baiter', 60),
  ('quickdraw', 30),
  ('dueliste', 30),
  ('redemption', 40),
  ('double-feature', 25),
  ('film-enjoyer', 40),
  ('movie-night', 50),
  ('catlike', 15),
  ('he-did-it', 15),
  ('join-the-spam', 30),
  ('jinx', 60),
  ('emotional', 75),
  ('critic', 30),
  ('bug-chaser', 50),
  ('bump-pls', 25),
  ('teachers-pet', 25),
  ('bump-beggar', 75),
  ('hotstreak', 30),
  ('quality-poster', 50),
  ('repost', 40),
  ('watchable', 75),
  ('claim-jumper', 20),
  ('gold-digger', 40),
  ('monopolist', 100),
  ('weekender', 30),
  ('holiday-spirit', 50),
  ('regular', 100),
  ('correction', 15),
  ('add-videos', 50),
  ('contributor', 50),
  ('certified-video-adder', 100),
  ('playlist-savior', 150),
  ('poindexter', 20),
  ('fool', 25),
  ('genius', 25),
  ('galaxy-brain', 100),
  ('bell-curve', 300),
  ('shitposter', 20),
  ('okay-video', 25),
  ('cool-video', 40),
  ('great-video', 80),
  ('kino-video', 160),
  ('classic', 300),
  ('shiny', 100),
  ('dubs', 20),
  ('trips', 60),
  ('quads', 120),
  ('quints', 240)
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
