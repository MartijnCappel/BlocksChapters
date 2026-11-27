-- Optional made-up sample data to try the app. These people have no login.
-- Remove later with: delete from it_items; delete from blocks; delete from chapters; delete from people where user_id is null;
with b as (
  insert into blocks (name, purpose, rag, in_control) values
  ('Payments Hub', 'Real-time payments and SEPA processing', 'Green', true),
  ('Customer Onboarding', 'Digital KYC and account opening', 'Amber', true),
  ('Investment Advice', 'Advisory journeys for private banking clients', 'Red', false)
  returning id, name
), p as (
  insert into people (name, org, func) values
  ('Sanne de Vries','ABN AMRO','Product owner'), ('Rahul Mehta','TCS','Engineer'), ('Priya Nair','TCS','Engineer'),
  ('Joost Bakker','ABN AMRO','Engineer'), ('Eva Jansen','ABN AMRO','Product owner'), ('Karthik Iyer','TCS','Engineer'),
  ('Lotte Visser','ABN AMRO','Business developer'), ('Mark Smit','ABN AMRO','Product owner'), ('Vikram Singh','TCS','Engineer'),
  ('Deepa Krishnan','TCS','Chapter lead')
  returning id, name
), c as (
  insert into chapters (name, expertise) values
  ('Backend & Java', 'Java 21, Spring Boot, event-driven design'),
  ('Cloud & DevOps', 'Azure, IaC, observability')
  returning id, name
), bm as (
  insert into block_members (block_id, person_id, role)
  select b.id, p.id, r.role from (values
    ('Payments Hub','Sanne de Vries','Product owner'), ('Payments Hub','Rahul Mehta','Engineer'), ('Payments Hub','Priya Nair','Engineer'), ('Payments Hub','Joost Bakker','Engineer'),
    ('Customer Onboarding','Eva Jansen','Product owner'), ('Customer Onboarding','Karthik Iyer','Engineer'), ('Customer Onboarding','Lotte Visser','Business developer'),
    ('Investment Advice','Mark Smit','Product owner'), ('Investment Advice','Vikram Singh','Engineer'), ('Investment Advice','Lotte Visser','Business developer')
  ) r(block, person, role) join b on b.name = r.block join p on p.name = r.person
  returning 1
), cm as (
  insert into chapter_members (chapter_id, person_id)
  select c.id, p.id from (values ('Backend & Java','Rahul Mehta'), ('Backend & Java','Joost Bakker'), ('Backend & Java','Vikram Singh'),
    ('Cloud & DevOps','Priya Nair'), ('Cloud & DevOps','Karthik Iyer')) r(ch, person)
  join c on c.name = r.ch join p on p.name = r.person
  returning 1
)
insert into person_details (person_id, join_date)
select id, date '2020-01-01' + (random() * 1800)::int from p;

update blocks set position = case name when 'Payments Hub' then 1 when 'Customer Onboarding' then 2 when 'Investment Advice' then 3 else 100 end;
update chapters set lead_id = (select id from people where name = 'Joost Bakker') where name = 'Backend & Java';
update chapters set lead_id = (select id from people where name = 'Deepa Krishnan') where name = 'Cloud & DevOps';

-- IT Plan items, assigned to blocks with a rating per block (null = not rated yet)
with i as (
  insert into it_items (title, type, impact, due_date) values
  ('Upgrade Spring Boot 2 to 3', 'LCM', 'L', date '2027-02-01'),
  ('Java 21 runtime on all services', 'LCM', 'M', date '2027-04-30'),
  ('Out-of-support Angular 12', 'LCM', 'XL', date '2026-12-31'),
  ('Manual portfolio report fixes', 'KLO', 'M', null),
  ('Remove duplicated KYC rules', 'Tech debt', 'S', date '2027-03-01')
  returning id, title
)
insert into it_item_blocks (item_id, block_id, rag)  -- ratings are logged automatically
select i.id, b.id, r.rag from (values
  ('Upgrade Spring Boot 2 to 3','Payments Hub','Amber'), ('Upgrade Spring Boot 2 to 3','Customer Onboarding','Green'),
  ('Java 21 runtime on all services','Payments Hub',null), ('Java 21 runtime on all services','Customer Onboarding',null), ('Java 21 runtime on all services','Investment Advice','Red'),
  ('Out-of-support Angular 12','Investment Advice','Red'), ('Manual portfolio report fixes','Investment Advice','Amber'),
  ('Remove duplicated KYC rules','Customer Onboarding','Green')
) r(item, block, rag) join i on i.title = r.item join blocks b on b.name = r.block;

-- Strategic Roadmap items (plan = 'roadmap') and milestones (plan = 'milestone'), rated per block like IT Plan items
with i as (
  insert into it_items (plan, title, impact, due_date) values
  ('roadmap', 'Request-to-pay pilot', null, date '2027-03-31'),
  ('roadmap', 'Business onboarding flow', null, date '2027-03-31'),
  ('roadmap', 'Robo-advice MVP', null, date '2027-06-30'),
  ('milestone', 'ISO 20022 go-live', 'L', date '2027-01-15'),
  ('milestone', 'New ID verification vendor live', 'M', date '2027-01-31')
  returning id, title
)
insert into it_item_blocks (item_id, block_id, rag)
select i.id, b.id, r.rag from (values
  ('Request-to-pay pilot','Payments Hub','Green'), ('Business onboarding flow','Customer Onboarding','Amber'), ('Robo-advice MVP','Investment Advice','Red'),
  ('ISO 20022 go-live','Payments Hub','Green'), ('New ID verification vendor live','Customer Onboarding','Amber')
) r(item, block, rag) join i on i.title = r.item join blocks b on b.name = r.block;

-- Expertise development per chapter
insert into chapter_goals (chapter_id, title, owner, impact, due_date, rag)
select c.id, g.title, g.owner, g.impact, g.due::date, g.rag from (values
  ('Backend & Java', 'Event sourcing guild sessions', 'Joost Bakker', 'M', '2027-03-31', 'Green'),
  ('Cloud & DevOps', 'Azure certification for all members', 'Deepa Krishnan', 'L', '2027-06-30', 'Amber')
) g(chapter, title, owner, impact, due, rag) join chapters c on c.name = g.chapter;

-- Strategic Roadmap fields: theme, outcome, executive owner, priority (0-3), impact (S/M/H), impacted teams note
update it_items set theme = 'Wealth Products / Regulatory', outcome = 'Faster payments for corporate clients', exec_owner = 'Erno', priority = '1', impact = 'S',
  leading_block_id = (select id from blocks where name = 'Payments Hub') where title = 'Request-to-pay pilot';
update it_items set theme = 'Client Onboarding', outcome = 'Digital onboarding for small business clients', priority = '0', impact = 'M',
  leading_block_id = (select id from blocks where name = 'Customer Onboarding') where title = 'Business onboarding flow';
update it_items set theme = 'Wealth Products / Advice', outcome = 'Robo-advice for private banking clients', priority = '2', impact = 'H', impacted_note = 'Multiple Wealth teams'
  where title = 'Robo-advice MVP';
