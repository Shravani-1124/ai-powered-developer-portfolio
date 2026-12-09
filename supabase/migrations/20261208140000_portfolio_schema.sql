-- Step 1: portfolio tables and row level security.
-- The Next.js app still reads lib/content/data. This file does not seed rows
-- and does not grant the service-role key to any client.

-- Dates stay text because the site stores display values such as "May 2026"
-- and "Present", not calendar dates.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public;

create table public.profiles (
  id text primary key default 'site',
  name text not null,
  role text not null,
  institution text not null,
  headline text not null,
  introduction text[] not null default '{}',
  biography text[] not null default '{}',
  interests text[] not null default '{}',
  portrait jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_singleton check (id = 'site'),
  constraint profiles_portrait_object check (portrait is null or jsonb_typeof(portrait) = 'object')
);

create table public.contact (
  id text primary key default 'site',
  title text not null,
  line text not null,
  note text not null,
  email text not null,
  linkedin_url text,
  github_url text,
  resume_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contact_singleton check (id = 'site'),
  constraint contact_email_present check (length(trim(email)) > 0)
);

create table public.projects (
  id text primary key,
  slug text not null,
  title text not null,
  subtitle text not null,
  short_description text not null,
  overview text[] not null default '{}',
  problem text,
  solution text,
  stack text[] not null default '{}',
  features_label text not null,
  features text[] not null default '{}',
  challenges text[] not null default '{}',
  learnings_label text not null,
  learnings text[] not null default '{}',
  github_url text,
  live_url text,
  docs_url text,
  images jsonb not null default '[]'::jsonb,
  start_date text,
  end_date text,
  card_meta text,
  progress_note text,
  category text not null,
  indicators text[] not null default '{}',
  status text not null default 'draft',
  featured boolean not null default false,
  display_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_slug_unique unique (slug),
  constraint projects_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint projects_status_check check (status in ('draft', 'published')),
  constraint projects_images_array check (jsonb_typeof(images) = 'array')
);

create table public.experience (
  id text primary key,
  organisation text not null,
  role text not null,
  employment_type text,
  start_date text not null,
  end_date text,
  description text,
  responsibilities text[] not null default '{}',
  achievements text[] not null default '{}',
  technologies text[] not null default '{}',
  status text not null default 'draft',
  display_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint experience_status_check check (status in ('draft', 'published'))
);

create table public.education (
  id text primary key,
  institution text not null,
  credential text not null,
  start_date text not null,
  end_date text,
  coursework text[] not null default '{}',
  status text not null default 'draft',
  display_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint education_status_check check (status in ('draft', 'published'))
);

create table public.skill_groups (
  id text primary key,
  label text not null,
  items text[] not null default '{}',
  display_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.achievements (
  id text primary key,
  description text not null,
  status text not null default 'draft',
  display_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint achievements_status_check check (status in ('draft', 'published'))
);

create table public.leadership (
  id text primary key,
  organisation text not null,
  role text not null,
  start_date text not null,
  end_date text,
  summary text,
  contributions text[] not null default '{}',
  status text not null default 'draft',
  display_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leadership_status_check check (status in ('draft', 'published'))
);

create table public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Reads admin_users as the function owner, so policies can call it without
-- re-entering row level security on admin_users.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create index projects_status_order_idx on public.projects (status, display_order);
create index experience_status_order_idx on public.experience (status, display_order);
create index education_order_idx on public.education (display_order);
create index skill_groups_order_idx on public.skill_groups (display_order);
create index achievements_status_order_idx on public.achievements (status, display_order);
create index leadership_status_order_idx on public.leadership (status, display_order);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger contact_set_updated_at
before update on public.contact
for each row execute function public.set_updated_at();

create trigger projects_set_updated_at
before update on public.projects
for each row execute function public.set_updated_at();

create trigger experience_set_updated_at
before update on public.experience
for each row execute function public.set_updated_at();

create trigger education_set_updated_at
before update on public.education
for each row execute function public.set_updated_at();

create trigger skill_groups_set_updated_at
before update on public.skill_groups
for each row execute function public.set_updated_at();

create trigger achievements_set_updated_at
before update on public.achievements
for each row execute function public.set_updated_at();

create trigger leadership_set_updated_at
before update on public.leadership
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.contact enable row level security;
alter table public.projects enable row level security;
alter table public.experience enable row level security;
alter table public.education enable row level security;
alter table public.skill_groups enable row level security;
alter table public.achievements enable row level security;
alter table public.leadership enable row level security;
alter table public.admin_users enable row level security;

-- Profile, contact, and skills have no draft state in the TypeScript models.
create policy profiles_public_read
on public.profiles
for select
to anon, authenticated
using (true);

create policy contact_public_read
on public.contact
for select
to anon, authenticated
using (true);

create policy skill_groups_public_read
on public.skill_groups
for select
to anon, authenticated
using (true);

create policy projects_public_read
on public.projects
for select
to anon, authenticated
using (status = 'published');

create policy experience_public_read
on public.experience
for select
to anon, authenticated
using (status = 'published');

create policy education_public_read
on public.education
for select
to anon, authenticated
using (status = 'published');

create policy achievements_public_read
on public.achievements
for select
to anon, authenticated
using (status = 'published');

create policy leadership_public_read
on public.leadership
for select
to anon, authenticated
using (status = 'published');

-- Admins also see drafts. Kept separate so anonymous queries never call is_admin().
create policy projects_admin_read
on public.projects
for select
to authenticated
using (public.is_admin());

create policy experience_admin_read
on public.experience
for select
to authenticated
using (public.is_admin());

create policy education_admin_read
on public.education
for select
to authenticated
using (public.is_admin());

create policy achievements_admin_read
on public.achievements
for select
to authenticated
using (public.is_admin());

create policy leadership_admin_read
on public.leadership
for select
to authenticated
using (public.is_admin());

create policy profiles_admin_write
on public.profiles
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy contact_admin_write
on public.contact
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy skill_groups_admin_write
on public.skill_groups
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy projects_admin_insert
on public.projects
for insert
to authenticated
with check (public.is_admin());

create policy projects_admin_update
on public.projects
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy projects_admin_delete
on public.projects
for delete
to authenticated
using (public.is_admin());

create policy experience_admin_insert
on public.experience
for insert
to authenticated
with check (public.is_admin());

create policy experience_admin_update
on public.experience
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy experience_admin_delete
on public.experience
for delete
to authenticated
using (public.is_admin());

create policy education_admin_insert
on public.education
for insert
to authenticated
with check (public.is_admin());

create policy education_admin_update
on public.education
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy education_admin_delete
on public.education
for delete
to authenticated
using (public.is_admin());

create policy achievements_admin_insert
on public.achievements
for insert
to authenticated
with check (public.is_admin());

create policy achievements_admin_update
on public.achievements
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy achievements_admin_delete
on public.achievements
for delete
to authenticated
using (public.is_admin());

create policy leadership_admin_insert
on public.leadership
for insert
to authenticated
with check (public.is_admin());

create policy leadership_admin_update
on public.leadership
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy leadership_admin_delete
on public.leadership
for delete
to authenticated
using (public.is_admin());

-- A signed-in person may see only their own admin row. The full list stays hidden.
create policy admin_users_select_own
on public.admin_users
for select
to authenticated
using (user_id = (select auth.uid()));

-- Existing admins can add or remove admins. The first row is inserted by the
-- database owner in the SQL editor, which bypasses row level security.
create policy admin_users_admin_insert
on public.admin_users
for insert
to authenticated
with check (public.is_admin());

create policy admin_users_admin_delete
on public.admin_users
for delete
to authenticated
using (public.is_admin());

revoke all on table public.profiles, public.contact, public.skill_groups from anon, authenticated;
revoke all on table public.projects, public.experience, public.education, public.achievements, public.leadership from anon, authenticated;
revoke all on table public.admin_users from anon, authenticated;

grant select on table public.profiles, public.contact, public.skill_groups to anon, authenticated;
grant select on table public.projects, public.experience, public.education, public.achievements, public.leadership to anon, authenticated;
grant insert, update, delete on table public.profiles, public.contact, public.skill_groups to authenticated;
grant insert, update, delete on table public.projects, public.experience, public.education, public.achievements, public.leadership to authenticated;
grant select, insert, delete on table public.admin_users to authenticated;

-- Database role used later by a server-side seed script. The key itself is not
-- stored in this repository or in frontend code. This role bypasses row level security.
grant select, insert, update, delete on table
  public.profiles,
  public.contact,
  public.projects,
  public.experience,
  public.education,
  public.skill_groups,
  public.achievements,
  public.leadership,
  public.admin_users
to service_role;
