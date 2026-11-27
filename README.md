# Blocks & Chapters

Manage the blocks (value delivery) and chapters (expertise) of the value domain, and the ABN AMRO and TCS colleagues in them.
Vite + React front end, Supabase back end. Users log in with a **username and password**. **Row-level security in the database** decides who sees what, so the rules hold even if someone uses the API directly.

## Who sees what

| Information | Who can see it |
|---|---|
| Blocks, chapters, people list (name, job title, organisation, function, blocks, chapters) | Everyone who is logged in |
| Personal details: email, birthday, join date, end date, mood, aspirations, previous blocks/chapters/roles, mood trend | The person themself · the product owner of their block · the lead of their chapter · TCS managers (for TCS colleagues) · owners |
| Performance rating, appraisals, peer feedback | Same group, **except the person themself**. They see an appraisal only once it is marked *shared*. |

Mood, performance and peer feedback are **logs**: every save adds a dated entry with score, note and who logged it. The current score follows the latest entry (database triggers), each log is shown as a graph, and clicking the graph opens the full history. Whoever logged an entry, or an owner, can remove it.

People can edit their own name, **job title**, email, birthday, join date, previous roles, mood log and aspirations. They cannot change their own end date, performance, function, organisation or roles.

### Roles (Users & roles page, owners only)

| Role | Can |
|---|---|
| Owner | Everything: add people, create logins and temporary passwords, give roles. More than one person can be owner. |
| TCS manager | See and manage details of all TCS colleagues |
| Block manager | Edit every block and its team |
| Roadmap manager | Edit roadmap and milestones of every block |
| Capacity manager | Add people, manage chapters and memberships, mark people as left |
| Value Domain Responsibility | Opens the **IT Plan** and **Capacity** tabs (only they and owners can); creates IT Plan items and assigns them to blocks |

## Strategic Roadmap and IT Plan
**IT Plan items** follow the IT Plan sheet:
- Overall topic (`theme`), Item (`title`), General information (`description`), Platform, Priority (H/M/L), and Due date: a date, or a text such as "Unknown/TBD" or "Periodic" (`due_note`).
- Blocks affected, each with a short status as in the sheet (`?`, `Y`, `N`, `C`, `P17/P20`, …; `it_item_blocks.code`). A note such as "No block mapping supplied" is possible too.
- Type (LCM/KLO/Tech debt) and Impact (XS–XL) are optional.
- The IT Plan tab groups items by Overall topic. Status changes go into the item's history.

Blocks have a display order (`blocks.position`), so lists follow the sheets (OP1, OP2A, OP2B, OP3, Core Depths, …). Block managers set it on the block page.

A block page shows **Important milestones**, the **Strategic Roadmap** and the **IT Plan**. Milestones and roadmap items work like IT Plan items (all three are rows in `it_items`, told apart by `plan`): they have a date (date picker), an optional impact, a RAG dot per block (black = finished), dated notes and a history. Block POs, roadmap managers and block managers add milestones and roadmap items. A PO can assign them only to their own block(s). The block cards show a coloured count per status for all three.

IT Plan items are lifecycle management (LCM), keep-the-lights-on (KLO) and technical debt. Each item has an impact (XS–XL) and an optional due date, and is assigned to one or more blocks.
- The **IT Plan tab** shows the RAG status per block, plus a matrix of all items ordered by due date with one RAG dot per block. Overdue items are shown in red. New items are created and assigned there.
- **Strategic Roadmap items** have the fields of the roadmap sheet: Sub-topic (title), Strategic Theme, Outcome, Leading Block, Executive Owner (free text), Priority (MoSCoW: M/S/C/W), Due Date, an overall RAG, and Impacted Teams (the impacted blocks plus free text such as "as applicable"). The leading block is always one of the impacted blocks. Each impacted block also keeps its own RAG, notes and assigned people. Changes to the overall RAG go into the item's history too.
- The **Strategic Roadmap tab** shows the roadmap like the sheet, grouped by Strategic Theme, with filters on theme, priority and block. It is otherwise the same overview as the IT Plan tab: RAG status per block, a matrix of all roadmap items by date, and creating items for one or more blocks. It is visible to Value Domain Responsibility, roadmap managers and owners. A PO keeps the ratings and notes of their own block on the block page.
- On a **block page**, each item has a RAG dot in front of it: green, amber, red, or **black when finished**. Grey means not rated yet. The block's product owner (or a block or roadmap manager) sets the dot and adds **dated notes**. The latest note stays visible until a newer one is added.
- **People from the block can be assigned** to each work item (milestone, roadmap or IT Plan item), per block. The PO (or a block/roadmap manager, or Value Domain Responsibility) assigns them; only members of that block can be chosen (`it_item_assignees`). Assigning and unassigning is added to the item's history. Everyone sees their own work items on their profile.
- **Clicking an item** shows its history: every note and every rating change, with date and author, per block. The database writes the history (`it_item_log`), and nobody can edit it.
- Due dates are red when overdue, amber when due within 3 months, and green when further away.

Product owners can also edit their own block and its team. Chapter leads can also edit their own chapter and its members.

## Setup (about 15 minutes)

1. **Create a Supabase project**, or reuse an existing one. Open the **SQL editor** and run `supabase/migrations/001_schema.sql`.
2. **Authentication → Sign In / Providers → Email**: turn **off** "Allow new users to sign up", so only owners can create logins. You can leave "Confirm email" as is, because logins are created already confirmed.
3. **Create your own login**: Authentication → Users → *Add user* → email `martijn@login.blocks-chapters.app`, choose a password, tick *Auto Confirm User*.
   Then edit and run `supabase/bootstrap_owner.sql` to make yourself owner. Your username is the part before the `@`.
4. **Deploy the user-admin function** with the [Supabase CLI](https://supabase.com/docs/guides/cli):
   ```bash
   supabase login
   supabase link --project-ref <your-project-ref>
   supabase functions deploy admin-users
   supabase secrets set LOGIN_DOMAIN=login.blocks-chapters.app
   ```
5. **Configure the front end**: copy `.env.example` to `.env` and fill in the project URL and anon key (Project settings → API).
6. Run it:
   ```bash
   npm install
   npm run dev
   ```
7. Optional: run `supabase/sample_data.sql` for made-up blocks, chapters and people to try things out.

### Hosting
`npm run build` creates `dist/`, which works on Netlify, Vercel or GitHub Pages (`base: './'` is set).
On Netlify or Vercel, set the `VITE_…` variables in the site settings. Set `VITE_APP_URL` to the public address so invite messages link to the right place.

## Adding someone

1. **Users & roles → Add person**: fill in name, organisation, function, email and join date. The username is suggested from the name.
2. Keep *Create a login with a temporary password* ticked and save.
3. The invite message (link, username, temporary password) **is copied to your clipboard**. Paste it into an email, or use *Open in email*.
4. On first login the person must choose their own password.

Forgotten password: open the person and choose **New temporary password**. A new invite-style message goes on the clipboard.

## How usernames work
Supabase Auth logs in with an email address. The app turns username `jan.jansen` into `jan.jansen@<LOGIN_DOMAIN>` behind the scenes. Nobody needs a mailbox on that domain: no emails are sent, and owners reset passwords. Keep `VITE_LOGIN_DOMAIN` and the `LOGIN_DOMAIN` secret the same.

## Clickable demo
`npm run build:demo` builds one self-contained `dist-demo/index.html` that runs without Supabase. It uses made-up data, demo accounts (password `demo`) and an in-browser stand-in database with the same access rules. Data stays in the browser, and "Reset demo data" starts over.

## Chapter expertise development
A chapter page shows its **expertise development** (focus areas) the same way: RAG dot (black = done), impact, target date, owner, dated notes and history (`chapter_goals`, `chapter_goal_log`). The chapter lead, capacity managers and owners keep them up to date. Chapter cards show a coloured count per status.

## Look and feel
ABN AMRO styling: the logo (`src/assets/abn-amro-logo.png`) sits in the header and on the login screen. Teal `#009286` and yellow `#f3c000` come from the logo; mint `#a1d4ce` and dark teal `#06736a` come from the flat illustration style. The colours are set once at the end of `src/styles.css`. The login illustration is `src/Illustration.jsx`. Status colours (green, amber, red, black, grey) are kept apart from the brand colours so they keep their meaning.

## Project layout
```
supabase/migrations/001_schema.sql   tables, access rules, history triggers, capacity functions
supabase/functions/admin-users/      owner-only: create login, reset password, remove login
supabase/bootstrap_owner.sql         make the first owner
supabase/sample_data.sql             optional sample data
src/lib.js                           Supabase client, constants, permission mirror for the UI
src/pages/                           Login, Blocks, Chapters, People, Person, Capacity, Users & roles
src/demo/                            demo-only: in-browser database, sample data, demo account picker
```
Leaving a block or chapter, deleting a block or chapter, and changing a chapter lead all add an entry to the person's history automatically (database triggers).
