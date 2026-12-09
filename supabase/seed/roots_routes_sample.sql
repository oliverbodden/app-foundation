-- Sample data for Roots & Routes. DEV ONLY: never run this on prod.
-- Loaded into app-foundation-dev on 2026-12-08. Safe to re-run: it deletes and recreates the sample rows.
--
-- Three families, each covering different journey scenarios:
--   Rivera  (Lakewood Ranch): the design canvas family. Maya + Dan, Liam (10), Evan (7), Bo the dog.
--            3 months of stamps, a 7-week streak, active quests (Summer of Beaches 2/5, Sunday dinners 3/4,
--            new foods 1/3, Liam's pick), rewards (one unlocked this week), ideas with votes, roots to plant,
--            parent insights, nudges, consents for photos/calendar/location, family-wide facts.
--   Patel   (Sarasota): just signed up. Priya, partner invite pending, Mira (4) not set up yet, Mango the cat.
--            First route planned, nothing stamped.
--   Okafor  (Bradenton): single parent with a teen and a tween. Lost streak, a completed quest with bonus,
--            an expired quest, a giving-back stamp, weekly reward unlocked several times, a revoked consent.
--
-- Demo parents get a login with an unusable random password here. A password for dev is set separately
-- (never committed; this repo is public). Points, quest progress, streaks and reward unlocks are NOT inserted
-- here: they come from the real stamp trigger, so the seed also tests that logic.

begin;

-- ---------------------------------------------------------------------------
-- Clean up a previous run
-- ---------------------------------------------------------------------------
delete from public.plans where family_id in (
  'f0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000003');
delete from public.families where id in (
  'f0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000003');
delete from public.quests where id::text like 'c0000000-0000-4000-8000-%';
delete from public.activities where id::text like 'd0000000-0000-4000-8000-%';
delete from auth.identities where user_id::text like 'b0000000-0000-4000-8000-%';
delete from auth.users where id::text like 'b0000000-0000-4000-8000-%';

-- ---------------------------------------------------------------------------
-- Demo logins (parents only; kids use a parent's phone in v1)
-- ---------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('name', u.name), now(), now(), '', '', '', ''
from (values
  ('b0000000-0000-4000-8000-000000000001'::uuid, 'maya.rivera@example.com', 'Maya Rivera'),
  ('b0000000-0000-4000-8000-000000000002'::uuid, 'dan.rivera@example.com', 'Dan Rivera'),
  ('b0000000-0000-4000-8000-000000000003'::uuid, 'priya.patel@example.com', 'Priya Patel'),
  ('b0000000-0000-4000-8000-000000000004'::uuid, 'grace.okafor@example.com', 'Grace Okafor')
) as u(id, email, name);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), 'email', now(), now(), now()
from auth.users u where u.id::text like 'b0000000-0000-4000-8000-%';

-- ---------------------------------------------------------------------------
-- Built-in public places (Sarasota-Manatee) and quests
-- ---------------------------------------------------------------------------
insert into public.activities (id, kind, title, description, duration_min, cost_level, min_age, tags, place_name,
  category, value_tags, energy, bring, tip, region, address, lat, lng, season) values
  ('d0000000-0000-4000-8000-000000000001', 'route', 'Celery Fields boardwalk',
   'An easy boardwalk loop with birds everywhere, plus a hill with a view.', 90, 0, 2,
   '{outdoors,animals,birds,dog-friendly,park}', 'Celery Fields', 'outdoors', '{curiosity}', 1,
   '{"Water bottles","Sunscreen and hats",Binoculars,"Bug spray"}',
   'Early morning is cooler and the birds are most active.', 'Sarasota-Manatee, FL',
   '6893 Palmer Blvd, Sarasota, FL', 27.32840, -82.43630, null),
  ('d0000000-0000-4000-8000-000000000002', 'route', 'Siesta Key Beach',
   'Powder-white sand and calm water. Bring a shovel.', 240, 0, 0,
   '{beach,water,outdoors}', 'Siesta Key Beach', 'water', '{curiosity}', 1,
   '{Towels,Sunscreen,"Sand toys",Snacks}', 'Parking fills by 10 on weekends.', 'Sarasota-Manatee, FL',
   '948 Beach Rd, Siesta Key, FL', 27.26530, -82.55220, null),
  ('d0000000-0000-4000-8000-000000000003', 'route', 'Mote Marine Lab & Aquarium',
   'Sea turtles, manatees and a touch tank. Good when it rains.', 150, 2, 2,
   '{aquarium,animals,indoors,museum}', 'Mote Marine Laboratory & Aquarium', 'culture', '{curiosity}', 0,
   '{}', 'Go right at opening to see the manatee feeding.', 'Sarasota-Manatee, FL',
   '1600 Ken Thompson Pkwy, Sarasota, FL', 27.33280, -82.57750, null),
  ('d0000000-0000-4000-8000-000000000004', 'route', 'Coquina Beach',
   'Shady picnic spots under the pines and a long quiet beach.', 180, 0, 0,
   '{beach,water,outdoors}', 'Coquina Beach', 'water', '{curiosity}', 1,
   '{Towels,Sunscreen,Picnic}', null, 'Sarasota-Manatee, FL', '2650 Gulf Dr S, Bradenton Beach, FL', 27.45200, -82.69200, null),
  ('d0000000-0000-4000-8000-000000000005', 'route', 'Lido Key Beach',
   'Close to St. Armands Circle for an ice cream after.', 180, 0, 0,
   '{beach,water,outdoors}', 'Lido Beach', 'water', '{curiosity}', 1,
   '{Towels,Sunscreen}', null, 'Sarasota-Manatee, FL', '400 Benjamin Franklin Dr, Sarasota, FL', 27.31200, -82.57700, null),
  ('d0000000-0000-4000-8000-000000000006', 'route', 'Anna Maria Island beach day',
   'Manatee Public Beach, then the trolley up the island.', 300, 1, 0,
   '{beach,water,outdoors}', 'Manatee Public Beach', 'water', '{curiosity}', 1,
   '{Towels,Sunscreen,Snacks}', 'The free trolley runs the length of the island.', 'Sarasota-Manatee, FL',
   '4000 Gulf Dr, Holmes Beach, FL', 27.49900, -82.71500, null),
  ('d0000000-0000-4000-8000-000000000007', 'route', 'Venice Beach shark-tooth hunt',
   'Sift for fossil shark teeth at the shoreline.', 180, 0, 3,
   '{beach,water,outdoors,science}', 'Venice Beach', 'water', '{curiosity,grit}', 1,
   '{"Sand sifter",Towels,Sunscreen}', 'Look in the shell line right where the waves break.', 'Sarasota-Manatee, FL',
   '101 The Esplanade S, Venice, FL', 27.09950, -82.45400, null),
  ('d0000000-0000-4000-8000-000000000008', 'route', 'Myakka River State Park canopy walk',
   'Walk the treetop bridge and spot alligators from the bridge.', 180, 1, 4,
   '{outdoors,animals,park,hiking}', 'Myakka River State Park', 'outdoors', '{curiosity,grit}', 2,
   '{Water,"Bug spray",Hats}', null, 'Sarasota-Manatee, FL', '13208 State Rd 72, Sarasota, FL', 27.24000, -82.31500, null),
  ('d0000000-0000-4000-8000-000000000009', 'route', 'The Ringling museum and gardens',
   'Art museum, circus museum and the rose garden.', 180, 2, 5,
   '{museum,art,indoors}', 'The Ringling', 'culture', '{curiosity,creativity}', 0,
   '{}', 'Mondays the art museum is free.', 'Sarasota-Manatee, FL', '5401 Bay Shore Rd, Sarasota, FL', 27.38150, -82.56050, null),
  ('d0000000-0000-4000-8000-000000000010', 'route', 'Robinson Preserve tower climb',
   'Climb the observation tower and walk the mangrove trails.', 120, 0, 3,
   '{outdoors,park,birds}', 'Robinson Preserve', 'outdoors', '{curiosity}', 2,
   '{Water,Hats}', null, 'Sarasota-Manatee, FL', '1704 99th St NW, Bradenton, FL', 27.50000, -82.66500, null),
  ('d0000000-0000-4000-8000-000000000011', 'route', 'Nathan Benderson Park loop',
   'Bike or scooter the flat loop around the lake.', 90, 0, 3,
   '{outdoors,park,bikes}', 'Nathan Benderson Park', 'active', '{health}', 2,
   '{Bikes,Helmets,Water}', null, 'Sarasota-Manatee, FL', '5851 Nathan Benderson Cir, Sarasota, FL', 27.37400, -82.44900, null),
  ('d0000000-0000-4000-8000-000000000012', 'route', 'Bradenton Riverwalk holiday lights',
   'Stroll the lit-up Riverwalk and grab cocoa.', 90, 1, 0,
   '{holiday-lights,outdoors,evening}', 'Bradenton Riverwalk', 'outdoors', '{gratitude}', 0,
   '{Jackets}', null, 'Sarasota-Manatee, FL', '452 3rd Ave W, Bradenton, FL', 27.49950, -82.57400, 'Dec'),
  ('d0000000-0000-4000-8000-000000000013', 'root', 'Beach cleanup morning',
   'Grab bags and gloves and clean a stretch of beach together.', 90, 0, 4,
   '{giving-back,beach,outdoors}', 'Coquina Beach', 'giving_back', '{generosity,kindness}', 1,
   '{Gloves,"Trash bags",Water}', 'Keep Manatee Beautiful lends free cleanup kits.', 'Sarasota-Manatee, FL',
   null, 27.45200, -82.69200, null);

insert into public.quests (id, kind, title, description, target_count, match_kind, match_tags, match_category,
  distinct_activities, kid_pick, duration_days, bonus_points, season) values
  ('c0000000-0000-4000-8000-000000000001', 'route', 'Summer of Beaches', 'Visit 5 different beaches.', 5, 'route', '{beach}', null, true, false, 90, 200, null),
  ('c0000000-0000-4000-8000-000000000002', 'root', 'Sunday dinners', 'Phones away, everyone at the table.', 4, 'root', '{family-dinner}', null, false, false, 28, 0, null),
  ('c0000000-0000-4000-8000-000000000003', 'route', 'Try 3 new foods', 'Three foods none of you have had before.', 3, null, '{new-food}', null, true, false, 45, 100, null),
  ('c0000000-0000-4000-8000-000000000004', 'route', 'Kid pick this month', 'One adventure the kid chooses.', 1, null, '{}', null, false, true, 31, 0, null),
  ('c0000000-0000-4000-8000-000000000005', 'route', 'Holiday Lights Tour', 'See 3 light displays this month.', 3, null, '{holiday-lights}', null, true, false, 31, 0, 'Dec'),
  ('c0000000-0000-4000-8000-000000000006', 'root', 'Beach Cleanup', 'Give back as a family, one morning.', 1, null, '{}', 'giving_back', false, false, 60, 50, null),
  ('c0000000-0000-4000-8000-000000000007', 'route', 'Spring Parks', 'Four parks you have not tried.', 4, null, '{park}', null, true, false, 90, 100, 'Mar-May'),
  ('c0000000-0000-4000-8000-000000000008', 'route', 'Museum Month', 'Two museums in a month.', 2, null, '{museum}', null, true, false, 31, 0, null);

insert into public.quest_steps (quest_id, activity_id, position) values
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000004', 1),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000005', 2),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', 3),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000006', 4),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000007', 5),
  ('c0000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000012', 1),
  ('c0000000-0000-4000-8000-000000000006', 'd0000000-0000-4000-8000-000000000013', 1),
  ('c0000000-0000-4000-8000-000000000008', 'd0000000-0000-4000-8000-000000000003', 1),
  ('c0000000-0000-4000-8000-000000000008', 'd0000000-0000-4000-8000-000000000009', 2);

-- ---------------------------------------------------------------------------
-- Helpers for this script only
-- ---------------------------------------------------------------------------
create function pg_temp.m(fam uuid, nm text) returns uuid language sql as $$
  select id from public.members where family_id = fam and display_name = nm;
$$;
create function pg_temp.a(fam uuid, t text) returns uuid language sql as $$
  select id from public.activities where title = t and (family_id = fam or family_id is null)
  order by family_id nulls last limit 1;
$$;
-- Plan an activity for some members and stamp it (the trigger awards points, quests, streaks, rewards).
create function pg_temp.done(fam uuid, act text, ts timestamptz, who text[], note text default null,
  rep text default 'yes', picked text default null, orig text default 'manual') returns uuid
language plpgsql as $$
declare pid uuid; sid uuid;
begin
  insert into public.plans (family_id, activity_id, scheduled_for, origin, created_by, picked_by, created_at)
  values (fam, pg_temp.a(fam, act), ts, orig,
          (select id from public.members where family_id = fam and role = 'parent' order by created_at, display_name limit 1),
          pg_temp.m(fam, picked), ts - interval '3 days')
  returning id into pid;
  insert into public.plan_members (plan_id, member_id, family_id)
  select pid, id, fam from public.members where family_id = fam and display_name = any(who);
  insert into public.stamps (family_id, plan_id, note, place_name, would_repeat, stamped_at)
  values (fam, pid, note, (select place_name from public.activities where id = pg_temp.a(fam, act)), rep, ts)
  returning id into sid;
  return sid;
end $$;
create function pg_temp.planned(fam uuid, act text, ts timestamptz, who text[], orig text default 'manual',
  note text default null) returns uuid language plpgsql as $$
declare pid uuid;
begin
  insert into public.plans (family_id, activity_id, scheduled_for, origin, created_by, note)
  values (fam, pg_temp.a(fam, act), ts, orig,
          (select id from public.members where family_id = fam and role = 'parent' order by created_at, display_name limit 1), note)
  returning id into pid;
  insert into public.plan_members (plan_id, member_id, family_id)
  select pid, id, fam from public.members where family_id = fam and display_name = any(who);
  return pid;
end $$;

-- ===========================================================================
-- 1) The Rivera family (Lakewood Ranch)
-- ===========================================================================
insert into public.families (id, name, created_by, created_at, home_area, home_lat, home_lng, max_drive_min, life_stage)
values ('f0000000-0000-4000-8000-000000000001', 'The Riveras', 'b0000000-0000-4000-8000-000000000001',
        '2026-08-30 19:00-04', 'Lakewood Ranch, FL', 27.40, -82.42, 30, 'school_age');

insert into public.members (id, family_id, user_id, role, species, display_name, birth_date, avatar_color, setup_done_at, created_at) values
  ('a0000000-0000-4000-8000-000000000101', 'f0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'parent', null, 'Maya', '1988-04-12', '#16a34a', '2026-08-30 19:20-04', '2026-08-30 19:00-04'),
  ('a0000000-0000-4000-8000-000000000102', 'f0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'parent', null, 'Dan',  '1986-11-02', '#0d9488', '2026-08-31 08:10-04', '2026-08-31 08:00-04'),
  ('a0000000-0000-4000-8000-000000000103', 'f0000000-0000-4000-8000-000000000001', null, 'kid', null, 'Liam', '2016-03-21', '#2563eb', '2026-08-30 19:40-04', '2026-08-30 19:05-04'),
  ('a0000000-0000-4000-8000-000000000104', 'f0000000-0000-4000-8000-000000000001', null, 'kid', null, 'Evan', '2019-07-09', '#f59e0b', '2026-08-31 18:00-04', '2026-08-30 19:06-04'),
  ('a0000000-0000-4000-8000-000000000105', 'f0000000-0000-4000-8000-000000000001', null, 'pet', 'Dog', 'Bo', null, '#a16207', '2026-08-30 19:07-04', '2026-08-30 19:07-04');

-- Dan joined by invite
insert into public.family_invites (family_id, email, role, token_hash, invited_by, created_at, expires_at, accepted_at)
values ('f0000000-0000-4000-8000-000000000001', 'dan.rivera@example.com', 'parent',
        encode(extensions.digest(gen_random_uuid()::text, 'sha256'), 'hex'),
        'a0000000-0000-4000-8000-000000000101', '2026-08-30 19:30-04', '2026-09-06 19:30-04', '2026-08-31 08:00-04');

-- Connect screen: photos, calendar and home base, granted by Maya
insert into public.consents (id, family_id, source, granted_by, scope, granted_at) values
  ('e0000000-0000-4000-8000-000000000101', 'f0000000-0000-4000-8000-000000000001', 'photos',   'a0000000-0000-4000-8000-000000000101', '{"places_only":true}', '2026-08-30 19:50-04'),
  ('e0000000-0000-4000-8000-000000000102', 'f0000000-0000-4000-8000-000000000001', 'calendar', 'a0000000-0000-4000-8000-000000000101', '{"free_busy_only":true}', '2026-08-30 19:51-04'),
  ('e0000000-0000-4000-8000-000000000103', 'f0000000-0000-4000-8000-000000000001', 'location', 'a0000000-0000-4000-8000-000000000101', '{"home_area_only":true}', '2026-08-30 19:52-04');

-- What we know (values, explorer cards, family facts)
insert into public.member_context (family_id, member_id, kind, text, source, visibility, confidence, consent_id, about_member, created_at, last_confirmed_at)
select 'f0000000-0000-4000-8000-000000000001', pg_temp.m('f0000000-0000-4000-8000-000000000001', who), kind, txt, src, vis, conf,
       case src when 'photos' then 'e0000000-0000-4000-8000-000000000101'::uuid
                when 'calendar' then 'e0000000-0000-4000-8000-000000000102'::uuid
                when 'location' then 'e0000000-0000-4000-8000-000000000103'::uuid end,
       pg_temp.m('f0000000-0000-4000-8000-000000000001', about), ts::timestamptz, confirmed::timestamptz
from (values
  ('Maya', 'value',    'Curiosity',                       'onboarding', 'family',  1.0, null,   '2026-08-30 19:15-04', null),
  ('Maya', 'value',    'Kindness',                        'onboarding', 'family',  1.0, null,   '2026-08-30 19:15-04', null),
  ('Maya', 'value',    'Faith',                           'onboarding', 'family',  1.0, null,   '2026-08-30 19:15-04', null),
  ('Dan',  'value',    'Curiosity',                       'onboarding', 'family',  1.0, null,   '2026-08-31 08:05-04', null),
  ('Dan',  'value',    'Generosity',                      'onboarding', 'family',  1.0, null,   '2026-08-31 08:05-04', null),
  ('Maya', 'priority', 'More one-on-one time',            'onboarding', 'parents', 1.0, null,   '2026-08-30 19:16-04', null),
  ('Maya', 'priority', 'More screen-free time',           'onboarding', 'parents', 1.0, null,   '2026-08-30 19:16-04', null),
  ('Dan',  'priority', 'Time outdoors',                   'onboarding', 'parents', 1.0, null,   '2026-08-31 08:06-04', null),
  ('Liam', 'interest', 'Soccer',                          'onboarding', 'family',  1.0, null,   '2026-08-30 19:40-04', null),
  ('Liam', 'interest', 'Water',                           'onboarding', 'family',  1.0, null,   '2026-08-30 19:40-04', null),
  ('Liam', 'interest', 'Fishing',                         'chat',       'family',  0.8, null,   '2026-09-14 20:00-04', null),
  ('Liam', 'interest', 'Perfect Saturday: outside adventure', 'onboarding', 'family', 1.0, null, '2026-08-30 19:40-04', null),
  ('Evan', 'interest', 'Building',                        'onboarding', 'family',  1.0, null,   '2026-08-31 18:00-04', null),
  ('Evan', 'interest', 'Drawing',                         'onboarding', 'family',  1.0, null,   '2026-08-31 18:00-04', null),
  ('Evan', 'interest', 'Animals',                         'onboarding', 'family',  1.0, null,   '2026-08-31 18:00-04', null),
  ('Evan', 'interest', 'Perfect Saturday: making something', 'onboarding', 'family', 1.0, null, '2026-08-31 18:00-04', null),
  ('Evan', 'wish',     'I want more time with Mom',       'onboarding', 'parents', 1.0, 'Maya', '2026-08-31 18:00-04', null),
  ('Liam', 'wish',     'I want more time with Evan',      'onboarding', 'parents', 1.0, 'Evan', '2026-08-30 19:40-04', null),
  ('Bo',   'fact',     'Comes along sometimes',           'chat',       'family',  1.0, null,   '2026-08-30 19:10-04', null),
  (null,   'fact',     '2 boys, school-age',              'chat',       'family',  1.0, null,   '2026-08-30 19:10-04', null),
  (null,   'interest', 'Loves animals, soccer and the water', 'chat',   'family',  1.0, null,   '2026-08-30 19:10-04', null),
  (null,   'interest', 'Boardwalks and nature walks',     'ratings',    'family',  0.7, null,   '2026-12-06 18:00-05', null),
  (null,   'dislike',  'Less into museums lately',        'ratings',    'parents', 0.6, null,   '2026-12-06 18:00-05', null),
  (null,   'routine',  'Free Sunday afternoons, after church', 'chat',  'family',  1.0, null,   '2026-08-30 19:10-04', '2026-11-29 12:00-05'),
  (null,   'routine',  'Soccer on Saturday mornings',     'calendar',   'family',  0.9, null,   '2026-08-30 19:55-04', '2026-10-03 09:00-04'),
  (null,   'place',    'Beaches about twice a month',     'photos',     'family',  0.8, null,   '2026-08-30 19:55-04', null),
  (null,   'place',    'Found 14 beach days and 9 park visits in photos this year', 'photos', 'parents', 0.8, null, '2026-08-30 19:55-04', null),
  (null,   'constraint', 'Up to 30 min drive',            'location',   'family',  1.0, null,   '2026-08-30 19:56-04', null),
  (null,   'place',    'Home base: Lakewood Ranch',       'chat',       'family',  1.0, null,   '2026-08-30 19:10-04', null)
) as v(who, kind, txt, src, vis, conf, about, ts, confirmed);

-- AI notes exist (encrypted content comes from the server function later; none saved yet)
insert into public.context_files (family_id, member_id, name) values
  ('f0000000-0000-4000-8000-000000000001', null, 'family.md'),
  ('f0000000-0000-4000-8000-000000000001', null, 'values.md'),
  ('f0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000103', 'members/liam.md'),
  ('f0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000104', 'members/evan.md');

-- The family's own ideas
insert into public.activities (family_id, kind, title, description, duration_min, cost_level, tags, category, value_tags, energy, points, place_name, bring, tip) values
  ('f0000000-0000-4000-8000-000000000001', 'root', 'Taco night', 'Everyone builds their own; Liam is on guac.', 60, 1, '{home,food,taco}', 'at_home', '{creativity}', 1, null, null, '{}', null),
  ('f0000000-0000-4000-8000-000000000001', 'root', 'Sunday family dinner', 'Phones in the basket, everyone at the table.', 60, 0, '{home,food,family-dinner}', 'at_home', '{gratitude}', 0, null, null, '{}', 'Each person shares a high and a low.'),
  ('f0000000-0000-4000-8000-000000000001', 'root', 'Drawing night, just us two', '20 minutes of drawing together, one parent and one kid.', 20, 0, '{home,art,one-on-one}', 'one_on_one', '{kindness,creativity}', 0, null, null, '{}', null),
  ('f0000000-0000-4000-8000-000000000001', 'root', 'Brothers'' backyard challenge', 'An obstacle course the boys build and race together.', 60, 0, '{home,outdoors,brothers}', 'at_home', '{kindness,grit}', 2, 60, null, '{Cones,Stopwatch}', null),
  ('f0000000-0000-4000-8000-000000000001', 'root', 'Saturday art class', 'Kids'' clay class, one parent with one kid.', 90, 2, '{art,one-on-one}', 'one_on_one', '{creativity,kindness}', 1, 80, 'Local art studio', '{}', null),
  ('f0000000-0000-4000-8000-000000000001', 'root', 'Backyard campout', 'Tent, flashlights and s''mores on the grill.', 600, 0, '{home,outdoors}', 'at_home', '{curiosity}', 1, null, null, '{Tent,Flashlights}', null),
  ('f0000000-0000-4000-8000-000000000001', 'route', 'Ethiopian lunch at a new spot', 'Eat with your hands, try injera.', 90, 2, '{food,new-food}', 'food', '{curiosity}', 0, null, 'Local Ethiopian restaurant', '{}', null),
  ('f0000000-0000-4000-8000-000000000001', 'route', 'Manatee viewing morning', 'Watch manatees in the warm-water canal.', 180, 0, '{animals,water,outdoors}', 'water', '{curiosity}', 1, 100, 'Manatee Viewing Center', '{Hats,Water}', 'Best on cold mornings (Nov-Apr).');

-- Quests (started before the stamps so the trigger can count them)
insert into public.family_quests (id, family_id, quest_id, for_member, started_by, started_at, ends_at, status, completed_at) values
  ('90000000-0000-4000-8000-000000000101', 'f0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000007', null, 'a0000000-0000-4000-8000-000000000101', '2026-03-01 09:00-05', '2026-05-31 23:59-04', 'completed', '2026-05-17 12:00-04'),
  ('90000000-0000-4000-8000-000000000102', 'f0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', null, 'a0000000-0000-4000-8000-000000000101', '2026-11-01 09:00-04', '2027-01-31 23:59-05', 'active', null),
  ('90000000-0000-4000-8000-000000000103', 'f0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', null, 'a0000000-0000-4000-8000-000000000102', '2026-11-15 08:00-05', '2026-12-13 23:59-05', 'active', null),
  ('90000000-0000-4000-8000-000000000104', 'f0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000003', null, 'a0000000-0000-4000-8000-000000000102', '2026-11-25 08:00-05', '2027-01-09 23:59-05', 'active', null),
  ('90000000-0000-4000-8000-000000000105', 'f0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000103', 'a0000000-0000-4000-8000-000000000101', '2026-12-01 08:00-05', '2026-12-31 23:59-05', 'active', null);

-- Rewards set up by the parents
insert into public.rewards (id, family_id, created_by, title, description, cost_points, rule, repeat, for_member, created_at) values
  ('70000000-0000-4000-8000-000000000101', 'f0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
   'Pick Friday''s dinner', 'Liam chooses what we eat on Friday.', null, '{"type":"stamps","count":3}', 'weekly',
   'a0000000-0000-4000-8000-000000000103', '2026-09-01 20:00-04'),
  ('70000000-0000-4000-8000-000000000102', 'f0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
   '30 min extra screen time', 'For Evan, once a week.', null, '{"type":"points","points":150}', 'weekly',
   'a0000000-0000-4000-8000-000000000104', '2026-12-07 06:00-05'),
  ('70000000-0000-4000-8000-000000000103', 'f0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000102',
   'Beach day + boogie boards', 'New boogie boards when we finish Summer of Beaches.', null,
   '{"type":"quest","quest_id":"c0000000-0000-4000-8000-000000000001"}', 'once', null, '2026-11-01 09:00-04');
-- Ice-cream night is added after the stamps (it is a newer reward; see below).

-- Three months of stamps, oldest first. Who went: M = Maya, D = Dan, L = Liam, E = Evan, Bo.
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Celery Fields boardwalk',       '2026-09-06 08:30-04', '{Maya,Dan,Liam,Evan,Bo}', 'Spotted a roseate spoonbill!');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Family pancake breakfast',      '2026-09-12 09:00-04', '{Maya,Dan,Liam,Evan}', 'Evan flipped his first pancake.');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Nathan Benderson Park loop',    '2026-09-13 16:00-04', '{Dan,Liam,Evan}', null, 'maybe');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Gratitude jar night',           '2026-09-17 19:30-04', '{Maya,Dan,Liam,Evan}');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Mote Marine Lab & Aquarium',    '2026-09-20 10:00-04', '{Maya,Dan,Liam,Evan}', 'Sea turtle rescue talk.', 'maybe');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'One-on-one walk',               '2026-09-24 18:00-04', '{Dan,Liam}', 'Liam picked the lake loop.');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Myakka River State Park canopy walk', '2026-09-27 09:00-04', '{Maya,Dan,Liam,Evan}', '11 alligators. Evan counted.');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Taco night',                    '2026-10-02 18:30-04', '{Maya,Dan,Liam,Evan}');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'The Ringling museum and gardens','2026-10-04 13:00-04', '{Maya,Dan,Liam,Evan}', 'Long day; boys got restless.', 'no');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Backyard campout',              '2026-10-10 20:00-04', '{Dan,Liam,Evan,Bo}');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Robinson Preserve tower climb', '2026-10-18 09:30-04', '{Dan,Liam,Evan}');
-- two quiet weeks (streak resets)
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Sunday family dinner',          '2026-11-01 18:00-05', '{Maya,Dan,Liam,Evan}');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Coquina Beach',                 '2026-11-08 10:00-05', '{Maya,Dan,Liam,Evan,Bo}', 'Picnic under the pines.');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Sunday family dinner',          '2026-11-15 18:00-05', '{Maya,Dan,Liam,Evan}');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Drawing night, just us two',    '2026-11-17 16:30-05', '{Maya,Evan}', 'He drew Bo as a dragon.', 'yes', null, 'nudge');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Lido Key Beach',                '2026-11-21 10:00-05', '{Maya,Dan,Liam,Evan}', 'Ice cream at St. Armands after.');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Sunday family dinner',          '2026-11-22 18:00-05', '{Maya,Dan,Liam,Evan}');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Ethiopian lunch at a new spot', '2026-11-28 12:30-05', '{Maya,Dan,Liam,Evan}', 'Liam loved the lentils.');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Sunday family dinner',          '2026-11-29 18:00-05', '{Maya,Dan,Liam,Evan}');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Celery Fields boardwalk',       '2026-12-05 08:30-05', '{Maya,Dan,Liam,Evan,Bo}', 'Climbed the hill for the sunrise.');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Taco night',                    '2026-12-07 18:30-05', '{Maya,Dan,Liam}', 'Evan was at a sleepover.');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'One-on-one walk',               '2026-12-08 07:00-05', '{Dan,Liam}');
select pg_temp.done('f0000000-0000-4000-8000-000000000001', 'Brothers'' backyard challenge', '2026-12-08 16:00-05', '{Liam,Evan}', 'Liam won, Evan wants a rematch.', 'yes', null, 'connection_idea');

-- Ice-cream night: a family-points goal the parents set this week, ~80% of the way there.
insert into public.rewards (id, family_id, created_by, title, description, rule, repeat, for_member, created_at)
select '70000000-0000-4000-8000-000000000104', 'f0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000101',
  'Ice-cream night', 'The whole family goes out for ice cream.',
  jsonb_build_object('type', 'points', 'points', (ceil(total / 0.8 / 100.0) * 100)::int), 'once', null, '2026-12-08 17:00-05'
from public.family_points where family_id = 'f0000000-0000-4000-8000-000000000001';

-- Coming up
select pg_temp.planned('f0000000-0000-4000-8000-000000000001', 'Saturday art class', '2026-12-12 10:00-05', '{Maya,Evan}', 'connection_idea');
select pg_temp.planned('f0000000-0000-4000-8000-000000000001', 'Siesta Key Beach',   '2026-12-13 09:30-05', '{Maya,Dan,Liam,Evan,Bo}', 'nudge', 'Counts toward Summer of Beaches.');

-- Ideas to pick together (with votes) and roots to plant
insert into public.suggestions (id, family_id, kind, activity_id, reason, value_tag, source, for_date, status, plan_id, created_at) values
  ('60000000-0000-4000-8000-000000000101', 'f0000000-0000-4000-8000-000000000001', 'idea',
   pg_temp.a('f0000000-0000-4000-8000-000000000001', 'Celery Fields boardwalk'),
   'Kids love animals; an easy walk with birds everywhere.', 'curiosity', 'ai', '2026-12-13', 'open', null, '2026-12-08 07:00-05'),
  ('60000000-0000-4000-8000-000000000102', 'f0000000-0000-4000-8000-000000000001', 'idea',
   pg_temp.a('f0000000-0000-4000-8000-000000000001', 'Siesta Key Beach'),
   'Counts toward Summer of Beaches: 3 of 5.', null, 'quest', '2026-12-13', 'planned',
   (select id from public.plans where family_id = 'f0000000-0000-4000-8000-000000000001' and status = 'planned'
      and activity_id = pg_temp.a('f0000000-0000-4000-8000-000000000001', 'Siesta Key Beach')), '2026-12-08 07:00-05'),
  ('60000000-0000-4000-8000-000000000103', 'f0000000-0000-4000-8000-000000000001', 'idea',
   pg_temp.a('f0000000-0000-4000-8000-000000000001', 'Mote Marine Lab & Aquarium'),
   'Indoors if it rains; sea turtles and manatees.', 'curiosity', 'ai', '2026-12-13', 'open', null, '2026-12-08 07:00-05'),
  ('60000000-0000-4000-8000-000000000104', 'f0000000-0000-4000-8000-000000000001', 'connection',
   pg_temp.a('f0000000-0000-4000-8000-000000000001', 'Saturday art class'),
   'Evan asked for more time with Mom, and you both picked drawing.', 'kindness', 'ai', '2026-12-12', 'planned',
   (select id from public.plans where family_id = 'f0000000-0000-4000-8000-000000000001' and status = 'planned'
      and activity_id = pg_temp.a('f0000000-0000-4000-8000-000000000001', 'Saturday art class')), '2026-12-06 07:00-05'),
  ('60000000-0000-4000-8000-000000000105', 'f0000000-0000-4000-8000-000000000001', 'connection',
   pg_temp.a('f0000000-0000-4000-8000-000000000001', 'Brothers'' backyard challenge'),
   'You want the boys closer as brothers. Both love the outdoors.', 'kindness', 'ai', null, 'planned',
   (select p.id from public.plans p where p.family_id = 'f0000000-0000-4000-8000-000000000001'
      and p.activity_id = pg_temp.a('f0000000-0000-4000-8000-000000000001', 'Brothers'' backyard challenge')), '2026-12-01 07:00-05'),
  ('60000000-0000-4000-8000-000000000106', 'f0000000-0000-4000-8000-000000000001', 'connection',
   pg_temp.a('f0000000-0000-4000-8000-000000000001', 'Manatee viewing morning'),
   'Animals + water + your value of curiosity.', 'curiosity', 'ai', null, 'open', null, '2026-12-06 07:00-05'),
  ('60000000-0000-4000-8000-000000000107', 'f0000000-0000-4000-8000-000000000001', 'idea',
   pg_temp.a('f0000000-0000-4000-8000-000000000001', 'Beach cleanup morning'),
   'A step toward generosity, and it is at a beach you love.', 'generosity', 'ai', '2026-12-19', 'open', null, '2026-12-08 07:00-05');

insert into public.suggestion_members (suggestion_id, member_id, family_id)
select s, pg_temp.m('f0000000-0000-4000-8000-000000000001', who), 'f0000000-0000-4000-8000-000000000001'
from (values
  ('60000000-0000-4000-8000-000000000104'::uuid, 'Maya'), ('60000000-0000-4000-8000-000000000104'::uuid, 'Evan'),
  ('60000000-0000-4000-8000-000000000105'::uuid, 'Liam'), ('60000000-0000-4000-8000-000000000105'::uuid, 'Evan'),
  ('60000000-0000-4000-8000-000000000106'::uuid, 'Maya'), ('60000000-0000-4000-8000-000000000106'::uuid, 'Dan'),
  ('60000000-0000-4000-8000-000000000106'::uuid, 'Liam'), ('60000000-0000-4000-8000-000000000106'::uuid, 'Evan')
) as v(s, who);

insert into public.suggestion_votes (suggestion_id, member_id, family_id, created_at)
select s, pg_temp.m('f0000000-0000-4000-8000-000000000001', who), 'f0000000-0000-4000-8000-000000000001', '2026-12-08 07:30-05'
from (values
  ('60000000-0000-4000-8000-000000000101'::uuid, 'Liam'), ('60000000-0000-4000-8000-000000000101'::uuid, 'Evan'),
  ('60000000-0000-4000-8000-000000000102'::uuid, 'Liam')
) as v(s, who);

-- Parent insights (December) and connection score history
insert into public.insights (family_id, kind, title, body, status, value_tag, member_id, suggestion_id, period_start) values
  ('f0000000-0000-4000-8000-000000000001', 'value', 'Curiosity', 'Strong: 6 new places since September.', 'strong', 'curiosity', null, null, '2026-12-01'),
  ('f0000000-0000-4000-8000-000000000001', 'value', 'Kindness', 'Good: one-on-ones and the brothers'' challenge.', 'good', 'kindness', null, null, '2026-12-01'),
  ('f0000000-0000-4000-8000-000000000001', 'value', 'Generosity', 'No giving-back in 2 months.', 'gap', 'generosity', null, '60000000-0000-4000-8000-000000000107', '2026-12-01'),
  ('f0000000-0000-4000-8000-000000000001', 'balance', 'Roots', '4 planted this month. Aim for weekly.', 'good', null, null, null, '2026-12-01'),
  ('f0000000-0000-4000-8000-000000000001', 'balance', 'Routes', 'Steady: about one a week.', 'strong', null, null, null, '2026-12-01'),
  ('f0000000-0000-4000-8000-000000000001', 'one_on_one', 'Evan 1:1', 'Last one 3 weeks ago.', 'gap', null, 'a0000000-0000-4000-8000-000000000104', '60000000-0000-4000-8000-000000000104', '2026-12-01'),
  ('f0000000-0000-4000-8000-000000000001', 'try_this', 'Plant a root: Saturday art class with Evan', 'The one-on-one he asked for.', null, 'kindness', 'a0000000-0000-4000-8000-000000000104', '60000000-0000-4000-8000-000000000104', '2026-12-01'),
  ('f0000000-0000-4000-8000-000000000001', 'try_this', 'Plant a root: beach cleanup as a family', 'A step toward generosity.', null, 'generosity', null, '60000000-0000-4000-8000-000000000107', '2026-12-01');

insert into public.connection_scores (family_id, month, score, breakdown) values
  ('f0000000-0000-4000-8000-000000000001', '2026-09-01', 58, '{"roots":5,"routes":5,"one_on_one":1}'),
  ('f0000000-0000-4000-8000-000000000001', '2026-10-01', 61, '{"roots":2,"routes":2,"one_on_one":0}'),
  ('f0000000-0000-4000-8000-000000000001', '2026-11-01', 64, '{"roots":5,"routes":3,"one_on_one":1}'),
  ('f0000000-0000-4000-8000-000000000001', '2026-12-01', 72, '{"roots":3,"routes":1,"one_on_one":1}');

-- Nudges: one acted on, one waiting tonight, one scheduled for the weekend
insert into public.nudges (family_id, kind, title, body, chips, activity_id, suggestion_id, plan_id, scheduled_for, delivered_at, opened_at, response, responded_at) values
  ('f0000000-0000-4000-8000-000000000001', 'root', 'Time to plant a root',
   'Evan asked for more time with Mom. Tonight: 20 minutes of drawing together, just you two.',
   '{"Evan''s wish","Value: kindness","+80 points"}', pg_temp.a('f0000000-0000-4000-8000-000000000001', 'Drawing night, just us two'),
   null, (select p.id from public.plans p where p.family_id = 'f0000000-0000-4000-8000-000000000001' and p.origin = 'nudge' and p.status = 'done' limit 1),
   '2026-11-17 15:30-05', '2026-11-17 15:30-05', '2026-11-17 15:42-05', 'accepted', '2026-11-17 15:43-05'),
  ('f0000000-0000-4000-8000-000000000001', 'root', 'Time to plant a root',
   'Evan asked for more time with Mom. Tonight: 20 minutes of drawing together, just you two.',
   '{"Evan''s wish","Value: kindness","+80 points"}', pg_temp.a('f0000000-0000-4000-8000-000000000001', 'Drawing night, just us two'),
   '60000000-0000-4000-8000-000000000104', null, '2026-12-08 15:30-05', '2026-12-08 15:30-05', null, null, null),
  ('f0000000-0000-4000-8000-000000000001', 'route', 'Ready to set a new route?',
   'Sunday looks sunny and you''re 2 of 5 on Summer of Beaches. Siesta Key is 30 minutes away.',
   '{"Sunny Sunday","Beach quest 2/5",Free}', pg_temp.a('f0000000-0000-4000-8000-000000000001', 'Siesta Key Beach'),
   '60000000-0000-4000-8000-000000000102', null, '2026-12-12 17:00-05', null, null, null, null);

-- Mark the onboarding-era redeemed unlocks as celebrated and redeemed (anything older than this week)
update public.reward_unlocks set celebrated_at = unlocked_at + interval '1 minute', redeemed_at = unlocked_at + interval '2 days'
where family_id = 'f0000000-0000-4000-8000-000000000001' and unlocked_at < '2026-12-07';

-- ===========================================================================
-- 2) The Patel family (Sarasota): just signed up
-- ===========================================================================
insert into public.families (id, name, created_by, created_at, home_area, home_lat, home_lng, max_drive_min, life_stage)
values ('f0000000-0000-4000-8000-000000000002', 'The Patels', 'b0000000-0000-4000-8000-000000000003',
        '2026-12-07 20:15-05', 'Sarasota, FL 34236', 27.33, -82.54, 20, 'little_kids');

insert into public.members (id, family_id, user_id, role, species, display_name, birth_date, avatar_color, setup_done_at, created_at) values
  ('a0000000-0000-4000-8000-000000000201', 'f0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000003', 'parent', null, 'Priya', '1991-01-30', '#7c3aed', '2026-12-07 20:30-05', '2026-12-07 20:15-05'),
  ('a0000000-0000-4000-8000-000000000202', 'f0000000-0000-4000-8000-000000000002', null, 'kid', null, 'Mira', '2022-06-14', '#db2777', null, '2026-12-07 20:20-05'),
  ('a0000000-0000-4000-8000-000000000203', 'f0000000-0000-4000-8000-000000000002', null, 'pet', 'Cat', 'Mango', null, '#ea580c', '2026-12-07 20:21-05', '2026-12-07 20:21-05');

insert into public.family_invites (family_id, email, role, token_hash, invited_by, created_at, expires_at)
values ('f0000000-0000-4000-8000-000000000002', 'arjun.patel@example.com', 'parent',
        encode(extensions.digest(gen_random_uuid()::text, 'sha256'), 'hex'),
        'a0000000-0000-4000-8000-000000000201', '2026-12-07 20:25-05', '2026-12-14 20:25-05');

insert into public.member_context (family_id, member_id, kind, text, source, visibility, created_at) values
  ('f0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000201', 'value', 'Kindness', 'onboarding', 'family', '2026-12-07 20:28-05'),
  ('f0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000201', 'value', 'Health', 'onboarding', 'family', '2026-12-07 20:28-05'),
  ('f0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000201', 'value', 'Creativity', 'onboarding', 'family', '2026-12-07 20:28-05'),
  ('f0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000201', 'priority', 'Time outdoors', 'onboarding', 'parents', '2026-12-07 20:29-05'),
  ('f0000000-0000-4000-8000-000000000002', null, 'routine', 'Mira naps 1-3pm', 'chat', 'family', '2026-12-07 20:18-05'),
  ('f0000000-0000-4000-8000-000000000002', null, 'constraint', 'Up to 20 min drive', 'chat', 'family', '2026-12-07 20:18-05');

insert into public.context_files (family_id, member_id, name) values ('f0000000-0000-4000-8000-000000000002', null, 'family.md');

select pg_temp.planned('f0000000-0000-4000-8000-000000000002', 'Try a new playground', '2026-12-13 10:00-05', '{Priya,Mira}', 'suggestion');
insert into public.suggestions (family_id, kind, activity_id, reason, value_tag, source, for_date, status, plan_id) values
  ('f0000000-0000-4000-8000-000000000002', 'idea', pg_temp.a('f0000000-0000-4000-8000-000000000002', 'Try a new playground'),
   'Your first route: short, free and done before nap time.', 'health', 'library', '2026-12-13', 'planned',
   (select id from public.plans where family_id = 'f0000000-0000-4000-8000-000000000002' limit 1));

-- ===========================================================================
-- 3) The Okafor family (Bradenton): single parent, a teen and a tween
-- ===========================================================================
insert into public.families (id, name, created_by, created_at, home_area, home_lat, home_lng, max_drive_min, life_stage)
values ('f0000000-0000-4000-8000-000000000003', 'The Okafors', 'b0000000-0000-4000-8000-000000000004',
        '2026-09-05 21:00-04', 'Bradenton, FL', 27.50, -82.57, 45, 'mixed');

insert into public.members (id, family_id, user_id, role, display_name, birth_date, avatar_color, setup_done_at, created_at) values
  ('a0000000-0000-4000-8000-000000000301', 'f0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000004', 'parent', 'Grace', '1984-09-18', '#0891b2', '2026-09-05 21:20-04', '2026-09-05 21:00-04'),
  ('a0000000-0000-4000-8000-000000000302', 'f0000000-0000-4000-8000-000000000003', null, 'kid', 'Tobi', '2012-05-03', '#4f46e5', '2026-09-06 10:00-04', '2026-09-05 21:05-04'),
  ('a0000000-0000-4000-8000-000000000303', 'f0000000-0000-4000-8000-000000000003', null, 'kid', 'Ada',  '2015-08-19', '#e11d48', '2026-09-06 10:15-04', '2026-09-05 21:06-04');

insert into public.consents (id, family_id, source, granted_by, scope, granted_at, revoked_at) values
  ('e0000000-0000-4000-8000-000000000301', 'f0000000-0000-4000-8000-000000000003', 'calendar', 'a0000000-0000-4000-8000-000000000301', '{"free_busy_only":true}', '2026-09-05 21:25-04', null),
  ('e0000000-0000-4000-8000-000000000302', 'f0000000-0000-4000-8000-000000000003', 'location', 'a0000000-0000-4000-8000-000000000301', '{"home_area_only":true}', '2026-09-05 21:26-04', '2026-10-20 08:00-04');

insert into public.member_context (family_id, member_id, kind, text, source, visibility, consent_id, about_member, created_at) values
  ('f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000301', 'value', 'Grit', 'onboarding', 'family', null, null, '2026-09-05 21:15-04'),
  ('f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000301', 'value', 'Generosity', 'onboarding', 'family', null, null, '2026-09-05 21:15-04'),
  ('f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000301', 'value', 'Faith', 'onboarding', 'family', null, null, '2026-09-05 21:15-04'),
  ('f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000301', 'priority', 'Family dinners', 'onboarding', 'parents', null, null, '2026-09-05 21:16-04'),
  ('f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000301', 'priority', 'Giving back', 'onboarding', 'parents', null, null, '2026-09-05 21:16-04'),
  ('f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000302', 'interest', 'Basketball', 'onboarding', 'family', null, null, '2026-09-06 10:00-04'),
  ('f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000302', 'interest', 'Cooking', 'onboarding', 'family', null, null, '2026-09-06 10:00-04'),
  ('f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000302', 'dislike', 'Long car rides', 'chat', 'parents', null, null, '2026-09-20 21:00-04'),
  ('f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000303', 'interest', 'Science', 'onboarding', 'family', null, null, '2026-09-06 10:15-04'),
  ('f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000303', 'interest', 'Drawing', 'onboarding', 'family', null, null, '2026-09-06 10:15-04'),
  ('f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000303', 'wish', 'I want more time with Mom', 'onboarding', 'parents', null, 'a0000000-0000-4000-8000-000000000301', '2026-09-06 10:15-04'),
  ('f0000000-0000-4000-8000-000000000003', null, 'routine', 'Church Sunday mornings; basketball Tuesdays and Thursdays', 'calendar', 'family', 'e0000000-0000-4000-8000-000000000301', null, '2026-09-05 21:30-04'),
  ('f0000000-0000-4000-8000-000000000003', null, 'constraint', 'Up to 45 min drive', 'chat', 'family', null, null, '2026-09-05 21:10-04');

insert into public.activities (family_id, kind, title, description, duration_min, cost_level, tags, category, value_tags, energy, place_name) values
  ('f0000000-0000-4000-8000-000000000003', 'root', 'Volunteer at the food bank', 'Sort donations together on a Saturday morning.', 180, 0, '{giving-back}', 'giving_back', '{generosity,kindness}', 1, 'Local food bank'),
  ('f0000000-0000-4000-8000-000000000003', 'root', 'Cook jollof rice together', 'Tobi leads, Ada is sous-chef, Grace tells stories.', 90, 1, '{home,food,family-dinner}', 'at_home', '{gratitude}', 1, null),
  ('f0000000-0000-4000-8000-000000000003', 'root', 'Mom and Ada science night', 'A kitchen experiment, just the two of them.', 45, 0, '{home,science,one-on-one}', 'one_on_one', '{curiosity}', 1, null),
  ('f0000000-0000-4000-8000-000000000003', 'route', 'Pho at a new spot', 'Slurp loudly.', 75, 1, '{food,new-food}', 'food', '{curiosity}', 0, 'Local Vietnamese restaurant'),
  ('f0000000-0000-4000-8000-000000000003', 'route', 'Arepas food truck', 'Friday food truck night.', 60, 1, '{food,new-food}', 'food', '{curiosity}', 0, 'Food truck park'),
  ('f0000000-0000-4000-8000-000000000003', 'route', 'Sushi night out', 'Ada tries eel.', 90, 2, '{food,new-food}', 'food', '{curiosity,grit}', 0, 'Local sushi bar');

insert into public.family_quests (id, family_id, quest_id, started_by, started_at, ends_at, status) values
  ('90000000-0000-4000-8000-000000000301', 'f0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000301', '2026-09-10 08:00-04', '2026-10-25 23:59-04', 'active'),
  ('90000000-0000-4000-8000-000000000302', 'f0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000008', 'a0000000-0000-4000-8000-000000000301', '2026-10-01 08:00-04', '2026-10-31 23:59-04', 'active'),
  ('90000000-0000-4000-8000-000000000303', 'f0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000301', '2026-11-01 08:00-04', '2026-12-31 23:59-05', 'active');

insert into public.rewards (id, family_id, created_by, title, description, rule, repeat, for_member, created_at) values
  ('70000000-0000-4000-8000-000000000301', 'f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000301',
   'Choose the weekend breakfast', 'Two stamps in a week and the kids pick Saturday breakfast.', '{"type":"stamps","count":2}', 'weekly', null, '2026-09-06 09:00-04'),
  ('70000000-0000-4000-8000-000000000302', 'f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000301',
   'New sketchbook', 'For Ada.', '{"type":"points","points":400}', 'once', 'a0000000-0000-4000-8000-000000000303', '2026-09-06 09:00-04'),
  ('70000000-0000-4000-8000-000000000303', 'f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000301',
   'Parking-lot driving lesson', 'For Tobi, when he turns 15.', '{"type":"points","points":1200}', 'once', 'a0000000-0000-4000-8000-000000000302', '2026-09-06 09:00-04');

select pg_temp.done('f0000000-0000-4000-8000-000000000003', 'Cook jollof rice together',      '2026-09-06 17:00-04', '{Grace,Tobi,Ada}');
select pg_temp.done('f0000000-0000-4000-8000-000000000003', 'Pho at a new spot',              '2026-09-12 18:30-04', '{Grace,Tobi,Ada}', 'Tobi: "best soup ever".');
select pg_temp.done('f0000000-0000-4000-8000-000000000003', 'Robinson Preserve tower climb',  '2026-09-13 08:30-04', '{Grace,Ada}', null, 'maybe');
select pg_temp.done('f0000000-0000-4000-8000-000000000003', 'Mom and Ada science night',      '2026-09-17 19:00-04', '{Grace,Ada}', 'Elephant toothpaste. Messy.');
select pg_temp.done('f0000000-0000-4000-8000-000000000003', 'Arepas food truck',              '2026-09-25 19:00-04', '{Grace,Tobi,Ada}');
select pg_temp.done('f0000000-0000-4000-8000-000000000003', 'Volunteer at the food bank',     '2026-09-26 09:00-04', '{Grace,Tobi,Ada}', 'Packed 300 boxes.');
select pg_temp.done('f0000000-0000-4000-8000-000000000003', 'Sushi night out',                '2026-10-03 18:30-04', '{Grace,Tobi,Ada}', 'Ada tried eel. Verdict: no.', 'maybe');
select pg_temp.done('f0000000-0000-4000-8000-000000000003', 'Mote Marine Lab & Aquarium',     '2026-10-10 10:00-04', '{Grace,Tobi,Ada}');
select pg_temp.done('f0000000-0000-4000-8000-000000000003', 'Cook jollof rice together',      '2026-10-18 17:00-04', '{Grace,Tobi,Ada}');
select pg_temp.done('f0000000-0000-4000-8000-000000000003', 'Beach cleanup morning',          '2026-11-07 08:00-05', '{Grace,Tobi,Ada}', '2 bags of trash, 1 crab rescued.');
select pg_temp.done('f0000000-0000-4000-8000-000000000003', 'Mom and Ada science night',      '2026-11-12 19:00-05', '{Grace,Ada}');
select pg_temp.done('f0000000-0000-4000-8000-000000000003', 'Bradenton Riverwalk holiday lights', '2026-11-22 19:00-05', '{Grace,Tobi,Ada}', 'Lights went up early this year.');

-- Museum Month ran out at 1 of 2
update public.family_quests set status = 'expired' where id = '90000000-0000-4000-8000-000000000302';
-- Sketchbook was handed over; weekend breakfasts were enjoyed
update public.reward_unlocks set celebrated_at = unlocked_at + interval '1 minute', redeemed_at = unlocked_at + interval '3 days'
where family_id = 'f0000000-0000-4000-8000-000000000003';

insert into public.insights (family_id, kind, title, body, status, value_tag, member_id, period_start) values
  ('f0000000-0000-4000-8000-000000000003', 'value', 'Generosity', 'Strong: food bank and a beach cleanup.', 'strong', 'generosity', null, '2026-12-01'),
  ('f0000000-0000-4000-8000-000000000003', 'balance', 'Streak', 'Your streak ended 2 weeks ago. One small root this week restarts it.', 'gap', null, null, '2026-12-01'),
  ('f0000000-0000-4000-8000-000000000003', 'one_on_one', 'Tobi 1:1', 'No one-on-one with Tobi yet.', 'gap', null, 'a0000000-0000-4000-8000-000000000302', '2026-12-01');
insert into public.connection_scores (family_id, month, score) values
  ('f0000000-0000-4000-8000-000000000003', '2026-09-01', 66), ('f0000000-0000-4000-8000-000000000003', '2026-10-01', 70),
  ('f0000000-0000-4000-8000-000000000003', '2026-11-01', 63), ('f0000000-0000-4000-8000-000000000003', '2026-12-01', 55);

insert into public.nudges (family_id, kind, title, body, chips, activity_id, scheduled_for, delivered_at, opened_at, response, responded_at) values
  ('f0000000-0000-4000-8000-000000000003', 'root', 'Restart your streak tonight',
   'Cook jollof together: Tobi leads, 90 minutes, no driving.', '{"Tobi loves cooking","+80 points"}',
   pg_temp.a('f0000000-0000-4000-8000-000000000003', 'Cook jollof rice together'),
   '2026-12-07 17:00-05', '2026-12-07 17:00-05', '2026-12-07 18:10-05', 'snoozed', '2026-12-07 18:10-05');

commit;
