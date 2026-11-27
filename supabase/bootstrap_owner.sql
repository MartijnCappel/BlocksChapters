-- Run ONCE after creating your own user in Supabase → Authentication → Users → "Add user".
-- Use the email  <your-username>@login.blocks-chapters.app  (or your own LOGIN_DOMAIN)
-- and tick "Auto Confirm User". Then replace the values below and run this in the SQL editor.

insert into public.people (user_id, username, name, org, func, app_roles)
select id, 'martijn', 'Martijn', 'ABN AMRO', 'Manager', array['owner']
from auth.users where email = 'martijn@login.blocks-chapters.app';

insert into public.person_details (person_id, join_date)
select id, current_date from public.people where username = 'martijn';
