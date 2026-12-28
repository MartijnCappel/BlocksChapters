-- Performance: only the last change of a day is kept in the log (per person)
create or replace function public.performance_one_per_day() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from performance_log where person_id = new.person_id and logged_on = new.logged_on;
  return new;
end $$;
drop trigger if exists t_perf_one_per_day on public.performance_log;
create trigger t_perf_one_per_day before insert on public.performance_log for each row execute function public.performance_one_per_day();
