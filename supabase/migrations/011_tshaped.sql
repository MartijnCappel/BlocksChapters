-- 011 · T-shaped profile: fixed topics per category and area, self-rated 1–4, plus learning goals (max 3 active)
alter table public.knowledge add column if not exists area text;
alter table public.knowledge drop constraint if exists knowledge_category_check;
update public.knowledge set category = 'Organization' where category = 'Other';
alter table public.knowledge add constraint knowledge_category_check check (category in ('Functional','Technical','Soft Skills','Organization'));
update public.knowledge set level = 1 where level < 1;
alter table public.knowledge drop constraint if exists knowledge_level_check;
alter table public.knowledge add constraint knowledge_level_check check (level between 1 and 4);
create unique index if not exists knowledge_one_per_topic on public.knowledge (person_id, category, lower(coalesce(area, '')), lower(title));

-- chapter leads still only change the level
create or replace function public.knowledge_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_owner() or old.person_id = my_person_id() then return new; end if;
  new.person_id := old.person_id; new.category := old.category; new.area := old.area; new.tags := old.tags; new.title := old.title;
  new.subtitle := old.subtitle; new.description := old.description; new.develop := old.develop;
  new.development_wish := old.development_wish;
  return new;
end $$;

create table if not exists public.learning_goals (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  category text not null,
  area text,
  topic text not null check (length(trim(topic)) > 0),
  goal text,
  rag text not null default 'Green' check (rag in ('Green','Amber','Red')),
  status text not null default 'Active' check (status in ('Active','Completed','Cancelled')),
  started_on date not null default current_date,
  closed_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists learning_goals_person on public.learning_goals (person_id);
alter table public.learning_goals enable row level security;
drop policy if exists learning_goals_read on public.learning_goals;
create policy learning_goals_read on public.learning_goals for select to authenticated using (can_see_person(person_id));
drop policy if exists learning_goals_insert on public.learning_goals;
create policy learning_goals_insert on public.learning_goals for insert to authenticated with check (person_id = my_person_id() or is_owner());
drop policy if exists learning_goals_update on public.learning_goals;
create policy learning_goals_update on public.learning_goals for update to authenticated
  using (person_id = my_person_id() or is_owner()) with check (person_id = my_person_id() or is_owner());
drop policy if exists learning_goals_delete on public.learning_goals;
create policy learning_goals_delete on public.learning_goals for delete to authenticated using (is_owner());
grant select, insert, update, delete on public.learning_goals to authenticated;

-- at most 3 active learning goals per person; closing a goal stamps the date
create or replace function public.learning_goals_rules() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.person_id := old.person_id; new.created_at := old.created_at; new.updated_at := now();
    if new.status <> 'Active' and old.status = 'Active' then new.closed_on := current_date; end if;
    if new.status = 'Active' then new.closed_on := null; end if;
  end if;
  if new.status = 'Active' and (select count(*) from learning_goals g where g.person_id = new.person_id and g.status = 'Active' and g.id <> new.id) >= 3 then
    raise exception 'You can have at most 3 active learning goals. Complete or cancel one first.';
  end if;
  return new;
end $$;
drop trigger if exists t_learning_goals_rules on public.learning_goals;
create trigger t_learning_goals_rules before insert or update on public.learning_goals for each row execute function public.learning_goals_rules();
