-- Blocks & Chapters — database schema with row-level security
-- Run once in the Supabase SQL editor (or with `supabase db push`).
--
-- Visibility model
--   Everyone who is logged in sees: blocks, chapters, and the people directory
--   (name, job title, organisation, function, block/chapter membership).
--   Personal details (birthday, join date, end date, email, mood, aspirations,
--   history, mood log) are visible only to:
--     - the person themself
--     - the product owner of a block the person is in
--     - the chapter lead of a chapter the person is in
--     - a TCS manager, for TCS colleagues
--     - an owner (overarching role)
--   Performance rating and its log, appraisals and peer ratings: the same group except the
--   person themself;
--   the person sees an appraisal only when it is marked shared.
--
-- App roles (people.app_roles)
--   owner            overarching: sees and manages everything, manages logins
--   tcs_manager      sees and manages details of all TCS colleagues
--   block_manager    edits every block and block membership
--   roadmap_manager  edits roadmap and milestones of every block
--   capacity_manager adds people, manages chapters and memberships
--   value_domain     Value Domain Responsibility: IT Plan and Capacity tabs, creates IT Plan items
--
-- IT Plan, Strategic Roadmap and milestones: items with impact XS–XL and a (due) date, assigned to one or
-- more blocks. Each block rates its items Green/Amber/Red, or Black when finished (no rating = grey).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- tables
create table public.people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  username text unique check (username ~ '^[a-z0-9._-]{3,32}$'),
  name text not null check (length(trim(name)) > 0),
  org text not null check (org in ('ABN AMRO','TCS')),
  func text not null default 'Engineer'
    check (func in ('Product owner','Business developer','Engineer','Chapter lead','Manager','Other')),
  title text,                -- own job title, filled in by the person themself (or a manager)
  app_roles text[] not null default '{}'
    check (app_roles <@ array['owner','tcs_manager','block_manager','roadmap_manager','capacity_manager','value_domain']),
  active boolean not null default true,
  must_change_password boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.person_details (
  person_id uuid primary key references public.people(id) on delete cascade,
  email text,
  birthday date,
  join_date date,
  end_date date,
  mood int check (mood between 1 and 5),
  mood_note text,
  aspirations text,
  updated_at timestamptz not null default now()
);

-- Kept apart from person_details so people never see their own rating
create table public.person_assessment (
  person_id uuid primary key references public.people(id) on delete cascade,
  performance int check (performance between 1 and 5),
  performance_note text,
  updated_at timestamptz not null default now()
);

create table public.blocks (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  position int not null default 100,   -- display order (as in the sheets: OP1, OP2A, ...)
  purpose text,
  rag text not null default 'Green' check (rag in ('Green','Amber','Red')),
  in_control boolean not null default true,
  status_note text,
  updated_at timestamptz not null default now()
);

create table public.chapters (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  expertise text,
  lead_id uuid references public.people(id) on delete set null,
  lead_since date,
  updated_at timestamptz not null default now()
);

-- Plan items: IT Plan (plan = 'it': LCM, KLO, tech debt), Strategic Roadmap (plan = 'roadmap')
-- and Important milestones (plan = 'milestone'). All are assigned to blocks, rated per block, and keep dated notes and history.
create table public.it_items (
  id uuid primary key default gen_random_uuid(),
  plan text not null default 'it' check (plan in ('it','roadmap','milestone')),
  title text not null check (length(trim(title)) > 0),
  type text check (type in ('LCM','KLO','Tech debt')),
  impact text,               -- XS-XL; Strategic Roadmap: S, M, H or a range such as S/M
  due_date date,
  description text,
  -- Sheet fields. Strategic Roadmap: sub-topic = title, theme = Strategic Theme.
  -- IT Plan: item = title, theme = Overall topic, description = General information.
  theme text,
  outcome text,              -- roadmap: Outcome
  leading_block_id uuid references public.blocks(id) on delete set null,   -- roadmap: Leading Block
  exec_owner text,           -- roadmap: Executive Owner (free text: may be someone outside the app)
  platform text,             -- IT Plan: Platform
  priority text,             -- roadmap: 0-3; IT Plan: H/M/L
  due_note text,             -- when there is no date: 'Unknown/TBD', 'Periodic', ...
  impacted_note text,        -- extra text next to the impacted/affected blocks, e.g. 'as applicable'
  rag text check (rag in ('Green','Amber','Red','Black')),  -- roadmap: overall status of the item
  created_by uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (plan = 'it' or type is null),
  constraint it_items_priority_check check (priority is null or (plan = 'roadmap' and priority in ('0','1','2','3')) or (plan <> 'roadmap' and priority in ('H','M','L'))),
  constraint it_items_impact_check check (impact is null or (plan = 'roadmap' and impact ~ '^[SMH](/[SMH])*$') or (plan <> 'roadmap' and impact in ('XS','S','M','L','XL')))
);

-- Assignment of an item to a block, with that block's rating
create table public.it_item_blocks (
  item_id uuid not null references public.it_items(id) on delete cascade,
  block_id uuid not null references public.blocks(id) on delete cascade,
  rag text check (rag in ('Green','Amber','Red','Black')),   -- Black = finished
  code text check (length(code) <= 20),   -- short status per block as in the sheet: ?, Y, N, C, P17/P20, ...
  note text,                 -- latest note, kept in step with it_item_log
  noted_at timestamptz,
  rated_by uuid references public.people(id) on delete set null,
  rated_at timestamptz,
  primary key (item_id, block_id)
);

-- History per item per block: every note and every rating change, with date and author
create table public.it_item_log (
  id bigint generated always as identity primary key,
  item_id uuid not null references public.it_items(id) on delete cascade,
  block_id uuid,             -- null = the item's overall status

  kind text not null default 'note' check (kind in ('note','rating','assign','code')),
  rag text check (rag in ('Green','Amber','Red','Black')),
  note text,
  author_id uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (item_id, block_id) references public.it_item_blocks(item_id, block_id) on delete cascade,
  check (kind = 'rating' or length(trim(coalesce(note, ''))) > 0)
);

-- Expertise development of a chapter: shown and kept like Strategic Roadmap items
-- (RAG with black = done, impact, target date, dated notes and history)
-- People from the block assigned to a work item (per item per block)
create table public.it_item_assignees (
  item_id uuid not null,
  block_id uuid not null,
  person_id uuid not null references public.people(id) on delete cascade,
  assigned_by uuid references public.people(id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (item_id, block_id, person_id),
  foreign key (item_id, block_id) references public.it_item_blocks(item_id, block_id) on delete cascade
);

create table public.chapter_goals (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  owner text,
  impact text check (impact in ('XS','S','M','L','XL')),
  due_date date,
  description text,
  rag text check (rag in ('Green','Amber','Red','Black')),
  note text,                 -- latest note, kept in step with chapter_goal_log
  noted_at timestamptz,
  rated_by uuid references public.people(id) on delete set null,
  rated_at timestamptz,
  created_by uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.chapter_goal_log (
  id bigint generated always as identity primary key,
  goal_id uuid not null references public.chapter_goals(id) on delete cascade,
  kind text not null default 'note' check (kind in ('note','rating')),
  rag text check (rag in ('Green','Amber','Red','Black')),
  note text,
  author_id uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind = 'rating' or length(trim(coalesce(note, ''))) > 0)
);

create table public.block_members (
  block_id uuid not null references public.blocks(id) on delete cascade,
  person_id uuid not null references public.people(id) on delete cascade,
  role text not null check (role in ('Product owner','Business developer','Engineer','Other')),
  since date not null default current_date,
  primary key (block_id, person_id, role)
);

create table public.chapter_members (
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  person_id uuid not null references public.people(id) on delete cascade,
  since date not null default current_date,
  primary key (chapter_id, person_id)
);

create table public.person_history (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  kind text not null default 'Block' check (kind in ('Block','Chapter','Other')),
  name text not null,
  role text,
  from_date date,
  to_date date,
  created_at timestamptz not null default now()
);

-- Every mood and performance score is logged; the current value follows the latest entry
create table public.mood_log (
  id bigint generated always as identity primary key,
  person_id uuid not null references public.people(id) on delete cascade,
  logged_on date not null default current_date,
  mood int not null check (mood between 1 and 5),
  note text,
  author_id uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.performance_log (
  id bigint generated always as identity primary key,
  person_id uuid not null references public.people(id) on delete cascade,
  logged_on date not null default current_date,
  performance int not null check (performance between 1 and 5),
  note text,
  author_id uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.appraisals (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  appraisal_date date not null default current_date,
  period text,
  rating text check (rating in ('Below','Developing','Solid','Strong','Outstanding')),
  summary text,
  shared boolean not null default false,
  author_id uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.peer_ratings (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  rater_id uuid not null references public.people(id) on delete cascade,
  score int not null check (score between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  check (person_id <> rater_id)
);

create index on public.block_members (person_id);
create index on public.it_item_blocks (block_id);
create index on public.it_item_log (item_id, block_id);
create index on public.chapter_goals (chapter_id);
create index on public.it_item_assignees (person_id);
create index on public.chapter_goal_log (goal_id);
create index on public.chapter_members (person_id);
create index on public.person_history (person_id);
create index on public.mood_log (person_id);
create index on public.performance_log (person_id);
create index on public.appraisals (person_id);
create index on public.peer_ratings (person_id);

-- ---------------------------------------------------------------- helpers
create or replace function public.my_person_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from people where user_id = auth.uid()
$$;

create or replace function public.has_role(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select r = any(app_roles) from people where user_id = auth.uid()), false)
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select has_role('owner')
$$;

-- Who may see a person's details
create or replace function public.can_see_person(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
       pid = my_person_id()
    or has_role('owner')
    or (has_role('tcs_manager') and exists (select 1 from people where id = pid and org = 'TCS'))
    or exists (select 1 from block_members po
               join block_members m on m.block_id = po.block_id
               where po.person_id = my_person_id() and po.role = 'Product owner' and m.person_id = pid)
    or exists (select 1 from chapters c
               join chapter_members m on m.chapter_id = c.id
               where c.lead_id = my_person_id() and m.person_id = pid)
  )
$$;

-- Who may see and write appraisals and peer feedback about a person (not the person themself)
create or replace function public.can_manage_person(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select can_see_person(pid) and (pid is distinct from my_person_id() or has_role('owner'))
$$;

create or replace function public.can_edit_block(bid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select has_role('owner') or has_role('block_manager') or has_role('roadmap_manager')
    or exists (select 1 from block_members where block_id = bid and person_id = my_person_id() and role = 'Product owner')
$$;

create or replace function public.can_edit_block_team(bid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select has_role('owner') or has_role('block_manager') or has_role('capacity_manager')
    or exists (select 1 from block_members where block_id = bid and person_id = my_person_id() and role = 'Product owner')
$$;

create or replace function public.can_edit_chapter(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select has_role('owner') or has_role('capacity_manager')
    or exists (select 1 from chapters where id = cid and lead_id = my_person_id())
$$;

-- Value Domain Responsibility (or owner): IT Plan and Capacity
create or replace function public.has_vdr() returns boolean
language sql stable security definer set search_path = public as $$
  select has_role('owner') or has_role('value_domain')
$$;

-- Who may add and change Strategic Roadmap items and milestones (plan <> 'it')
create or replace function public.can_plan_roadmap() returns boolean
language sql stable security definer set search_path = public as $$
  select has_vdr() or has_role('roadmap_manager') or has_role('block_manager')
    or exists (select 1 from block_members where person_id = my_person_id() and role = 'Product owner')
$$;
create or replace function public.can_edit_item(iid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select has_vdr() or exists (
    select 1 from it_items i where i.id = iid and i.plan <> 'it' and (
      has_role('roadmap_manager') or has_role('block_manager')
      or exists (select 1 from it_item_blocks a where a.item_id = i.id and can_edit_block(a.block_id))
      or (i.created_by = my_person_id() and not exists (select 1 from it_item_blocks a where a.item_id = i.id))))
$$;
create or replace function public.can_assign_item(iid uuid, bid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select has_vdr() or exists (
    select 1 from it_items i where i.id = iid and i.plan <> 'it'
      and (has_role('roadmap_manager') or has_role('block_manager') or can_edit_block(bid)))
$$;

create or replace function public.can_manage_people() returns boolean
language sql stable security definer set search_path = public as $$
  select has_role('owner') or has_role('capacity_manager')
$$;

-- ---------------------------------------------------------------- guards
create or replace function public.touch() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger t_people_touch before update on public.people for each row execute function public.touch();
create trigger t_details_touch before update on public.person_details for each row execute function public.touch();
create trigger t_assessment_touch before update on public.person_assessment for each row execute function public.touch();
create trigger t_blocks_touch before update on public.blocks for each row execute function public.touch();
create trigger t_chapters_touch before update on public.chapters for each row execute function public.touch();
create trigger t_items_touch before update on public.it_items for each row execute function public.touch();

create or replace function public.it_item_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin new.created_by := coalesce(my_person_id(), new.created_by); return new; end $$;
create trigger t_it_item_author before insert on public.it_items for each row execute function public.it_item_author();

-- Changes to an item's overall RAG are logged too (block_id null)
create or replace function public.it_item_rag_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT' and new.rag is not null) or (tg_op = 'UPDATE' and new.rag is distinct from old.rag) then
    insert into it_item_log (item_id, block_id, kind, rag, author_id) values (new.id, null, 'rating', new.rag, my_person_id());
  end if;
  return null;
end $$;
create trigger t_it_item_rag_log after insert or update on public.it_items for each row execute function public.it_item_rag_log();

-- Blocks only change their own rating; who and when is recorded and every change is logged
create or replace function public.it_rating_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and not has_vdr() then
    new.item_id := old.item_id; new.block_id := old.block_id;
  end if;
  if (tg_op = 'INSERT' and new.rag is not null) or (tg_op = 'UPDATE' and new.rag is distinct from old.rag) then
    new.rated_by := coalesce(my_person_id(), new.rated_by); new.rated_at := now();
  end if;
  return new;
end $$;
create trigger t_it_rating_guard before insert or update on public.it_item_blocks for each row execute function public.it_rating_guard();

create or replace function public.it_rating_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT' and new.rag is not null) or (tg_op = 'UPDATE' and new.rag is distinct from old.rag) then
    insert into it_item_log (item_id, block_id, kind, rag, author_id) values (new.item_id, new.block_id, 'rating', new.rag, new.rated_by);
  end if;
  if tg_op = 'UPDATE' and new.code is distinct from old.code then
    insert into it_item_log (item_id, block_id, kind, rag, note, author_id)
    values (new.item_id, new.block_id, 'code', new.rag, coalesce('Status set to ' || nullif(trim(new.code), ''), 'Status cleared'), my_person_id());
  end if;
  return null;
end $$;
create trigger t_it_rating_log after insert or update on public.it_item_blocks for each row execute function public.it_rating_log();

-- A new note: record author and the rating at that moment, then show it as the latest note
create or replace function public.it_note_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'note' then
    new.author_id := coalesce(my_person_id(), new.author_id);
    select rag into new.rag from it_item_blocks where item_id = new.item_id and block_id = new.block_id;
  end if;
  return new;
end $$;
create trigger t_it_note_before before insert on public.it_item_log for each row execute function public.it_note_before();

create or replace function public.it_note_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'note' then
    update it_item_blocks set note = new.note, noted_at = new.created_at where item_id = new.item_id and block_id = new.block_id;
  end if;
  return null;
end $$;
create trigger t_it_note_after after insert on public.it_item_log for each row execute function public.it_note_after();

-- People may change their own name and job title; only managers change the rest; only owners change roles and logins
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
  end if;
  return new;
end $$;
create trigger t_people_guard before update on public.people for each row execute function public.people_guard();

-- People edit their own details, but not their own end date
create or replace function public.details_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_owner() then return new; end if;
  if new.person_id = my_person_id() then
    if tg_op = 'INSERT' then new.end_date := null; else new.end_date := old.end_date; end if;
  end if;
  return new;
end $$;
create trigger t_details_guard before insert or update on public.person_details for each row execute function public.details_guard();

-- Leaving a block or chapter moves the membership into the person's history
create or replace function public.block_member_history() returns trigger
language plpgsql security definer set search_path = public as $$
declare bname text;
begin
  select name into bname from blocks where id = old.block_id;
  if bname is not null then
    insert into person_history (person_id, kind, name, role, from_date, to_date)
    values (old.person_id, 'Block', bname, old.role, old.since, current_date);
  end if;
  return old;
end $$;
create trigger t_block_member_history after delete on public.block_members for each row execute function public.block_member_history();

create or replace function public.block_delete_history() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into person_history (person_id, kind, name, role, from_date, to_date)
  select person_id, 'Block', old.name, role, since, current_date from block_members where block_id = old.id;
  return old;
end $$;
create trigger t_block_delete_history before delete on public.blocks for each row execute function public.block_delete_history();

create or replace function public.chapter_member_history() returns trigger
language plpgsql security definer set search_path = public as $$
declare cname text;
begin
  select name into cname from chapters where id = old.chapter_id;
  if cname is not null then
    insert into person_history (person_id, kind, name, role, from_date, to_date)
    values (old.person_id, 'Chapter', cname, 'Member', old.since, current_date);
  end if;
  return old;
end $$;
create trigger t_chapter_member_history after delete on public.chapter_members for each row execute function public.chapter_member_history();

create or replace function public.chapter_change_history() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into person_history (person_id, kind, name, role, from_date, to_date)
    select person_id, 'Chapter', old.name, 'Member', since, current_date from chapter_members where chapter_id = old.id;
    if old.lead_id is not null then
      insert into person_history (person_id, kind, name, role, from_date, to_date)
      values (old.lead_id, 'Chapter', old.name, 'Chapter lead', old.lead_since, current_date);
    end if;
    return old;
  end if;
  if new.lead_id is distinct from old.lead_id then
    if old.lead_id is not null then
      insert into person_history (person_id, kind, name, role, from_date, to_date)
      values (old.lead_id, 'Chapter', old.name, 'Chapter lead', old.lead_since, current_date);
    end if;
    new.lead_since := case when new.lead_id is null then null else current_date end;
  end if;
  return new;
end $$;
create trigger t_chapter_change_history before update or delete on public.chapters for each row execute function public.chapter_change_history();

-- Log entries record who made them, and keep the current score in step with the latest entry
create or replace function public.log_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin new.author_id := coalesce(my_person_id(), new.author_id); return new; end $$;
create trigger t_mood_log_author before insert on public.mood_log for each row execute function public.log_author();
create trigger t_perf_log_author before insert on public.performance_log for each row execute function public.log_author();

create or replace function public.mood_log_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid := coalesce(new.person_id, old.person_id); r record;
begin
  select mood, note into r from mood_log where person_id = pid order by logged_on desc, created_at desc, id desc limit 1;
  insert into person_details (person_id, mood, mood_note) values (pid, r.mood, r.note)
    on conflict (person_id) do update set mood = excluded.mood, mood_note = excluded.mood_note;
  return null;
end $$;
create trigger t_mood_log_sync after insert or delete on public.mood_log for each row execute function public.mood_log_sync();

create or replace function public.performance_log_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid := coalesce(new.person_id, old.person_id); r record;
begin
  select performance, note into r from performance_log where person_id = pid order by logged_on desc, created_at desc, id desc limit 1;
  insert into person_assessment (person_id, performance, performance_note) values (pid, r.performance, r.note)
    on conflict (person_id) do update set performance = excluded.performance, performance_note = excluded.performance_note;
  return null;
end $$;
create trigger t_perf_log_sync after insert or delete on public.performance_log for each row execute function public.performance_log_sync();

-- Assigning people: record who assigned, and log it in the item's history
create or replace function public.assignee_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin new.assigned_by := coalesce(my_person_id(), new.assigned_by); return new; end $$;
create trigger t_assignee_before before insert on public.it_item_assignees for each row execute function public.assignee_before();

create or replace function public.assignee_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record := coalesce(new, old); pname text; cur text;
begin
  select name into pname from people where id = r.person_id;
  select rag into cur from it_item_blocks where item_id = r.item_id and block_id = r.block_id;
  if pname is not null and found then  -- skip when the item, block or person itself is being removed
    insert into it_item_log (item_id, block_id, kind, rag, note, author_id)
    values (r.item_id, r.block_id, 'assign', cur, case when tg_op = 'INSERT' then 'Assigned to ' else 'No longer assigned: ' end || pname, my_person_id());
  end if;
  return null;
end $$;
create trigger t_assignee_log after insert or delete on public.it_item_assignees for each row execute function public.assignee_log();

-- Chapter goals: author, rating stamp, history of ratings and notes (same as plan items)
create trigger t_goals_touch before update on public.chapter_goals for each row execute function public.touch();
create or replace function public.goal_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.created_by := coalesce(my_person_id(), new.created_by); end if;
  if tg_op = 'UPDATE' and auth.uid() is not null and not can_manage_people() then new.chapter_id := old.chapter_id; end if;
  if (tg_op = 'INSERT' and new.rag is not null) or (tg_op = 'UPDATE' and new.rag is distinct from old.rag) then
    new.rated_by := coalesce(my_person_id(), new.rated_by); new.rated_at := now();
  end if;
  return new;
end $$;
create trigger t_goal_before before insert or update on public.chapter_goals for each row execute function public.goal_before();
create or replace function public.goal_rating_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT' and new.rag is not null) or (tg_op = 'UPDATE' and new.rag is distinct from old.rag) then
    insert into chapter_goal_log (goal_id, kind, rag, author_id) values (new.id, 'rating', new.rag, new.rated_by);
  end if;
  return null;
end $$;
create trigger t_goal_rating_log after insert or update on public.chapter_goals for each row execute function public.goal_rating_log();
create or replace function public.goal_note_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'note' then
    new.author_id := coalesce(my_person_id(), new.author_id);
    select rag into new.rag from chapter_goals where id = new.goal_id;
  end if;
  return new;
end $$;
create trigger t_goal_note_before before insert on public.chapter_goal_log for each row execute function public.goal_note_before();
create or replace function public.goal_note_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'note' then update chapter_goals set note = new.note, noted_at = new.created_at where id = new.goal_id; end if;
  return null;
end $$;
create trigger t_goal_note_after after insert on public.chapter_goal_log for each row execute function public.goal_note_after();

-- Appraisals record who wrote them
create or replace function public.appraisal_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.author_id := coalesce(my_person_id(), new.author_id);
  else new.author_id := old.author_id; end if;
  return new;
end $$;
create trigger t_appraisal_author before insert or update on public.appraisals for each row execute function public.appraisal_author();

-- ---------------------------------------------------------------- row-level security
alter table public.people enable row level security;
alter table public.person_details enable row level security;
alter table public.person_assessment enable row level security;
alter table public.blocks enable row level security;
alter table public.it_items enable row level security;
alter table public.it_item_blocks enable row level security;
alter table public.it_item_log enable row level security;
alter table public.chapter_goals enable row level security;
alter table public.it_item_assignees enable row level security;
alter table public.chapter_goal_log enable row level security;
alter table public.chapters enable row level security;
alter table public.block_members enable row level security;
alter table public.chapter_members enable row level security;
alter table public.person_history enable row level security;
alter table public.mood_log enable row level security;
alter table public.performance_log enable row level security;
alter table public.appraisals enable row level security;
alter table public.peer_ratings enable row level security;

-- directory
create policy people_read on public.people for select to authenticated using (true);
create policy people_insert on public.people for insert to authenticated with check (can_manage_people());
create policy people_update on public.people for update to authenticated
  using (can_manage_people() or user_id = auth.uid()) with check (can_manage_people() or user_id = auth.uid());
create policy people_delete on public.people for delete to authenticated using (is_owner());

-- personal details
create policy details_read on public.person_details for select to authenticated using (can_see_person(person_id));
create policy details_insert on public.person_details for insert to authenticated
  with check (can_see_person(person_id) or can_manage_people());
create policy details_update on public.person_details for update to authenticated
  using (can_see_person(person_id)) with check (can_see_person(person_id));

create policy assessment_read on public.person_assessment for select to authenticated using (can_manage_person(person_id));
create policy assessment_write on public.person_assessment for all to authenticated
  using (can_manage_person(person_id)) with check (can_manage_person(person_id));

create policy history_read on public.person_history for select to authenticated using (can_see_person(person_id));
create policy history_write on public.person_history for all to authenticated
  using (can_see_person(person_id)) with check (can_see_person(person_id));

create policy moodlog_read on public.mood_log for select to authenticated using (can_see_person(person_id));
create policy moodlog_insert on public.mood_log for insert to authenticated with check (can_see_person(person_id));
create policy moodlog_delete on public.mood_log for delete to authenticated
  using (can_see_person(person_id) and (author_id = my_person_id() or is_owner()));

create policy perflog_read on public.performance_log for select to authenticated using (can_manage_person(person_id));
create policy perflog_insert on public.performance_log for insert to authenticated with check (can_manage_person(person_id));
create policy perflog_delete on public.performance_log for delete to authenticated
  using (can_manage_person(person_id) and (author_id = my_person_id() or is_owner()));

create policy appraisals_read on public.appraisals for select to authenticated
  using (can_manage_person(person_id) or (person_id = my_person_id() and shared));
create policy appraisals_write on public.appraisals for all to authenticated
  using (can_manage_person(person_id)) with check (can_manage_person(person_id));

create policy ratings_read on public.peer_ratings for select to authenticated
  using (can_manage_person(person_id) or rater_id = my_person_id());
create policy ratings_insert on public.peer_ratings for insert to authenticated
  with check (rater_id = my_person_id() and person_id <> my_person_id());
create policy ratings_delete on public.peer_ratings for delete to authenticated
  using (rater_id = my_person_id() or is_owner());

-- blocks and chapters
create policy blocks_read on public.blocks for select to authenticated using (true);
create policy blocks_insert on public.blocks for insert to authenticated with check (has_role('owner') or has_role('block_manager'));
create policy blocks_update on public.blocks for update to authenticated using (can_edit_block(id)) with check (can_edit_block(id));
create policy blocks_delete on public.blocks for delete to authenticated using (has_role('owner') or has_role('block_manager'));

-- IT Plan: everyone reads (blocks see their items); value domain manages; blocks rate their own
create policy items_read on public.it_items for select to authenticated using (true);
create policy items_insert on public.it_items for insert to authenticated
  with check (has_vdr() or (plan <> 'it' and can_plan_roadmap()));
create policy items_update on public.it_items for update to authenticated using (can_edit_item(id)) with check (can_edit_item(id));
create policy items_delete on public.it_items for delete to authenticated using (can_edit_item(id));
create policy itb_read on public.it_item_blocks for select to authenticated using (true);
create policy itb_insert on public.it_item_blocks for insert to authenticated with check (can_assign_item(item_id, block_id));
create policy itb_delete on public.it_item_blocks for delete to authenticated using (can_assign_item(item_id, block_id));
create policy itb_update on public.it_item_blocks for update to authenticated
  using (has_vdr() or can_edit_block(block_id)) with check (has_vdr() or can_edit_block(block_id));
-- notes are added by the block (or value domain); rating entries are written by the trigger; history is never edited
create policy itlog_read on public.it_item_log for select to authenticated using (true);
create policy itlog_insert on public.it_item_log for insert to authenticated
  with check (kind = 'note' and (has_vdr() or can_edit_block(block_id)));

-- Whoever keeps a block's items (PO, block/roadmap manager, value domain) assigns people from that block
create policy asg_read on public.it_item_assignees for select to authenticated using (true);
create policy asg_insert on public.it_item_assignees for insert to authenticated
  with check ((has_vdr() or can_edit_block(block_id))
    and exists (select 1 from block_members m where m.block_id = it_item_assignees.block_id and m.person_id = it_item_assignees.person_id));
create policy asg_delete on public.it_item_assignees for delete to authenticated using (has_vdr() or can_edit_block(block_id));

create policy goals_read on public.chapter_goals for select to authenticated using (true);
create policy goals_write on public.chapter_goals for all to authenticated
  using (can_edit_chapter(chapter_id)) with check (can_edit_chapter(chapter_id));
create policy goallog_read on public.chapter_goal_log for select to authenticated using (true);
create policy goallog_insert on public.chapter_goal_log for insert to authenticated
  with check (kind = 'note' and can_edit_chapter((select chapter_id from chapter_goals where id = goal_id)));

create policy chapters_read on public.chapters for select to authenticated using (true);
create policy chapters_insert on public.chapters for insert to authenticated with check (can_manage_people());
create policy chapters_update on public.chapters for update to authenticated using (can_edit_chapter(id)) with check (can_edit_chapter(id));
create policy chapters_delete on public.chapters for delete to authenticated using (can_manage_people());

create policy bm_read on public.block_members for select to authenticated using (true);
create policy bm_insert on public.block_members for insert to authenticated with check (can_edit_block_team(block_id));
create policy bm_update on public.block_members for update to authenticated using (can_edit_block_team(block_id)) with check (can_edit_block_team(block_id));
create policy bm_delete on public.block_members for delete to authenticated using (can_edit_block_team(block_id));

create policy cm_read on public.chapter_members for select to authenticated using (true);
create policy cm_insert on public.chapter_members for insert to authenticated with check (can_edit_chapter(chapter_id));
create policy cm_delete on public.chapter_members for delete to authenticated using (can_edit_chapter(chapter_id));

-- ---------------------------------------------------------------- capacity (Value Domain Responsibility only)
create or replace function public.capacity_flow(from_date date, to_date date)
returns table (quarter text, inflow int, outflow int)
language sql stable security definer set search_path = public as $$
  with q as (
    select to_char(d, 'YYYY "Q"Q') as quarter, d as qstart
    from generate_series(date_trunc('quarter', from_date)::date, to_date, interval '3 months') d
  )
  select q.quarter,
    (select count(*)::int from person_details pd where date_trunc('quarter', pd.join_date) = q.qstart),
    (select count(*)::int from person_details pd where date_trunc('quarter', pd.end_date) = q.qstart)
  from q where has_vdr() order by q.qstart
$$;

create or replace function public.capacity_upcoming()
returns table (person_id uuid, name text, org text, change text, on_date date)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.org, 'Starts', pd.join_date from people p join person_details pd on pd.person_id = p.id
    where pd.join_date > current_date and has_vdr()
  union all
  select p.id, p.name, p.org, 'Leaves', pd.end_date from people p join person_details pd on pd.person_id = p.id
    where pd.end_date >= current_date and has_vdr()
  order by 5
$$;

-- Current headcount: people who have started and not left (counts only)
create or replace function public.headcount()
returns table (org text, total int)
language sql stable security definer set search_path = public as $$
  select p.org, count(*)::int from people p left join person_details pd on pd.person_id = p.id
  where has_vdr() and p.active
    and (pd.join_date is null or pd.join_date <= current_date)
    and (pd.end_date is null or pd.end_date > current_date)
  group by p.org
$$;

-- Offboarding: end date, memberships to history, inactive — in one step
create or replace function public.mark_left(pid uuid, end_on date default current_date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not can_manage_people() then raise exception 'Only owners and capacity managers can mark people as left'; end if;
  if pid = my_person_id() then raise exception 'You cannot mark yourself as left'; end if;
  insert into person_details (person_id, end_date) values (pid, end_on)
    on conflict (person_id) do update set end_date = coalesce(person_details.end_date, excluded.end_date);
  delete from block_members where person_id = pid;
  delete from chapter_members where person_id = pid;
  update chapters set lead_id = null where lead_id = pid;
  update people set active = false where id = pid;
end $$;

grant execute on function public.mark_left(uuid, date) to authenticated;
grant execute on function public.capacity_flow(date, date), public.capacity_upcoming(), public.headcount(),
  public.my_person_id(), public.has_role(text), public.can_see_person(uuid), public.can_manage_person(uuid),
  public.can_edit_block(uuid), public.can_edit_block_team(uuid), public.can_edit_chapter(uuid), public.can_manage_people(), public.has_vdr(),
  public.can_plan_roadmap(), public.can_edit_item(uuid), public.can_assign_item(uuid, uuid)
  to authenticated;

-- ---------------------------------------------------------------- table privileges
-- Newer Supabase projects no longer grant these by default; row-level security above still decides what each user sees.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
-- The admin-users edge function reads the database as service_role
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
-- People see the feedback they received, without who gave it
create or replace function public.my_feedback()
returns table (id uuid, score int, comment text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.score, r.comment, r.created_at from peer_ratings r
  where r.person_id = my_person_id() order by r.created_at desc
$$;
revoke execute on function public.my_feedback() from public, anon;
grant execute on function public.my_feedback() to authenticated;
-- Employees add appraisals and feedback they received through another channel, with a screenshot
alter table public.appraisals add column if not exists self_added boolean not null default false;
alter table public.appraisals add column if not exists channel text;
alter table public.appraisals add column if not exists attachment text;   -- path in storage bucket 'attachments'

drop policy if exists appraisals_read on public.appraisals;
create policy appraisals_read on public.appraisals for select to authenticated
  using (can_manage_person(person_id) or (person_id = my_person_id() and (shared or self_added)));
drop policy if exists appraisals_self_insert on public.appraisals;
create policy appraisals_self_insert on public.appraisals for insert to authenticated
  with check (person_id = my_person_id() and self_added);
drop policy if exists appraisals_self_delete on public.appraisals;
create policy appraisals_self_delete on public.appraisals for delete to authenticated
  using (person_id = my_person_id() and self_added);

-- Feedback received outside this tool (email, Teams, a review system ...)
create table if not exists public.external_feedback (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  from_name text,
  channel text,
  received_on date not null default current_date,
  score int check (score between 1 and 5),
  comment text,
  attachment text,                -- path in storage bucket 'attachments'
  created_by uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now(),
  check (coalesce(trim(comment), '') <> '' or attachment is not null or score is not null)
);
create index if not exists external_feedback_person on public.external_feedback (person_id);
alter table public.external_feedback enable row level security;
grant select, insert, update, delete on public.external_feedback to authenticated;
grant all on public.external_feedback to service_role;

create or replace function public.external_feedback_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin new.created_by := coalesce(my_person_id(), new.created_by); return new; end $$;
drop trigger if exists t_external_feedback_author on public.external_feedback;
create trigger t_external_feedback_author before insert on public.external_feedback for each row execute function public.external_feedback_author();

drop policy if exists xfb_read on public.external_feedback;
create policy xfb_read on public.external_feedback for select to authenticated
  using (person_id = my_person_id() or can_manage_person(person_id));
drop policy if exists xfb_insert on public.external_feedback;
create policy xfb_insert on public.external_feedback for insert to authenticated
  with check (person_id = my_person_id() or can_manage_person(person_id));
drop policy if exists xfb_delete on public.external_feedback;
create policy xfb_delete on public.external_feedback for delete to authenticated
  using (created_by = my_person_id() or is_owner());

-- Private storage for the screenshots: files live under <person_id>/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 5242880, array['image/png','image/jpeg','image/gif','image/webp','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.attachment_person(path text) returns uuid
language sql immutable as $$
  select case when split_part(path, '/', 1) ~ '^[0-9a-f-]{36}$' then split_part(path, '/', 1)::uuid end
$$;
grant execute on function public.attachment_person(text) to authenticated;

drop policy if exists attachments_read on storage.objects;
create policy attachments_read on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (attachment_person(name) = my_person_id() or can_manage_person(attachment_person(name))));
drop policy if exists attachments_insert on storage.objects;
create policy attachments_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (attachment_person(name) = my_person_id() or can_manage_person(attachment_person(name))));
drop policy if exists attachments_delete on storage.objects;
create policy attachments_delete on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and (attachment_person(name) = my_person_id() or can_manage_person(attachment_person(name))));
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

-- Chapters belong to ABN AMRO or TCS
alter table public.chapters add column if not exists org text check (org in ('ABN AMRO','TCS'));
-- Knowledge per person: category, tags, title / subtitle, level 0-4, description, development point and wish
create table if not exists public.knowledge (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  category text not null default 'Technical' check (category in ('Technical','Functional','Soft Skills','Other')),
  tags text[] not null default '{}',
  title text not null check (length(trim(title)) > 0),
  subtitle text,
  level int not null default 0 check (level between 0 and 4),
  description text,
  develop boolean not null default false,
  development_wish text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists knowledge_person on public.knowledge (person_id);
drop trigger if exists t_knowledge_touch on public.knowledge;
create trigger t_knowledge_touch before update on public.knowledge for each row execute function public.touch();

alter table public.knowledge enable row level security;
grant select, insert, update, delete on public.knowledge to authenticated;
grant all on public.knowledge to service_role;

-- Read: the person and those responsible for them. Write: the person themself, or an owner.
drop policy if exists knowledge_read on public.knowledge;
create policy knowledge_read on public.knowledge for select to authenticated using (can_see_person(person_id));
drop policy if exists knowledge_insert on public.knowledge;
create policy knowledge_insert on public.knowledge for insert to authenticated with check (person_id = my_person_id() or is_owner());
drop policy if exists knowledge_update on public.knowledge;
create policy knowledge_update on public.knowledge for update to authenticated
  using (person_id = my_person_id() or is_owner()) with check (person_id = my_person_id() or is_owner());
drop policy if exists knowledge_delete on public.knowledge;
create policy knowledge_delete on public.knowledge for delete to authenticated using (person_id = my_person_id() or is_owner());

-- Shared pick lists: every tag, title and title/subtitle anyone has used (words only, no people)
create or replace function public.knowledge_vocab()
returns table (kind text, title text, value text)
language sql stable security definer set search_path = public as $$
  select distinct 'tag', null::text, unnest(tags) from knowledge where auth.uid() is not null
  union select distinct 'title', category, title from knowledge where auth.uid() is not null
  union select distinct 'subtitle', title, subtitle from knowledge where subtitle is not null and auth.uid() is not null
$$;
revoke execute on function public.knowledge_vocab() from public, anon;
grant execute on function public.knowledge_vocab() to authenticated;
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
-- Performance: only the last change of a day is kept in the log (per person)
create or replace function public.performance_one_per_day() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from performance_log where person_id = new.person_id and logged_on = new.logged_on;
  return new;
end $$;
drop trigger if exists t_perf_one_per_day on public.performance_log;
create trigger t_perf_one_per_day before insert on public.performance_log for each row execute function public.performance_one_per_day();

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
