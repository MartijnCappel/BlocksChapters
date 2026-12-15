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
