# Roots & Routes: database

Source of truth: `supabase/migrations/` (files starting `20261208…`). Diagram: canvas "Database schema" page.
Status: v1 applied to **dev** only (2026-12-08). Not on prod yet.

## v1 tables

- **Family:** `families`, `members` (parent · kid · pet; kids/pets need no login), `family_invites`,
  `consents` (per source, optionally per child), `member_context` (searchable tags only).
- **Encrypted AI notes:** `context_files` (which notes exist), `context_file_revisions` (encrypted, insert-only).
- **Loop:** `activities` (family_id null = built-in, read-only; 6 seeded), `plans`, `plan_members`, `stamps`.
- **Points & rewards:** `points_ledger` (insert-only, signed amounts), `rewards`, `reward_unlocks`
  (unique per reward + member + period), view `member_points` (totals).

## Server functions (RPC)

- `create_family(family_name, my_name)`: creates the family and the caller as first parent.
- `accept_invite(invite_token, my_name)`: token is sha256-hashed in `family_invites.token_hash`; email must match.
- `list_context_files(fid)`: parents list note names/versions (never content).
- `commit_context_revision(...)`: service role only; rejects stale `base_version` with SQLSTATE 40001.

## Automatic behavior

- Inserting a `stamps` row awards 10 points to every non-pet member on the plan (once) and marks the plan done.
- Setting `context_files.deleted_at` retires `member_context` tags pulled from that file.
- A plan can only use a built-in activity or one of the family's own.

## Access

RLS on every table via `private.is_family_member(fid)` / `private.is_family_parent(fid)`, which also require a
non-anonymous user. Parents manage members, invites, consents, rewards and tags; any member can plan and stamp.
Stamp photos: private bucket `stamp-photos`, path `<family_id>/<stamp_id>/<file>`.

## Designed, not migrated yet

`quests`, `quest_steps`, `family_quests`, `family_quest_steps`, `connection_ideas`, `insights`, `nudges`.
Parked: pgvector embeddings, analytics `events`, cached points balance, end-to-end encryption (v2).

## Next to build

The server function (Supabase Edge Function) for AI notes: encrypt/decrypt with a key in its secrets,
check membership, call the AI with zero retention, save via `commit_context_revision`.
