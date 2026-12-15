-- People see the feedback they received, without who gave it
create or replace function public.my_feedback()
returns table (id uuid, score int, comment text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.score, r.comment, r.created_at from peer_ratings r
  where r.person_id = my_person_id() order by r.created_at desc
$$;
revoke execute on function public.my_feedback() from public, anon;
grant execute on function public.my_feedback() to authenticated;
