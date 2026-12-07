-- Saved home plans for the Lot Planner. Each row belongs to one user
-- (guest/anonymous users included) and only that user can see or change it.
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default 'My home' check (char_length(name) between 1 and 120),
  address text,
  center jsonb not null,                      -- {"lat": .., "lng": ..}
  building_ref text,                          -- e.g. "osm:way/123456"
  footprint jsonb not null default '[]'::jsonb, -- house outline [{lat,lng}]
  lot jsonb not null default '[]'::jsonb,       -- traced lot outline [{lat,lng}]
  items jsonb not null default '[]'::jsonb,     -- placed items (shed, pool, ...)
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists projects_user_id_idx on public.projects (user_id);

alter table public.projects enable row level security;

create policy "own projects: select" on public.projects
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "own projects: insert" on public.projects
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own projects: update" on public.projects
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own projects: delete" on public.projects
  for delete to authenticated using ((select auth.uid()) = user_id);

create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();
