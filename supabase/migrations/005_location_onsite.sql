-- Work location for everyone (Mumbai, Bangalore, NL or any other place)
alter table public.people add column if not exists location text;

-- Onsite visits of TCS colleagues, kept by TCS managers and owners
create table if not exists public.onsite_visits (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  destination text not null default 'NL',
  start_date date not null,
  end_date date,
  status text not null default 'Proposed'
    check (status in ('Proposed','Approved','VISA','Planned','In progress','Ended','Cancelled')),
  note text,
  created_by uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index if not exists onsite_visits_person on public.onsite_visits (person_id);

-- Every status change is logged, so ended and cancelled visits stay on record
create table if not exists public.onsite_log (
  id bigint generated always as identity primary key,
  visit_id uuid references public.onsite_visits(id) on delete set null,
  person_id uuid not null references public.people(id) on delete cascade,
  status text not null,
  destination text,
  start_date date,
  end_date date,
  note text,
  author_id uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists onsite_log_person on public.onsite_log (person_id);

create or replace function public.can_manage_onsite(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (has_role('owner') or has_role('tcs_manager')) and exists (select 1 from people where id = pid and org = 'TCS')
$$;
grant execute on function public.can_manage_onsite(uuid) to authenticated;

create or replace function public.onsite_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.created_by := coalesce(my_person_id(), new.created_by);
  else new.person_id := old.person_id; new.updated_at := now(); end if;
  return new;
end $$;
drop trigger if exists t_onsite_before on public.onsite_visits;
create trigger t_onsite_before before insert or update on public.onsite_visits for each row execute function public.onsite_before();

create or replace function public.onsite_log_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status
     or new.start_date is distinct from old.start_date or new.end_date is distinct from old.end_date
     or new.destination is distinct from old.destination then
    insert into onsite_log (visit_id, person_id, status, destination, start_date, end_date, note, author_id)
    values (new.id, new.person_id, new.status, new.destination, new.start_date, new.end_date,
            case when tg_op = 'INSERT' then 'Visit added'
                 when new.status is distinct from old.status then 'Status ' || old.status || ' → ' || new.status
                 else 'Dates or destination changed' end, my_person_id());
  end if;
  return null;
end $$;
drop trigger if exists t_onsite_log on public.onsite_visits;
create trigger t_onsite_log after insert or update on public.onsite_visits for each row execute function public.onsite_log_change();

alter table public.onsite_visits enable row level security;
alter table public.onsite_log enable row level security;
grant select, insert, update, delete on public.onsite_visits to authenticated;
grant select on public.onsite_log to authenticated;
grant all on public.onsite_visits, public.onsite_log to service_role;

drop policy if exists onsite_read on public.onsite_visits;
create policy onsite_read on public.onsite_visits for select to authenticated using (can_see_person(person_id));
drop policy if exists onsite_insert on public.onsite_visits;
create policy onsite_insert on public.onsite_visits for insert to authenticated with check (can_manage_onsite(person_id));
drop policy if exists onsite_update on public.onsite_visits;
create policy onsite_update on public.onsite_visits for update to authenticated using (can_manage_onsite(person_id)) with check (can_manage_onsite(person_id));
drop policy if exists onsite_delete on public.onsite_visits;
create policy onsite_delete on public.onsite_visits for delete to authenticated using (is_owner());
drop policy if exists onsitelog_read on public.onsite_log;
create policy onsitelog_read on public.onsite_log for select to authenticated using (can_see_person(person_id));

-- TCS managers set the location of TCS colleagues (and nothing else about them)
drop policy if exists people_update on public.people;
create policy people_update on public.people for update to authenticated
  using (can_manage_people() or user_id = auth.uid() or (has_role('tcs_manager') and org = 'TCS'))
  with check (can_manage_people() or user_id = auth.uid() or (has_role('tcs_manager') and org = 'TCS'));

create or replace function public.people_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;  -- service role / SQL editor
  if not is_owner() then
    new.app_roles := old.app_roles;
    new.user_id := old.user_id;
    new.username := old.username;
  end if;
  if not can_manage_people() then
    new.org := old.org;
    new.func := old.func;
    new.active := old.active;
    -- a person may only clear their own "must change password" flag
    new.must_change_password := old.must_change_password and new.must_change_password;
    -- a TCS manager editing a colleague only sets the location
    if old.user_id is distinct from auth.uid() then
      new.name := old.name;
      new.title := old.title;
      new.must_change_password := old.must_change_password;
    end if;
  end if;
  return new;
end $$;
