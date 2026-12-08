# Roots & Routes: database

Source of truth: `supabase/migrations/` (files starting `20261208…`). Diagram: canvas "Database schema" page.
Status: v1 + full schema applied to **dev** only (2026-12-08). Not on prod yet.

## Tables

- **Family:** `families` (+ coarse home area, rounded home point, max drive, stage of life), `members`
  (parent · kid · pet; kids/pets need no login; `setup_done_at`), `family_invites`, `consents`,
  `member_context` (searchable tags; `member_id` null = whole-family fact; `about_member` for wishes like
  "more time with Mom"; kinds value/priority/interest/dislike/constraint/wish/routine/place/fact; source can be `ratings`).
- **Encrypted AI notes:** `context_files` (which notes exist), `context_file_revisions` (encrypted, insert-only).
- **Loop:** `activities` (family_id null = built-in; category, value_tags, energy 0-2, bring list, tip, points override,
  public place address/lat/lng/region), `plans` (+ `picked_by`, `calendar_event_id`), `plan_members`,
  `stamps` (+ `would_repeat` yes/maybe/no).
- **Quests:** `quests` (built-in or family; counts matching stamps up to `target_count` by kind/tags/category,
  optional distinct places, kid pick, duration, bonus), `quest_steps` (suggested stops), `family_quests`
  (a family's run of a quest), `family_quest_steps` (each stamp that counted; server-written).
- **Points & rewards:** `point_values` (root 80, route 50, quest step 30, weekly streak 25), `points_ledger`
  (insert-only; `member_id` null = family points), `rewards` (`for_member` null = whole family; rule shapes below),
  `reward_unlocks` (`member_id` null = whole family; `celebrated_at`, `redeemed_at`).
  Views: `member_points`, `family_points`, `family_stats` (roots planted, routes set, level).
- **Ideas & roots to plant:** `suggestions` (kind idea | connection, "Why it fits" reason, value), `suggestion_members`
  (who it's for), `suggestion_votes`.
- **Insights:** `insights` (parents only), `connection_scores` (monthly).
- **Nudges:** `nudges` (scheduled pop-ups with chips and response), `push_tokens` (per user).

Reward rules (`rewards.rule`): `{"type":"points","points":1500}`, `{"type":"stamps","count":3,"kind":"root"}`
(kind optional), `{"type":"quest","quest_id":"…"}`. `repeat` once/weekly/monthly sets the counting window.
Rewards are milestones: nothing is spent.

## Server functions (RPC)

- `create_family(family_name, my_name)`: creates the family and the caller as first parent.
- `accept_invite(invite_token, my_name)`: token is sha256-hashed in `family_invites.token_hash`; email must match;
  re-joining takes the invite's role.
- `list_context_files(fid)`: parents list note names/versions (never content).
- `commit_context_revision(...)`: service role only; rejects stale `base_version` with SQLSTATE 40001.
- `reward_progress(fid)`: progress bars (progress, target, unlocked this period) for each reward.
- `family_streak(fid)`: current weekly streak.

## Automatic behavior

- Inserting a `stamps` row: every non-pet member on the plan earns the activity's points (or the default for its kind),
  and the family earns them once; the plan is marked done; matching active quests advance (+30 per step for each person
  and the family, bonus to everyone when finished); a weekly streak of 2+ weeks pays the family +25 once per week;
  rewards whose goal is met unlock. Times use `stamped_at`, so back-dated stamps work.
- Setting `context_files.deleted_at` retires `member_context` tags pulled from that file.
- A plan can only use a built-in activity or one of the family's own; same for a family quest.
- Starting a family quest without `ends_at` sets it from the quest's `duration_days`.

## Access

RLS on every table via `private.is_family_member(fid)` / `private.is_family_parent(fid)`, which also require a
non-anonymous user. Parents manage members, invites, consents, rewards and tags; any member can plan, stamp,
start quests and vote. Parents can't attach a login to a member (only `create_family` / `accept_invite` do).
Server-only writes: points, quest progress, reward unlocks, suggestions, insights, scores, nudges.
Insights and scores are parents-only. Stamp photos: private bucket `stamp-photos`, path `<family_id>/<stamp_id>/<file>`.

## Sample data (dev only)

`supabase/seed/roots_routes_sample.sql`: the Riveras (canvas family), Patels (just signed up), Okafors (teen + tween).
Demo parent logins use `@example.com`; the dev password is not in the repo. Browse it at `/data` in the web app.

## Parked

pgvector embeddings, analytics `events`, cached points balance, end-to-end encryption (v2), weather source for nudges,
kid device logins.

## Next to build

Sign up + create family screens, then the loop (see the build order in the schema review). The AI notes server
function needs the encryption key and Claude API key through a secure form.
