-- Who has earned which achievement (test/achievements.js). What each one is called, looks like and is
-- worth is in that file, which has the same codes. Nobody can change this table from the room.
-- To give someone one by hand, run this in the SQL Editor with their name in small letters:
--   insert into public.achievements (username, code) values ('somebody', 'bug-chaser') on conflict do nothing;
-- To take one back:
--   delete from public.achievements where username = 'somebody' and code = 'bug-chaser';
-- To remove all of this: drop trigger award_bug_chaser on public.desk_notes;
-- drop function public.award_bug_chaser, public.achievements_of; drop table public.achievements;
begin;

create table public.achievements (
  username text not null check (username = lower(username) and char_length(username) between 1 and 20),
  code text not null check (code ~ '^[a-z0-9-]{1,40}$'),
  earned_at timestamptz not null default now(),
  primary key (username, code)
);
alter table public.achievements enable row level security;
revoke all on public.achievements from anon, authenticated;

-- The room reads one person's at a time with this, so nobody can list everyone in the table
create function public.achievements_of(name text) returns table (code text, earned_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.code, a.earned_at from public.achievements a where a.username = lower(name);
$$;
revoke all on function public.achievements_of from public;
grant execute on function public.achievements_of to anon, authenticated;

-- Bug Chaser: earned once the owner gives a suggestion the Bug category on the suggestion desk. It
-- stays earned if the category changes later or the suggestion is deleted.
create function public.award_bug_chaser() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if lower(trim(new.category)) = 'bug' then
    insert into public.achievements (username, code)
    select lower(s.username), 'bug-chaser' from public.suggestions s where s.id = new.suggestion_id
    on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.award_bug_chaser from public, anon, authenticated;
create trigger award_bug_chaser after insert or update of category on public.desk_notes
  for each row execute function public.award_bug_chaser();

-- Bugs that were already marked, and Roy's own, to preview it
insert into public.achievements (username, code)
select distinct lower(s.username), 'bug-chaser' from public.suggestions s
join public.desk_notes n on n.suggestion_id = s.id where lower(trim(n.category)) = 'bug'
on conflict do nothing;
insert into public.achievements (username, code) values ('roytheboy', 'bug-chaser') on conflict do nothing;

commit;
notify pgrst, 'reload schema';
