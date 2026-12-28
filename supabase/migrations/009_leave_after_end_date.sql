-- Once someone's end date has passed they no longer work on the account:
-- their blocks and chapters move to history (ending on their end date), a chapter they lead loses its lead,
-- and they are marked as left. Memberships with a passed end date move to history too.
create or replace function public.archive_ended_memberships() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; k int;
begin
  update block_members m set until = least(coalesce(m.until, d.end_date), d.end_date)
    from person_details d where d.person_id = m.person_id and d.end_date < current_date;
  update chapter_members m set until = least(coalesce(m.until, d.end_date), d.end_date)
    from person_details d where d.person_id = m.person_id and d.end_date < current_date;
  update chapters c set lead_id = null
    from person_details d where d.person_id = c.lead_id and d.end_date < current_date;
  update people p set active = false
    from person_details d where d.person_id = p.id and d.end_date < current_date and p.active;
  get diagnostics k = row_count; n := n + k;
  delete from block_members where until < current_date; get diagnostics k = row_count; n := n + k;
  delete from chapter_members where until < current_date; get diagnostics k = row_count; n := n + k;
  return n;
end $$;
revoke execute on function public.archive_ended_memberships() from public, anon;
grant execute on function public.archive_ended_memberships() to authenticated;
