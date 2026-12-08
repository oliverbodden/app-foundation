-- Applied to app-foundation-dev on 2026-12-08 (not prod yet).
-- Roots & Routes v1: family, the root/route loop, points and rewards.
-- The encrypted-context tables (devices, keys, context_files) come in a later migration.
-- Every table is scoped to a family and protected by row-level security.

-- ---------------------------------------------------------------------------
-- Private helpers (not exposed through the API)
-- ---------------------------------------------------------------------------
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Family
-- ---------------------------------------------------------------------------
create table public.families (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  created_by  uuid references auth.users on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table public.members (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null references public.families on delete cascade,
  user_id       uuid references auth.users on delete set null,
  role          text not null check (role in ('parent', 'kid', 'pet')),
  species       text check (char_length(species) <= 40),
  display_name  text not null check (char_length(display_name) between 1 and 60),
  birth_date    date,
  avatar_color  text,
  status        text not null default 'active' check (status in ('active', 'removed')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, family_id),
  unique (user_id, family_id),
  check (role = 'pet' or species is null),
  check (role <> 'pet' or user_id is null)
);
create index members_user_idx on public.members (user_id) where user_id is not null;
create index members_family_idx on public.members (family_id);

-- Access helpers. SECURITY DEFINER so policies on members don't recurse.
create or replace function private.is_family_member(fid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.family_id = fid and m.user_id = (select auth.uid()) and m.status = 'active'
  );
$$;

create or replace function private.is_family_parent(fid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.family_id = fid and m.user_id = (select auth.uid())
      and m.status = 'active' and m.role = 'parent'
  );
$$;

grant execute on function private.is_family_member(uuid), private.is_family_parent(uuid) to authenticated;

create table public.family_invites (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references public.families on delete cascade,
  email        text not null check (position('@' in email) > 1),
  role         text not null default 'parent' check (role in ('parent', 'kid')),
  token_hash   text not null unique,
  invited_by   uuid not null,
  expires_at   timestamptz not null default now() + interval '7 days',
  accepted_at  timestamptz,
  revoked_at   timestamptz,
  created_at   timestamptz not null default now(),
  foreign key (invited_by, family_id) references public.members (id, family_id) on delete cascade
);
create index family_invites_family_idx on public.family_invites (family_id);

create table public.consents (
  id              uuid primary key default gen_random_uuid(),
  family_id       uuid not null references public.families on delete cascade,
  source          text not null check (source in ('photos', 'calendar', 'location', 'contacts')),
  subject_member  uuid,
  granted_by      uuid not null,
  scope           jsonb not null default '{}'::jsonb,
  granted_at      timestamptz not null default now(),
  revoked_at      timestamptz,
  foreign key (subject_member, family_id) references public.members (id, family_id) on delete cascade,
  foreign key (granted_by, family_id) references public.members (id, family_id) on delete cascade
);
create unique index consents_one_active
  on public.consents (family_id, source, subject_member) nulls not distinct
  where revoked_at is null;

create table public.member_context (
  id             uuid primary key default gen_random_uuid(),
  family_id      uuid not null references public.families on delete cascade,
  member_id      uuid not null,
  kind           text not null check (kind in ('value', 'priority', 'interest', 'dislike', 'constraint')),
  text           text not null check (char_length(text) between 1 and 500),
  source         text not null check (source in ('onboarding', 'chat', 'photos', 'calendar', 'location', 'context_file')),
  consent_id     uuid references public.consents on delete set null,
  visibility     text not null default 'parents' check (visibility in ('parents', 'family')),
  confidence     real not null default 1 check (confidence between 0 and 1),
  superseded_by  uuid references public.member_context on delete set null,
  created_at     timestamptz not null default now(),
  retired_at     timestamptz,
  foreign key (member_id, family_id) references public.members (id, family_id) on delete cascade
);
create index member_context_active_idx on public.member_context (member_id, kind) where retired_at is null;
create index member_context_family_idx on public.member_context (family_id);

-- ---------------------------------------------------------------------------
-- The loop: plant a root, set a route
-- ---------------------------------------------------------------------------
create table public.activities (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid references public.families on delete cascade,  -- null = built-in
  kind          text not null check (kind in ('root', 'route')),
  title         text not null check (char_length(title) between 1 and 120),
  description   text not null default '',
  duration_min  int check (duration_min > 0),
  cost_level    smallint not null default 0 check (cost_level between 0 and 3),
  min_age       int check (min_age >= 0),
  max_age       int check (max_age >= 0),
  tags          text[] not null default '{}',
  place_name    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  retired_at    timestamptz,
  check (min_age is null or max_age is null or min_age <= max_age)
);
create index activities_family_idx on public.activities (family_id);

create table public.plans (
  id             uuid primary key default gen_random_uuid(),
  family_id      uuid not null references public.families on delete cascade,
  activity_id    uuid not null references public.activities on delete restrict,
  scheduled_for  timestamptz,
  status         text not null default 'planned' check (status in ('planned', 'done', 'skipped')),
  origin         text not null default 'manual' check (origin in ('manual', 'nudge', 'connection_idea')),
  origin_id      uuid,
  note           text,
  created_by     uuid not null,
  completed_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  unique (id, family_id),
  foreign key (created_by, family_id) references public.members (id, family_id) on delete cascade
);
create index plans_feed_idx on public.plans (family_id, scheduled_for desc);

-- A plan may only use a built-in activity or one of the family's own.
create or replace function private.check_plan_activity()
returns trigger language plpgsql set search_path = '' as $$
declare a_family uuid;
begin
  select family_id into a_family from public.activities where id = new.activity_id;
  if a_family is not null and a_family <> new.family_id then
    raise exception 'activity belongs to another family';
  end if;
  return new;
end $$;
create trigger plans_check_activity before insert or update of activity_id, family_id
  on public.plans for each row execute function private.check_plan_activity();

create table public.plan_members (
  plan_id    uuid not null,
  member_id  uuid not null,
  family_id  uuid not null,
  primary key (plan_id, member_id),
  foreign key (plan_id, family_id) references public.plans (id, family_id) on delete cascade,
  foreign key (member_id, family_id) references public.members (id, family_id) on delete cascade
);
create index plan_members_member_idx on public.plan_members (member_id);

create table public.stamps (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null,
  plan_id     uuid not null unique,
  photo_path  text,
  note        text,
  place_name  text,
  stamped_at  timestamptz not null default now(),
  foreign key (plan_id, family_id) references public.plans (id, family_id) on delete cascade
);
create index stamps_family_idx on public.stamps (family_id, stamped_at desc);

-- ---------------------------------------------------------------------------
-- Points & rewards
-- ---------------------------------------------------------------------------
create table public.rewards (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null references public.families on delete cascade,
  created_by    uuid not null,
  title         text not null check (char_length(title) between 1 and 120),
  cost_points   int check (cost_points > 0),
  rule          jsonb,
  rule_version  int not null default 1,
  repeat        text not null default 'once' check (repeat in ('once', 'weekly', 'monthly')),
  for_member    uuid,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  unique (id, family_id),
  check (cost_points is not null or rule is not null),
  foreign key (created_by, family_id) references public.members (id, family_id) on delete cascade,
  foreign key (for_member, family_id) references public.members (id, family_id) on delete cascade
);
create index rewards_family_idx on public.rewards (family_id);

create table public.points_ledger (
  id               uuid primary key default gen_random_uuid(),
  family_id        uuid not null,
  member_id        uuid not null,
  amount           int not null check (amount <> 0),
  kind             text not null check (kind in ('root', 'route')),
  source           text not null check (source in ('stamp', 'quest', 'bonus', 'spend')),
  stamp_id         uuid references public.stamps on delete cascade,
  family_quest_id  uuid,  -- foreign key added with the quests tables
  reward_id        uuid references public.rewards on delete set null,
  created_at       timestamptz not null default now(),
  foreign key (member_id, family_id) references public.members (id, family_id) on delete cascade,
  check (source <> 'stamp' or stamp_id is not null),
  check (source <> 'quest' or family_quest_id is not null),
  check (source <> 'spend' or (reward_id is not null and amount < 0))
);
create unique index points_once_per_stamp on public.points_ledger (member_id, stamp_id) where stamp_id is not null;
create unique index points_once_per_quest on public.points_ledger (member_id, family_quest_id) where family_quest_id is not null;
create index points_member_idx on public.points_ledger (member_id, created_at desc);
create index points_family_idx on public.points_ledger (family_id);

create table public.reward_unlocks (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null,
  reward_id    uuid not null,
  member_id    uuid not null,
  period_key   text not null default 'once',
  unlocked_at  timestamptz not null default now(),
  redeemed_at  timestamptz,
  unique (reward_id, member_id, period_key),
  foreign key (reward_id, family_id) references public.rewards (id, family_id) on delete cascade,
  foreign key (member_id, family_id) references public.members (id, family_id) on delete cascade
);
create index reward_unlocks_family_idx on public.reward_unlocks (family_id);

-- Totals are summed from the ledger, never stored. Runs with the caller's permissions.
create view public.member_points with (security_invoker = true) as
  select family_id, member_id,
         coalesce(sum(amount), 0)::int                                  as total,
         coalesce(sum(amount) filter (where kind = 'root'), 0)::int     as roots,
         coalesce(sum(amount) filter (where kind = 'route'), 0)::int    as routes
  from public.points_ledger
  group by family_id, member_id;

-- When a stamp is added, everyone on the plan (except pets) earns points once.
create or replace function private.award_points_for_stamp()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a_kind text;
begin
  select a.kind into a_kind
  from public.plans p join public.activities a on a.id = p.activity_id
  where p.id = new.plan_id;

  insert into public.points_ledger (family_id, member_id, amount, kind, source, stamp_id)
  select new.family_id, pm.member_id, 10, a_kind, 'stamp', new.id
  from public.plan_members pm
  join public.members m on m.id = pm.member_id
  where pm.plan_id = new.plan_id and m.role <> 'pet'
  on conflict do nothing;

  update public.plans set status = 'done', completed_at = coalesce(completed_at, now())
  where id = new.plan_id;
  return new;
end $$;
create trigger stamps_award_points after insert on public.stamps
  for each row execute function private.award_points_for_stamp();

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger families_updated_at   before update on public.families   for each row execute function private.set_updated_at();
create trigger members_updated_at    before update on public.members    for each row execute function private.set_updated_at();
create trigger activities_updated_at before update on public.activities for each row execute function private.set_updated_at();
create trigger plans_updated_at      before update on public.plans      for each row execute function private.set_updated_at();
create trigger rewards_updated_at    before update on public.rewards    for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Server functions the app calls
-- ---------------------------------------------------------------------------
-- Create a family and add the caller as its first parent.
create or replace function public.create_family(family_name text, my_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare fid uuid;
begin
  if (select auth.uid()) is null then raise exception 'sign in first'; end if;
  insert into public.families (name, created_by) values (family_name, (select auth.uid())) returning id into fid;
  insert into public.members (family_id, user_id, role, display_name)
  values (fid, (select auth.uid()), 'parent', my_name);
  return fid;
end $$;

-- Accept an invite by its token (the app hashes the token from the invite link).
create or replace function public.accept_invite(invite_token text, my_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare inv public.family_invites;
begin
  if (select auth.uid()) is null then raise exception 'sign in first'; end if;
  select * into inv from public.family_invites
  where token_hash = encode(extensions.digest(invite_token, 'sha256'), 'hex')
    and accepted_at is null and revoked_at is null and expires_at > now()
  for update;
  if not found then raise exception 'invite is invalid or expired'; end if;
  if lower(inv.email) <> lower(coalesce((select auth.jwt() ->> 'email'), '')) then
    raise exception 'this invite was sent to a different email';
  end if;
  insert into public.members (family_id, user_id, role, display_name)
  values (inv.family_id, (select auth.uid()), inv.role, my_name)
  on conflict (user_id, family_id) do update set status = 'active';
  update public.family_invites set accepted_at = now() where id = inv.id;
  return inv.family_id;
end $$;

revoke execute on function public.create_family(text, text), public.accept_invite(text, text) from public, anon;
grant execute on function public.create_family(text, text), public.accept_invite(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.families       enable row level security;
alter table public.members        enable row level security;
alter table public.family_invites enable row level security;
alter table public.consents       enable row level security;
alter table public.member_context enable row level security;
alter table public.activities     enable row level security;
alter table public.plans          enable row level security;
alter table public.plan_members   enable row level security;
alter table public.stamps         enable row level security;
alter table public.rewards        enable row level security;
alter table public.points_ledger  enable row level security;
alter table public.reward_unlocks enable row level security;

-- families: members read; parents edit. Created and deleted through server functions only.
create policy "members read"   on public.families for select to authenticated using ((select private.is_family_member(id)));
create policy "parents update" on public.families for update to authenticated using ((select private.is_family_parent(id)));

-- members
create policy "members read"   on public.members for select to authenticated using ((select private.is_family_member(family_id)));
create policy "parents add"    on public.members for insert to authenticated with check ((select private.is_family_parent(family_id)));
create policy "parents update" on public.members for update to authenticated using ((select private.is_family_parent(family_id)));
create policy "parents remove" on public.members for delete to authenticated using ((select private.is_family_parent(family_id)));

-- invites and consents: parents only
create policy "parents manage" on public.family_invites for all to authenticated
  using ((select private.is_family_parent(family_id))) with check ((select private.is_family_parent(family_id)));
create policy "members read"   on public.consents for select to authenticated using ((select private.is_family_member(family_id)));
create policy "parents grant"  on public.consents for insert to authenticated with check ((select private.is_family_parent(family_id)));
create policy "parents revoke" on public.consents for update to authenticated using ((select private.is_family_parent(family_id)));

-- member_context: parents see everything; others only facts marked for the family
create policy "read by visibility" on public.member_context for select to authenticated using (
  (select private.is_family_parent(family_id))
  or (visibility = 'family' and (select private.is_family_member(family_id)))
);
create policy "parents write" on public.member_context for insert to authenticated with check ((select private.is_family_parent(family_id)));
create policy "parents edit"  on public.member_context for update to authenticated using ((select private.is_family_parent(family_id)));

-- activities: built-ins are read-only; families manage their own
create policy "read built-in and own" on public.activities for select to authenticated
  using (family_id is null or (select private.is_family_member(family_id)));
create policy "members add own"  on public.activities for insert to authenticated
  with check (family_id is not null and (select private.is_family_member(family_id)));
create policy "members edit own" on public.activities for update to authenticated
  using (family_id is not null and (select private.is_family_member(family_id)));

-- plans, plan_members, stamps: any family member
create policy "members read"   on public.plans for select to authenticated using ((select private.is_family_member(family_id)));
create policy "members add"    on public.plans for insert to authenticated with check ((select private.is_family_member(family_id)));
create policy "members update" on public.plans for update to authenticated using ((select private.is_family_member(family_id)));
create policy "parents delete" on public.plans for delete to authenticated using ((select private.is_family_parent(family_id)));

create policy "members manage" on public.plan_members for all to authenticated
  using ((select private.is_family_member(family_id))) with check ((select private.is_family_member(family_id)));

create policy "members read"   on public.stamps for select to authenticated using ((select private.is_family_member(family_id)));
create policy "members add"    on public.stamps for insert to authenticated with check ((select private.is_family_member(family_id)));
create policy "members update" on public.stamps for update to authenticated using ((select private.is_family_member(family_id)));
create policy "parents delete" on public.stamps for delete to authenticated using ((select private.is_family_parent(family_id)));

-- rewards: parents manage, everyone in the family can see
create policy "members read"   on public.rewards for select to authenticated using ((select private.is_family_member(family_id)));
create policy "parents manage" on public.rewards for insert to authenticated with check ((select private.is_family_parent(family_id)));
create policy "parents update" on public.rewards for update to authenticated using ((select private.is_family_parent(family_id)));
create policy "parents delete" on public.rewards for delete to authenticated using ((select private.is_family_parent(family_id)));

-- points_ledger: read-only to the app; written only by server functions and triggers
create policy "members read" on public.points_ledger for select to authenticated using ((select private.is_family_member(family_id)));
revoke insert, update, delete on public.points_ledger from anon, authenticated;

-- reward_unlocks: created by the server; parents can only mark one redeemed
create policy "members read"    on public.reward_unlocks for select to authenticated using ((select private.is_family_member(family_id)));
create policy "parents redeem"  on public.reward_unlocks for update to authenticated using ((select private.is_family_parent(family_id)));
revoke insert, update, delete on public.reward_unlocks from anon, authenticated;
grant update (redeemed_at) on public.reward_unlocks to authenticated;

-- Nothing here is for signed-out visitors.
revoke all on public.families, public.members, public.family_invites, public.consents,
  public.member_context, public.activities, public.plans, public.plan_members, public.stamps,
  public.rewards, public.points_ledger, public.reward_unlocks, public.member_points from anon;

-- ---------------------------------------------------------------------------
-- Stamp photos: private bucket, path = <family_id>/<stamp_id>/<file>
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('stamp-photos', 'stamp-photos', false)
on conflict (id) do nothing;

create or replace function private.path_family(object_name text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return (string_to_array(object_name, '/'))[1]::uuid;
exception when others then
  return null;
end $$;
grant execute on function private.path_family(text) to authenticated;

create policy "stamp photos: members read" on storage.objects for select to authenticated
  using (bucket_id = 'stamp-photos' and (select private.is_family_member(private.path_family(name))));
create policy "stamp photos: members upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'stamp-photos' and (select private.is_family_member(private.path_family(name))));
create policy "stamp photos: parents delete" on storage.objects for delete to authenticated
  using (bucket_id = 'stamp-photos' and (select private.is_family_parent(private.path_family(name))));

-- ---------------------------------------------------------------------------
-- A few built-in ideas to start with
-- ---------------------------------------------------------------------------
insert into public.activities (kind, title, description, duration_min, cost_level, min_age, tags) values
  ('root',  'Family pancake breakfast', 'Everyone gets a job: mixing, flipping, toppings.', 60, 1, 3, '{home,food,morning}'),
  ('root',  'One-on-one walk', 'A parent and one kid, phones away, they pick the route.', 30, 0, 3, '{one-on-one,outdoors}'),
  ('root',  'Gratitude jar night', 'Write one thing each person is thankful for and read them aloud.', 20, 0, 4, '{home,values}'),
  ('route', 'Sunrise at the beach', 'Pack cocoa, catch the sunrise, look for shells.', 120, 0, 3, '{outdoors,beach,morning}'),
  ('route', 'Try a new playground', 'Pick a park none of you have been to.', 90, 0, 2, '{outdoors,explore}'),
  ('route', 'Library adventure', 'Everyone picks a book for someone else.', 60, 0, 3, '{learning,indoors}');
