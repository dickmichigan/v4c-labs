-- The suggestion desk (desk/index.html): lets the owner's account, and no other, read the
-- suggestions and keep a status, a category and comments for each. Add the owner under
-- Authentication > Users first, then run all of this in the SQL Editor.
-- To remove it: drop table public.desk_comments, public.desk_notes;
-- drop policy "owner reads" on public.suggestions; revoke select on public.suggestions from
-- authenticated; drop table public.desk_owners; and delete the user under Authentication > Users.
begin;

create table public.desk_owners (
  id uuid primary key references auth.users on delete cascade
);
alter table public.desk_owners enable row level security;
revoke all on public.desk_owners from anon, authenticated;
grant select on public.desk_owners to authenticated;
create policy "own row" on public.desk_owners for select to authenticated using (id = (select auth.uid()));

do $$ begin
  if (select count(*) from auth.users) <> 1 then
    raise exception 'Nothing was changed. There should be exactly 1 user under Authentication > Users, but there are %.', (select count(*) from auth.users);
  end if;
end $$;
insert into public.desk_owners select id from auth.users;

create table public.desk_notes (
  suggestion_id bigint primary key references public.suggestions on delete cascade,
  status text not null default 'Incomplete' check (status in ('Incomplete', 'In Progress', 'Complete', 'Beta', 'Rejected')),
  category text not null default '' check (char_length(category) <= 40)
);
create table public.desk_comments (
  id bigint generated always as identity primary key,
  suggestion_id bigint not null references public.suggestions on delete cascade,
  at timestamptz not null default now(),
  text text not null check (char_length(text) between 1 and 2000)
);
create index on public.desk_comments (suggestion_id);
alter table public.desk_notes enable row level security;
alter table public.desk_comments enable row level security;
revoke all on public.desk_notes, public.desk_comments from anon, authenticated;
grant select, insert, update on public.desk_notes to authenticated;
grant select, insert, delete on public.desk_comments to authenticated;
grant select on public.suggestions to authenticated;

create policy "owner reads" on public.suggestions for select to authenticated
  using (exists (select from public.desk_owners));
create policy "owner only" on public.desk_notes to authenticated
  using (exists (select from public.desk_owners)) with check (exists (select from public.desk_owners));
create policy "owner only" on public.desk_comments to authenticated
  using (exists (select from public.desk_owners)) with check (exists (select from public.desk_owners));

commit;
notify pgrst, 'reload schema';
