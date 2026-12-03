-- Projects + CDR (site master) for registration calculator / payment search.
-- Safe to re-run.

create table if not exists public.uk_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  active boolean not null default true,
  stamp_duty_percent numeric(8, 4) not null default 7.65,
  gst_percent numeric(8, 4) not null default 18,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.uk_project_sites (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.uk_projects (id) on delete cascade,
  site_no text not null,
  facing text not null default '',
  sqft numeric(14, 2),
  price_per_sqft numeric(14, 2),
  sr_value_per_sqft numeric(14, 2) default 1200,
  amc_per_sqft numeric(14, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, site_no)
);

create index if not exists uk_project_sites_project_idx
  on public.uk_project_sites (project_id);

create index if not exists uk_project_sites_site_no_idx
  on public.uk_project_sites (site_no);

alter table public.uk_projects enable row level security;
alter table public.uk_project_sites enable row level security;

drop policy if exists "uk_projects_select" on public.uk_projects;
create policy "uk_projects_select"
  on public.uk_projects for select to authenticated
  using (public.is_accounts() or public.is_boss());

drop policy if exists "uk_projects_insert" on public.uk_projects;
create policy "uk_projects_insert"
  on public.uk_projects for insert to authenticated
  with check (public.is_boss());

drop policy if exists "uk_projects_update" on public.uk_projects;
create policy "uk_projects_update"
  on public.uk_projects for update to authenticated
  using (public.is_boss())
  with check (public.is_boss());

drop policy if exists "uk_projects_delete" on public.uk_projects;
create policy "uk_projects_delete"
  on public.uk_projects for delete to authenticated
  using (public.is_boss());

drop policy if exists "uk_project_sites_select" on public.uk_project_sites;
create policy "uk_project_sites_select"
  on public.uk_project_sites for select to authenticated
  using (public.is_accounts() or public.is_boss());

drop policy if exists "uk_project_sites_insert" on public.uk_project_sites;
create policy "uk_project_sites_insert"
  on public.uk_project_sites for insert to authenticated
  with check (public.is_boss());

drop policy if exists "uk_project_sites_update" on public.uk_project_sites;
create policy "uk_project_sites_update"
  on public.uk_project_sites for update to authenticated
  using (public.is_boss())
  with check (public.is_boss());

drop policy if exists "uk_project_sites_delete" on public.uk_project_sites;
create policy "uk_project_sites_delete"
  on public.uk_project_sites for delete to authenticated
  using (public.is_boss());

-- Seed UK Square project.
insert into public.uk_projects (name, slug, active, stamp_duty_percent, gst_percent)
values ('UK Square', 'uk-square', true, 7.65, 18)
on conflict (slug) do update
set
  name = excluded.name,
  active = excluded.active,
  stamp_duty_percent = excluded.stamp_duty_percent,
  gst_percent = coalesce(public.uk_projects.gst_percent, excluded.gst_percent),
  updated_at = now();

-- Seed CDR rows from existing bookings (one row per site_no).
insert into public.uk_project_sites (
  project_id,
  site_no,
  facing,
  sqft,
  price_per_sqft,
  sr_value_per_sqft,
  amc_per_sqft
)
select
  p.id,
  b.site_no,
  coalesce(max(b.facing), ''),
  max(b.sqft),
  max(b.price),
  coalesce(max(b.sr_value), 1200),
  null
from public.uk_projects p
join public.uk_square_bookings b
  on true
where p.slug = 'uk-square'
  and coalesce(trim(b.site_no), '') <> ''
group by p.id, b.site_no
on conflict (project_id, site_no) do nothing;
