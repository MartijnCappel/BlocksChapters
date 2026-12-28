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
