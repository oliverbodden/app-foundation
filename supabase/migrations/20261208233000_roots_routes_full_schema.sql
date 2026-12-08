-- Applied to app-foundation-dev on 2026-12-08 (not prod yet).
-- Roots & Routes: give every journey screen a home in the database.
-- Closes the gaps from the schema review (2026-12-08) and adds the "later" tables
-- (quests, suggestions and roots to plant, insights, nudges).
--
-- Product assumptions baked in here (Oliver can override; see decisions.md):
--   A1. Points go once to the family and separately to each person who went.
--       Family points are ledger rows with member_id = null.
--   A2. Rewards are milestones: they unlock and stay unlocked; points are never spent.
--   A3. Kids use a parent's phone in v1 (no kid logins); no schema needed.
--   A4. An account is created at "Get started", before the AI chat (auth only; no schema needed).
--   A5. Default points: root +80, route +50, quest step +30, weekly streak +25 (family only).
--       An activity can override its own value (roots to plant show +60 / +100).
--   A6. Family level = 1 + one level per 4 stamps. Weeks are ISO weeks (Mon-Sun) in UTC for now.

-- ---------------------------------------------------------------------------
-- Fixed vocabularies
-- ---------------------------------------------------------------------------
-- Passport categories (roots: at_home, one_on_one, giving_back; routes: outdoors, water, food, culture, active)
-- Values (Values screen): curiosity, kindness, faith, generosity, health, gratitude, independence, grit, creativity, respect

create or replace function private.valid_values(v text[])
returns boolean language sql immutable set search_path = '' as $$
  select v <@ array['curiosity','kindness','faith','generosity','health','gratitude',
                    'independence','grit','creativity','respect']::text[];
$$;

-- ---------------------------------------------------------------------------
-- Point values (shown on "How points work")
-- ---------------------------------------------------------------------------
create table public.point_values (
  key     text primary key check (key in ('root', 'route', 'quest_step', 'streak_week')),
  amount  int not null check (amount > 0),
  label   text not null
);
insert into public.point_values (key, amount, label) values
  ('root', 80, 'Plant a root'),
  ('route', 50, 'Set a route'),
  ('quest_step', 30, 'Quest step'),
  ('streak_week', 25, 'Weekly streak');

create or replace function private.point_value(k text)
returns int language sql stable set search_path = '' as $$
  select amount from public.point_values where key = k;
$$;

-- ---------------------------------------------------------------------------
-- Families: home base, drive limit, stage of life
-- ---------------------------------------------------------------------------
alter table public.families
  add column home_area      text check (char_length(home_area) <= 80),   -- "Lakewood Ranch, FL" or a ZIP
  add column home_lat       numeric(5,2) check (home_lat between -90 and 90),    -- rounded (~1 km), never exact
  add column home_lng       numeric(6,2) check (home_lng between -180 and 180),
  add column max_drive_min  int check (max_drive_min between 5 and 240),
  add column life_stage     text check (life_stage in ('expecting', 'little_kids', 'school_age', 'teens', 'mixed')),
  add column timezone       text not null default 'America/New_York';

-- ---------------------------------------------------------------------------
-- Members: setup status; accounts only linked by server functions
-- ---------------------------------------------------------------------------
alter table public.members add column setup_done_at timestamptz;  -- explorer card / values done

-- Parents may add kids and pets, but never attach a login: that only happens in
-- create_family and accept_invite.
drop policy "parents add" on public.members;
create policy "parents add" on public.members for insert to authenticated
  with check ((select private.is_family_parent(family_id)) and user_id is null);
revoke update on public.members from authenticated;
grant update (display_name, role, species, birth_date, avatar_color, status, setup_done_at)
  on public.members to authenticated;

-- Re-joining through an invite takes the invite's role.
create or replace function public.accept_invite(invite_token text, my_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare inv public.family_invites;
begin
  if not private.is_real_user() then raise exception 'create an account first'; end if;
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
  on conflict (user_id, family_id) do update set status = 'active', role = excluded.role;
  update public.family_invites set accepted_at = now() where id = inv.id;
  return inv.family_id;
end $$;

-- ---------------------------------------------------------------------------
-- What we know: family-wide facts, wishes about another member, ratings
-- ---------------------------------------------------------------------------
alter table public.member_context alter column member_id drop not null;  -- null = the whole family
alter table public.member_context
  add column about_member       uuid,              -- "I want more time with Mom"
  add column last_confirmed_at  timestamptz,       -- "Quick check-in: is soccer still on Saturdays?"
  add foreign key (about_member, family_id) references public.members (id, family_id) on delete cascade;
alter table public.member_context drop constraint member_context_kind_check;
alter table public.member_context add constraint member_context_kind_check
  check (kind in ('value', 'priority', 'interest', 'dislike', 'constraint', 'wish', 'routine', 'place', 'fact'));
alter table public.member_context drop constraint member_context_source_check;
alter table public.member_context add constraint member_context_source_check
  check (source in ('onboarding', 'chat', 'photos', 'calendar', 'location', 'context_file', 'ratings'));
create index member_context_about_idx on public.member_context (about_member, family_id);
create index member_context_family_facts_idx on public.member_context (family_id, kind)
  where member_id is null and retired_at is null;

-- ---------------------------------------------------------------------------
-- Activities: category, values, energy, bring list, tip, points, public place info
-- ---------------------------------------------------------------------------
alter table public.activities
  add column category      text check (category in ('at_home', 'one_on_one', 'giving_back',
                                                     'outdoors', 'water', 'food', 'culture', 'active')),
  add column value_tags    text[] not null default '{}' check (private.valid_values(value_tags)),
  add column energy        smallint check (energy between 0 and 2),  -- 0 chill, 1 some, 2 let's go
  add column bring         text[] not null default '{}',
  add column tip           text,
  add column points        int check (points > 0),                   -- null = default for its kind
  add column region        text,                                     -- for built-in public places
  add column address       text,
  add column map_place_id  text,
  add column lat           numeric(8,5) check (lat between -90 and 90),     -- public places only
  add column lng           numeric(8,5) check (lng between -180 and 180),
  add column season        text;                                     -- "Nov-Mar" etc.
create index activities_region_idx on public.activities (region) where region is not null;
create index activities_tags_idx on public.activities using gin (tags);

update public.activities set category = 'at_home',    energy = 1, value_tags = '{creativity}',
  bring = '{}', tip = 'Let the youngest pick the toppings.' where family_id is null and title = 'Family pancake breakfast';
update public.activities set category = 'one_on_one', energy = 0, value_tags = '{kindness}'
  where family_id is null and title = 'One-on-one walk';
update public.activities set category = 'at_home',    energy = 0, value_tags = '{gratitude}'
  where family_id is null and title = 'Gratitude jar night';
update public.activities set category = 'water',      energy = 1, value_tags = '{curiosity}',
  bring = '{Cocoa,Towels,"Shell bag"}' where family_id is null and title = 'Sunrise at the beach';
update public.activities set category = 'outdoors',   energy = 2, value_tags = '{curiosity}'
  where family_id is null and title = 'Try a new playground';
update public.activities set category = 'culture',    energy = 0, value_tags = '{curiosity,kindness}'
  where family_id is null and title = 'Library adventure';

-- ---------------------------------------------------------------------------
-- Plans: who picked it (kid pick quests), calendar link, more origins
-- ---------------------------------------------------------------------------
alter table public.plans
  add column picked_by          uuid,
  add column calendar_event_id  text,
  add foreign key (picked_by, family_id) references public.members (id, family_id) on delete set null (picked_by);
alter table public.plans drop constraint plans_origin_check;
alter table public.plans add constraint plans_origin_check
  check (origin in ('manual', 'nudge', 'connection_idea', 'suggestion', 'quest'));
create index plans_picked_by_idx on public.plans (picked_by, family_id);

-- ---------------------------------------------------------------------------
-- Stamps: "Would you do it again?"
-- ---------------------------------------------------------------------------
alter table public.stamps add column would_repeat text check (would_repeat in ('yes', 'maybe', 'no'));

-- ---------------------------------------------------------------------------
-- Quests
-- ---------------------------------------------------------------------------
-- A quest counts stamps that match it until it reaches target_count.
create table public.quests (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid references public.families on delete cascade,  -- null = built-in
  kind                 text not null check (kind in ('root', 'route')),
  title                text not null check (char_length(title) between 1 and 120),
  description          text not null default '',
  target_count         int not null check (target_count between 1 and 50),
  match_kind           text check (match_kind in ('root', 'route')),
  match_tags           text[] not null default '{}',     -- any of these tags
  match_category       text,
  listed_only          boolean not null default false,   -- only the quest's listed stops count
  distinct_activities  boolean not null default false,   -- "5 different beaches"
  kid_pick             boolean not null default false,   -- "Liam's pick this month": plan.picked_by = for_member
  duration_days        int check (duration_days > 0),
  step_points          int check (step_points > 0),      -- null = default quest step value
  bonus_points         int not null default 0 check (bonus_points >= 0),
  season               text,
  created_at           timestamptz not null default now(),
  retired_at           timestamptz,
  unique (id, family_id)
);
create index quests_family_idx on public.quests (family_id);

-- Suggested stops shown on Quest detail ("Still to visit").
create table public.quest_steps (
  id           uuid primary key default gen_random_uuid(),
  quest_id     uuid not null references public.quests on delete cascade,
  family_id    uuid references public.families on delete cascade,  -- same as the quest's
  activity_id  uuid not null references public.activities on delete cascade,
  position     int not null default 0,
  unique (quest_id, activity_id)
);
create index quest_steps_activity_idx on public.quest_steps (activity_id);
create index quest_steps_family_idx on public.quest_steps (family_id);

create table public.family_quests (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null references public.families on delete cascade,
  quest_id      uuid not null references public.quests on delete restrict,
  for_member    uuid,                 -- kid pick quests
  started_by    uuid,
  started_at    timestamptz not null default now(),
  ends_at       timestamptz,
  status        text not null default 'active' check (status in ('active', 'completed', 'expired', 'abandoned')),
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  unique (id, family_id),
  foreign key (for_member, family_id) references public.members (id, family_id) on delete cascade,
  foreign key (started_by, family_id) references public.members (id, family_id) on delete set null (started_by)
);
create index family_quests_active_idx on public.family_quests (family_id, status);
create index family_quests_quest_idx on public.family_quests (quest_id);
create index family_quests_for_member_idx on public.family_quests (for_member, family_id);
create index family_quests_started_by_idx on public.family_quests (started_by, family_id);

-- Each stamp that counted toward a quest ("Stamps that counted").
create table public.family_quest_steps (
  id               uuid primary key default gen_random_uuid(),
  family_id        uuid not null,
  family_quest_id  uuid not null,
  stamp_id         uuid not null references public.stamps on delete cascade,
  activity_id      uuid not null references public.activities on delete cascade,
  counted_at       timestamptz not null default now(),
  unique (family_quest_id, stamp_id),
  foreign key (family_quest_id, family_id) references public.family_quests (id, family_id) on delete cascade
);
create index family_quest_steps_stamp_idx on public.family_quest_steps (stamp_id);
create index family_quest_steps_activity_idx on public.family_quest_steps (activity_id);
create index family_quest_steps_fq_idx on public.family_quest_steps (family_quest_id, family_id);

-- A plan can only use a quest that is built-in or the family's own.
create or replace function private.check_family_quest()
returns trigger language plpgsql set search_path = '' as $$
declare q_family uuid; q_days int;
begin
  select family_id, duration_days into q_family, q_days from public.quests where id = new.quest_id;
  if q_family is not null and q_family <> new.family_id then
    raise exception 'quest belongs to another family';
  end if;
  if tg_op = 'INSERT' and new.ends_at is null and q_days is not null then
    new.ends_at := new.started_at + make_interval(days => q_days);
  end if;
  return new;
end $$;
create trigger family_quests_check before insert or update of quest_id, family_id
  on public.family_quests for each row execute function private.check_family_quest();

-- ---------------------------------------------------------------------------
-- Points ledger: family rows, quest steps, streaks
-- ---------------------------------------------------------------------------
alter table public.points_ledger alter column member_id drop not null;  -- null = family points (A1)
alter table public.points_ledger alter column kind drop not null;       -- null for streak bonuses
alter table public.points_ledger
  add column family_quest_step_id uuid references public.family_quest_steps on delete cascade,
  add column period_key text,                                            -- streak week, e.g. 2026-W49
  add foreign key (family_id) references public.families on delete cascade,
  add foreign key (family_quest_id, family_id) references public.family_quests (id, family_id) on delete cascade;
alter table public.points_ledger drop constraint points_ledger_source_check;
alter table public.points_ledger add constraint points_ledger_source_check
  check (source in ('stamp', 'quest', 'streak', 'bonus', 'spend'));
alter table public.points_ledger add constraint points_ledger_streak_check
  check (source <> 'streak' or period_key is not null);

drop index public.points_once_per_stamp;
drop index public.points_once_per_quest;
create unique index points_once_per_stamp on public.points_ledger (member_id, stamp_id) nulls not distinct
  where stamp_id is not null;
create unique index points_once_per_quest_step on public.points_ledger (member_id, family_quest_step_id) nulls not distinct
  where family_quest_step_id is not null;
create unique index points_once_per_quest_finish on public.points_ledger (member_id, family_quest_id) nulls not distinct
  where source = 'quest' and family_quest_step_id is null;
create unique index points_once_per_streak on public.points_ledger (family_id, member_id, period_key) nulls not distinct
  where source = 'streak';
create index points_family_quest_idx on public.points_ledger (family_quest_id, family_id);
create index points_family_quest_step_idx on public.points_ledger (family_quest_step_id);
create index points_family_only_idx on public.points_ledger (family_id, created_at desc) where member_id is null;

-- Personal totals (unchanged meaning) and family totals.
create or replace view public.member_points with (security_invoker = true) as
  select family_id, member_id,
         coalesce(sum(amount), 0)::int                                  as total,
         coalesce(sum(amount) filter (where kind = 'root'), 0)::int     as roots,
         coalesce(sum(amount) filter (where kind = 'route'), 0)::int    as routes
  from public.points_ledger
  where member_id is not null
  group by family_id, member_id;

create view public.family_points with (security_invoker = true) as
  select family_id,
         coalesce(sum(amount), 0)::int                                  as total,
         coalesce(sum(amount) filter (where kind = 'root'), 0)::int     as roots,
         coalesce(sum(amount) filter (where kind = 'route'), 0)::int    as routes
  from public.points_ledger
  where member_id is null
  group by family_id;

-- Passport header: roots planted, routes set, level (A6).
create view public.family_stats with (security_invoker = true) as
  select f.id as family_id,
         count(s.id) filter (where a.kind = 'root')::int   as roots_planted,
         count(s.id) filter (where a.kind = 'route')::int  as routes_set,
         count(s.id)::int                                  as stamps,
         (1 + count(s.id) / 4)::int                        as level,
         max(s.stamped_at)                                 as last_stamp_at
  from public.families f
  left join public.stamps s on s.family_id = f.id
  left join public.plans p on p.id = s.plan_id
  left join public.activities a on a.id = p.activity_id
  group by f.id;

-- ---------------------------------------------------------------------------
-- Rewards: whole-family unlocks, rule shapes, celebrations
-- ---------------------------------------------------------------------------
-- rule shapes (rewards.for_member null = whole family):
--   {"type":"points","points":1500}            points earned by the family (or for_member) in the period
--   {"type":"stamps","count":3,"kind":"root"}  stamps in the period (kind optional; for_member must be on them)
--   {"type":"quest","quest_id":"<uuid>"}       a family quest of that quest completed in the period
-- cost_points alone means {"type":"points","points":cost_points}. Points are never spent (A2).
alter table public.rewards add constraint rewards_rule_shape_check check (
  rule is null or (rule ->> 'type') in ('points', 'stamps', 'quest'));
alter table public.rewards add column description text;

alter table public.reward_unlocks alter column member_id drop not null;  -- null = whole family
alter table public.reward_unlocks drop constraint reward_unlocks_reward_id_member_id_period_key_key;
alter table public.reward_unlocks add constraint reward_unlocks_once
  unique nulls not distinct (reward_id, member_id, period_key);
alter table public.reward_unlocks add column celebrated_at timestamptz;  -- in-app celebration shown
grant update (redeemed_at, celebrated_at) on public.reward_unlocks to authenticated;

create or replace function private.period_start(rep text, p_at timestamptz)
returns timestamptz language sql stable set search_path = '' as $$
  select case rep when 'weekly' then date_trunc('week', p_at)
                  when 'monthly' then date_trunc('month', p_at)
                  else '-infinity'::timestamptz end;
$$;

create or replace function private.period_key(rep text, p_at timestamptz)
returns text language sql stable set search_path = '' as $$
  select case rep when 'weekly' then to_char(p_at, 'IYYY-"W"IW')
                  when 'monthly' then to_char(p_at, 'YYYY-MM')
                  else 'once' end;
$$;

-- Progress toward one reward as of a moment: (current, target).
create or replace function private.reward_progress_at(r public.rewards, p_at timestamptz,
  out progress int, out target int)
language plpgsql stable set search_path = '' as $$
declare
  rtype text := coalesce(r.rule ->> 'type', 'points');
  p_since timestamptz := private.period_start(r.repeat, p_at);
begin
  if rtype = 'points' then
    target := coalesce((r.rule ->> 'points')::int, r.cost_points);
    select coalesce(sum(amount), 0) into progress from public.points_ledger l
    where l.family_id = r.family_id and l.member_id is not distinct from r.for_member
      and l.created_at >= p_since and l.created_at <= p_at;
  elsif rtype = 'stamps' then
    target := (r.rule ->> 'count')::int;
    select count(*) into progress from public.stamps s
    join public.plans p on p.id = s.plan_id
    join public.activities a on a.id = p.activity_id
    where s.family_id = r.family_id and s.stamped_at >= p_since and s.stamped_at <= p_at
      and (r.rule ->> 'kind' is null or a.kind = r.rule ->> 'kind')
      and (r.for_member is null or exists (
        select 1 from public.plan_members pm where pm.plan_id = p.id and pm.member_id = r.for_member));
  else  -- quest
    select q.target_count into target from public.quests q where q.id = (r.rule ->> 'quest_id')::uuid;
    select coalesce(max(cnt), 0) into progress from (
      select count(fqs.id)::int as cnt
      from public.family_quests fq
      left join public.family_quest_steps fqs on fqs.family_quest_id = fq.id and fqs.counted_at <= p_at
      where fq.family_id = r.family_id and fq.quest_id = (r.rule ->> 'quest_id')::uuid
        and fq.status <> 'abandoned' and coalesce(fq.completed_at, fq.started_at) >= p_since
      group by fq.id) x;
  end if;
  progress := least(progress, coalesce(target, progress));
end $$;

-- Unlock every reward whose goal is met. Called after each stamp; safe to call any time.
create or replace function private.evaluate_rewards(fid uuid, p_at timestamptz default now())
returns void language plpgsql security definer set search_path = '' as $$
declare r public.rewards; pr record;
begin
  for r in select * from public.rewards
           where family_id = fid and active and deleted_at is null and created_at <= p_at loop
    select * into pr from private.reward_progress_at(r, p_at);
    if pr.target is not null and pr.progress >= pr.target then
      insert into public.reward_unlocks (family_id, reward_id, member_id, period_key, unlocked_at)
      values (fid, r.id, r.for_member, private.period_key(r.repeat, p_at), p_at)
      on conflict do nothing;
    end if;
  end loop;
end $$;

-- Rewards screen: progress bars for the caller's family.
create or replace function public.reward_progress(fid uuid)
returns table (reward_id uuid, progress int, target int, unlocked boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, p.progress, p.target,
         exists (select 1 from public.reward_unlocks u
                 where u.reward_id = r.id and u.period_key = private.period_key(r.repeat, now()))
  from public.rewards r, lateral private.reward_progress_at(r, now()) p
  where r.family_id = fid and r.deleted_at is null and private.is_family_member(fid);
$$;

-- ---------------------------------------------------------------------------
-- Streaks
-- ---------------------------------------------------------------------------
-- Consecutive weeks with at least one stamp, ending with the week of `at`.
create or replace function private.streak_weeks(fid uuid, p_at timestamptz)
returns int language plpgsql stable set search_path = '' as $$
declare w timestamptz := date_trunc('week', p_at); n int := 0;
begin
  while exists (select 1 from public.stamps
                where family_id = fid and stamped_at >= w and stamped_at < w + interval '1 week'
                  and stamped_at <= p_at) loop
    n := n + 1;
    w := w - interval '1 week';
  end loop;
  return n;
end $$;

-- Current streak for the app: this week counts once stamped; until then last week's streak is still alive.
create or replace function public.family_streak(fid uuid)
returns int language sql stable security definer set search_path = '' as $$
  select case when not private.is_family_member(fid) then null
              else greatest(private.streak_weeks(fid, now()),
                            private.streak_weeks(fid, date_trunc('week', now()) - interval '1 second')) end;
$$;

-- ---------------------------------------------------------------------------
-- What happens when a stamp is added
-- ---------------------------------------------------------------------------
create or replace function private.advance_quests(p_stamp uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s record; fq record; cnt int; step_id uuid; pts int;
begin
  select st.id, st.family_id, st.stamped_at, st.plan_id, p.activity_id, p.picked_by, a.kind, a.tags, a.category
  into s
  from public.stamps st
  join public.plans p on p.id = st.plan_id
  join public.activities a on a.id = p.activity_id
  where st.id = p_stamp;

  for fq in
    select f.id, f.for_member, f.quest_id, q.kind, q.target_count, q.match_kind, q.match_tags,
           q.match_category, q.listed_only, q.distinct_activities, q.kid_pick, q.step_points, q.bonus_points
    from public.family_quests f join public.quests q on q.id = f.quest_id
    where f.family_id = s.family_id and f.status = 'active'
      and f.started_at <= s.stamped_at and (f.ends_at is null or s.stamped_at <= f.ends_at)
  loop
    -- does this stamp match the quest?
    continue when fq.match_kind is not null and fq.match_kind <> s.kind;
    continue when cardinality(fq.match_tags) > 0 and not (fq.match_tags && s.tags);
    continue when fq.match_category is not null and fq.match_category is distinct from s.category;
    continue when fq.listed_only and not exists (
      select 1 from public.quest_steps qs where qs.quest_id = fq.quest_id and qs.activity_id = s.activity_id);
    continue when fq.kid_pick and s.picked_by is distinct from fq.for_member;
    continue when fq.distinct_activities and exists (
      select 1 from public.family_quest_steps x where x.family_quest_id = fq.id and x.activity_id = s.activity_id);
    select count(*) into cnt from public.family_quest_steps x where x.family_quest_id = fq.id;
    continue when cnt >= fq.target_count;

    step_id := null;
    insert into public.family_quest_steps (family_id, family_quest_id, stamp_id, activity_id, counted_at)
    values (s.family_id, fq.id, s.id, s.activity_id, s.stamped_at)
    on conflict do nothing
    returning id into step_id;
    continue when step_id is null;

    -- quest step points: each person who went, and the family once
    pts := coalesce(fq.step_points, private.point_value('quest_step'));
    insert into public.points_ledger (family_id, member_id, amount, kind, source, family_quest_id, family_quest_step_id, created_at)
    select s.family_id, pm.member_id, pts, fq.kind, 'quest', fq.id, step_id, s.stamped_at
    from public.plan_members pm join public.members m on m.id = pm.member_id
    where pm.plan_id = s.plan_id and m.role <> 'pet'
    union all
    select s.family_id, null, pts, fq.kind, 'quest', fq.id, step_id, s.stamped_at
    on conflict do nothing;

    if cnt + 1 >= fq.target_count then
      update public.family_quests set status = 'completed', completed_at = s.stamped_at where id = fq.id;
      if fq.bonus_points > 0 then
        insert into public.points_ledger (family_id, member_id, amount, kind, source, family_quest_id, created_at)
        select s.family_id, m.id, fq.bonus_points, fq.kind, 'quest', fq.id, s.stamped_at
        from public.members m
        where m.family_id = s.family_id and m.status = 'active' and m.role <> 'pet'
        union all
        select s.family_id, null, fq.bonus_points, fq.kind, 'quest', fq.id, s.stamped_at
        on conflict do nothing;
      end if;
    end if;
  end loop;
end $$;

create or replace function private.award_streak(fid uuid, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if private.streak_weeks(fid, p_at) >= 2 then
    insert into public.points_ledger (family_id, member_id, amount, kind, source, period_key, created_at)
    values (fid, null, private.point_value('streak_week'), null, 'streak', to_char(p_at, 'IYYY-"W"IW'), p_at)
    on conflict do nothing;
  end if;
end $$;

create or replace function private.award_points_for_stamp()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a_kind text; pts int;
begin
  select a.kind, coalesce(a.points, private.point_value(a.kind)) into a_kind, pts
  from public.plans p join public.activities a on a.id = p.activity_id
  where p.id = new.plan_id;

  -- everyone who went (pets cheer but don't score), and the family once (A1)
  insert into public.points_ledger (family_id, member_id, amount, kind, source, stamp_id, created_at)
  select new.family_id, pm.member_id, pts, a_kind, 'stamp', new.id, new.stamped_at
  from public.plan_members pm
  join public.members m on m.id = pm.member_id
  where pm.plan_id = new.plan_id and m.role <> 'pet'
  union all
  select new.family_id, null, pts, a_kind, 'stamp', new.id, new.stamped_at
  on conflict do nothing;

  update public.plans set status = 'done', completed_at = coalesce(completed_at, new.stamped_at)
  where id = new.plan_id;

  perform private.advance_quests(new.id);
  perform private.award_streak(new.family_id, new.stamped_at);
  perform private.evaluate_rewards(new.family_id, new.stamped_at);
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Ideas and roots to plant: suggestions with "Why it fits", who they're for, votes
-- ---------------------------------------------------------------------------
create table public.suggestions (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null references public.families on delete cascade,
  kind          text not null check (kind in ('idea', 'connection')),  -- connection = "Roots to plant"
  activity_id   uuid not null references public.activities on delete cascade,
  reason        text not null check (char_length(reason) between 1 and 300),  -- "Why it fits"
  value_tag     text check (private.valid_values(array[value_tag])),
  source        text not null default 'ai' check (source in ('ai', 'library', 'quest', 'parent')),
  for_date      date,
  status        text not null default 'open' check (status in ('open', 'planned', 'dismissed', 'expired')),
  plan_id       uuid,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz,
  unique (id, family_id),
  foreign key (plan_id, family_id) references public.plans (id, family_id) on delete set null (plan_id)
);
create index suggestions_feed_idx on public.suggestions (family_id, kind, status);
create index suggestions_activity_idx on public.suggestions (activity_id);
create index suggestions_plan_idx on public.suggestions (plan_id, family_id);

create table public.suggestion_members (
  suggestion_id  uuid not null,
  member_id      uuid not null,
  family_id      uuid not null,
  primary key (suggestion_id, member_id),
  foreign key (suggestion_id, family_id) references public.suggestions (id, family_id) on delete cascade,
  foreign key (member_id, family_id) references public.members (id, family_id) on delete cascade
);
create index suggestion_members_member_idx on public.suggestion_members (member_id, family_id);
create index suggestion_members_sugg_idx on public.suggestion_members (suggestion_id, family_id);

create table public.suggestion_votes (
  suggestion_id  uuid not null,
  member_id      uuid not null,   -- kids vote on a parent's phone in v1
  family_id      uuid not null,
  created_at     timestamptz not null default now(),
  primary key (suggestion_id, member_id),
  foreign key (suggestion_id, family_id) references public.suggestions (id, family_id) on delete cascade,
  foreign key (member_id, family_id) references public.members (id, family_id) on delete cascade
);
create index suggestion_votes_member_idx on public.suggestion_votes (member_id, family_id);
create index suggestion_votes_sugg_idx on public.suggestion_votes (suggestion_id, family_id);

-- ---------------------------------------------------------------------------
-- Parent insights
-- ---------------------------------------------------------------------------
create table public.insights (
  id             uuid primary key default gen_random_uuid(),
  family_id      uuid not null references public.families on delete cascade,
  kind           text not null check (kind in ('value', 'balance', 'one_on_one', 'try_this')),
  title          text not null check (char_length(title) between 1 and 120),
  body           text not null default '',
  status         text check (status in ('strong', 'good', 'gap')),
  value_tag      text check (private.valid_values(array[value_tag])),
  member_id      uuid,
  suggestion_id  uuid,
  period_start   date not null,
  created_at     timestamptz not null default now(),
  dismissed_at   timestamptz,
  foreign key (member_id, family_id) references public.members (id, family_id) on delete cascade,
  foreign key (suggestion_id, family_id) references public.suggestions (id, family_id) on delete set null (suggestion_id)
);
create index insights_family_idx on public.insights (family_id, period_start desc);
create index insights_member_idx on public.insights (member_id, family_id);
create index insights_suggestion_idx on public.insights (suggestion_id, family_id);

create table public.connection_scores (
  family_id   uuid not null references public.families on delete cascade,
  month       date not null check (extract(day from month) = 1),
  score       int not null check (score between 0 and 100),
  breakdown   jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  primary key (family_id, month)
);

-- ---------------------------------------------------------------------------
-- Nudges and push
-- ---------------------------------------------------------------------------
create table public.nudges (
  id             uuid primary key default gen_random_uuid(),
  family_id      uuid not null references public.families on delete cascade,
  kind           text not null check (kind in ('root', 'route')),
  title          text not null check (char_length(title) between 1 and 120),
  body           text not null default '',
  chips          text[] not null default '{}',  -- "Evan's wish", "Value: kindness", "Sunny Sunday"
  activity_id    uuid references public.activities on delete set null,
  suggestion_id  uuid,
  plan_id        uuid,
  scheduled_for  timestamptz not null,
  delivered_at   timestamptz,
  opened_at      timestamptz,
  response       text check (response in ('accepted', 'dismissed', 'snoozed')),
  responded_at   timestamptz,
  created_at     timestamptz not null default now(),
  foreign key (suggestion_id, family_id) references public.suggestions (id, family_id) on delete set null (suggestion_id),
  foreign key (plan_id, family_id) references public.plans (id, family_id) on delete set null (plan_id)
);
create index nudges_due_idx on public.nudges (scheduled_for) where delivered_at is null;
create index nudges_family_idx on public.nudges (family_id, scheduled_for desc);
create index nudges_activity_idx on public.nudges (activity_id);
create index nudges_suggestion_idx on public.nudges (suggestion_id, family_id);
create index nudges_plan_idx on public.nudges (plan_id, family_id);

create table public.push_tokens (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users on delete cascade default auth.uid(),
  token         text not null unique,
  platform      text not null check (platform in ('ios', 'android', 'web')),
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);

-- ---------------------------------------------------------------------------
-- Row-level security for the new tables
-- ---------------------------------------------------------------------------
alter table public.point_values        enable row level security;
alter table public.quests              enable row level security;
alter table public.quest_steps         enable row level security;
alter table public.family_quests       enable row level security;
alter table public.family_quest_steps  enable row level security;
alter table public.suggestions         enable row level security;
alter table public.suggestion_members  enable row level security;
alter table public.suggestion_votes    enable row level security;
alter table public.insights            enable row level security;
alter table public.connection_scores   enable row level security;
alter table public.nudges              enable row level security;
alter table public.push_tokens         enable row level security;

create policy "anyone signed in reads" on public.point_values for select to authenticated using (true);

-- quests: like activities (built-ins read-only, families manage their own)
create policy "read built-in and own" on public.quests for select to authenticated
  using (family_id is null or (select private.is_family_member(family_id)));
create policy "members add own"  on public.quests for insert to authenticated
  with check (family_id is not null and (select private.is_family_member(family_id)));
create policy "members edit own" on public.quests for update to authenticated
  using (family_id is not null and (select private.is_family_member(family_id)));

create policy "read built-in and own" on public.quest_steps for select to authenticated
  using (family_id is null or (select private.is_family_member(family_id)));
create policy "members manage own" on public.quest_steps for all to authenticated
  using (family_id is not null and (select private.is_family_member(family_id)))
  with check (family_id is not null and (select private.is_family_member(family_id)));

create policy "members read"   on public.family_quests for select to authenticated using ((select private.is_family_member(family_id)));
create policy "members start"  on public.family_quests for insert to authenticated with check ((select private.is_family_member(family_id)));
create policy "members update" on public.family_quests for update to authenticated using ((select private.is_family_member(family_id)));
create policy "parents delete" on public.family_quests for delete to authenticated using ((select private.is_family_parent(family_id)));

-- quest progress is written by the server only
create policy "members read" on public.family_quest_steps for select to authenticated using ((select private.is_family_member(family_id)));
revoke insert, update, delete on public.family_quest_steps from anon, authenticated;

-- suggestions come from the server; members can dismiss, plan and vote
create policy "members read"   on public.suggestions for select to authenticated using ((select private.is_family_member(family_id)));
create policy "members update" on public.suggestions for update to authenticated using ((select private.is_family_member(family_id)));
revoke insert, delete on public.suggestions from anon, authenticated;
revoke update on public.suggestions from authenticated;
grant update (status, plan_id) on public.suggestions to authenticated;

create policy "members read" on public.suggestion_members for select to authenticated using ((select private.is_family_member(family_id)));
revoke insert, update, delete on public.suggestion_members from anon, authenticated;

create policy "members vote" on public.suggestion_votes for all to authenticated
  using ((select private.is_family_member(family_id))) with check ((select private.is_family_member(family_id)));

-- insights and scores: parents only, written by the server
create policy "parents read"    on public.insights for select to authenticated using ((select private.is_family_parent(family_id)));
create policy "parents dismiss" on public.insights for update to authenticated using ((select private.is_family_parent(family_id)));
revoke insert, delete on public.insights from anon, authenticated;
revoke update on public.insights from authenticated;
grant update (dismissed_at) on public.insights to authenticated;

create policy "parents read" on public.connection_scores for select to authenticated using ((select private.is_family_parent(family_id)));
revoke insert, update, delete on public.connection_scores from anon, authenticated;

-- nudges: written by the scheduler; members respond
create policy "members read"    on public.nudges for select to authenticated using ((select private.is_family_member(family_id)));
create policy "members respond" on public.nudges for update to authenticated using ((select private.is_family_member(family_id)));
revoke insert, delete on public.nudges from anon, authenticated;
revoke update on public.nudges from authenticated;
grant update (opened_at, response, responded_at, plan_id) on public.nudges to authenticated;

-- push tokens: each user manages their own
create policy "own tokens" on public.push_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and private.is_real_user());

revoke all on public.point_values, public.quests, public.quest_steps, public.family_quests,
  public.family_quest_steps, public.suggestions, public.suggestion_members, public.suggestion_votes,
  public.insights, public.connection_scores, public.nudges, public.push_tokens,
  public.family_points, public.family_stats from anon;

revoke execute on function public.reward_progress(uuid), public.family_streak(uuid) from public, anon;
grant execute on function public.reward_progress(uuid), public.family_streak(uuid) to authenticated;
