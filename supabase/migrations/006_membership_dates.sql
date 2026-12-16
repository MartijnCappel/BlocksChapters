-- Block and chapter memberships get an optional end date; once it has passed, the membership moves to history
alter table public.block_members add column if not exists until date;
alter table public.chapter_members add column if not exists until date;

create or replace function public.block_member_history() returns trigger
language plpgsql security definer set search_path = public as $$
declare bname text;
begin
  select name into bname from blocks where id = old.block_id;
  if bname is not null then
    insert into person_history (person_id, kind, name, role, from_date, to_date)
    values (old.person_id, 'Block', bname, old.role, old.since, coalesce(old.until, current_date));
  end if;
  return old;
end $$;

create or replace function public.chapter_member_history() returns trigger
language plpgsql security definer set search_path = public as $$
declare cname text;
begin
  select name into cname from chapters where id = old.chapter_id;
  if cname is not null then
    insert into person_history (person_id, kind, name, role, from_date, to_date)
    values (old.person_id, 'Chapter', cname, 'Member', old.since, coalesce(old.until, current_date));
  end if;
  return old;
end $$;

-- Chapter memberships can now be edited (start and end date) by whoever manages the chapter
drop policy if exists cm_update on public.chapter_members;
create policy cm_update on public.chapter_members for update to authenticated
  using (can_edit_chapter(chapter_id)) with check (can_edit_chapter(chapter_id));

-- Moves every membership whose end date has passed into the people's history
create or replace function public.archive_ended_memberships() returns int
language plpgsql security definer set search_path = public as $$
declare n int; m int;
begin
  delete from block_members where until < current_date; get diagnostics n = row_count;
  delete from chapter_members where until < current_date; get diagnostics m = row_count;
  return n + m;
end $$;
revoke execute on function public.archive_ended_memberships() from public, anon;
grant execute on function public.archive_ended_memberships() to authenticated;
