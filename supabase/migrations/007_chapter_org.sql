
-- Chapters belong to ABN AMRO or TCS
alter table public.chapters add column if not exists org text check (org in ('ABN AMRO','TCS'));
