-- Strategic Roadmap uses the sheet's priority (0-3) and impact (S, M, H or a range such as S/M).
-- Already included in 001_schema.sql for new installs; run this once on databases created before.
-- 1. Strategic Roadmap: priority 0-3 and impact S/M/H as in the sheet
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid = 'public.it_items'::regclass and contype = 'c'
    and (pg_get_constraintdef(oid) like '%priority%' or pg_get_constraintdef(oid) like '%impact%') loop
    execute format('alter table public.it_items drop constraint %I', c.conname);
  end loop;
end $$;
update public.it_items set priority = null where plan = 'roadmap';
alter table public.it_items add constraint it_items_priority_check check (priority is null
  or (plan = 'roadmap' and priority in ('0','1','2','3')) or (plan <> 'roadmap' and priority in ('H','M','L')));
alter table public.it_items add constraint it_items_impact_check check (impact is null
  or (plan = 'roadmap' and impact ~ '^[SMH](/[SMH])*$') or (plan <> 'roadmap' and impact in ('XS','S','M','L','XL')));
