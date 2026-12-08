-- Applied to app-foundation-dev on 2026-12-08 (not prod yet).
-- 1) Family data requires a real account (guest/anonymous sign-ins can browse ideas only).
-- 2) The AI's notes (family.md, values.md, members/<name>.md) stored encrypted on the server.
--
-- How the notes are protected (v1):
--   * Encrypted with AES-256-GCM by a server function (Supabase Edge Function) using a key held
--     in its secrets, never in the database. The database and its backups only hold ciphertext.
--   * The app never reads these tables directly: all access goes through that server function,
--     which checks family membership (and parent role for writes), decrypts, and calls the AI
--     with a zero-retention setting.
--   * Every save is a new, insert-only revision; saves use the version the editor started from,
--     so two parents editing at once can't silently overwrite each other.
--   * End-to-end encryption (keys only on family devices) is a v2 option once its design is settled.

-- ---------------------------------------------------------------------------
-- 1) Real accounts only for family data
-- ---------------------------------------------------------------------------
create or replace function private.is_real_user()
returns boolean language sql stable set search_path = '' as $$
  select (select auth.uid()) is not null
     and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false;
$$;

create or replace function private.is_family_member(fid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_real_user() and exists (
    select 1 from public.members m
    where m.family_id = fid and m.user_id = (select auth.uid()) and m.status = 'active'
  );
$$;

create or replace function private.is_family_parent(fid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_real_user() and exists (
    select 1 from public.members m
    where m.family_id = fid and m.user_id = (select auth.uid())
      and m.status = 'active' and m.role = 'parent'
  );
$$;

create or replace function public.create_family(family_name text, my_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare fid uuid;
begin
  if not private.is_real_user() then raise exception 'create an account first'; end if;
  insert into public.families (name, created_by) values (family_name, (select auth.uid())) returning id into fid;
  insert into public.members (family_id, user_id, role, display_name)
  values (fid, (select auth.uid()), 'parent', my_name);
  return fid;
end $$;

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
  on conflict (user_id, family_id) do update set status = 'active';
  update public.family_invites set accepted_at = now() where id = inv.id;
  return inv.family_id;
end $$;

-- ---------------------------------------------------------------------------
-- 2) Encrypted notes
-- ---------------------------------------------------------------------------
create table public.context_files (
  id               uuid primary key default gen_random_uuid(),
  family_id        uuid not null references public.families on delete cascade,
  member_id        uuid,                       -- null = about the whole family
  name             text not null check (name ~ '^[a-z0-9_/-]+\.md$'),
  current_version  int not null default 0,     -- 0 = created, nothing saved yet
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  unique nulls not distinct (family_id, member_id, name),
  unique (id, family_id),
  foreign key (member_id, family_id) references public.members (id, family_id) on delete cascade
);
create index context_files_family_idx on public.context_files (family_id);
create index context_files_member_idx on public.context_files (member_id, family_id);

create table public.context_file_revisions (
  file_id      uuid not null,
  version      int not null check (version > 0),
  family_id    uuid not null,
  ciphertext   bytea not null,
  nonce        bytea not null check (octet_length(nonce) = 12),
  alg          text not null default 'aes-256-gcm',
  key_version  int not null default 1,         -- lets us rotate the server key later
  saved_by     uuid,                           -- the member whose action caused the save
  saved_via    text not null check (saved_via in ('ai', 'parent_edit', 'import')),
  created_at   timestamptz not null default now(),
  primary key (file_id, version),
  foreign key (file_id, family_id) references public.context_files (id, family_id) on delete cascade,
  foreign key (saved_by, family_id) references public.members (id, family_id) on delete set null (saved_by)
);
create index context_file_revisions_family_idx on public.context_file_revisions (family_id);
create index context_file_revisions_saved_by_idx on public.context_file_revisions (saved_by, family_id);

-- Revisions are history: never changed or removed except with the whole file.
create or replace function private.block_revision_changes()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'revisions are insert-only';
end $$;
create trigger context_file_revisions_no_update before update on public.context_file_revisions
  for each row execute function private.block_revision_changes();

-- Where a searchable tag came from.
alter table public.member_context
  add column context_file_id uuid references public.context_files on delete set null,
  add column context_file_version int;
create index member_context_file_idx on public.member_context (context_file_id);

-- Deleting a note retires the tags pulled from it.
create or replace function private.retire_tags_for_deleted_file()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update public.member_context set retired_at = now()
    where context_file_id = new.id and retired_at is null;
  end if;
  return new;
end $$;
create trigger context_files_retire_tags after update of deleted_at on public.context_files
  for each row execute function private.retire_tags_for_deleted_file();
create trigger context_files_updated_at before update on public.context_files
  for each row execute function private.set_updated_at();

-- Save a new revision only if nobody else saved since the editor loaded `base_version`.
-- Called by the server function (service role) after it encrypts the new text.
create or replace function public.commit_context_revision(
  p_file_id uuid, p_base_version int, p_ciphertext bytea, p_nonce bytea,
  p_key_version int, p_saved_by uuid, p_saved_via text)
returns int language plpgsql security definer set search_path = '' as $$
declare f public.context_files; new_version int;
begin
  select * into f from public.context_files where id = p_file_id and deleted_at is null for update;
  if not found then raise exception 'note not found'; end if;
  if f.current_version <> p_base_version then
    raise exception 'conflict: note changed since version %', p_base_version using errcode = '40001';
  end if;
  new_version := f.current_version + 1;
  insert into public.context_file_revisions
    (file_id, version, family_id, ciphertext, nonce, key_version, saved_by, saved_via)
  values (p_file_id, new_version, f.family_id, p_ciphertext, p_nonce, p_key_version, p_saved_by, p_saved_via);
  update public.context_files set current_version = new_version where id = p_file_id;
  return new_version;
end $$;
revoke execute on function public.commit_context_revision(uuid, int, bytea, bytea, int, uuid, text) from public, anon, authenticated;
grant execute on function public.commit_context_revision(uuid, int, bytea, bytea, int, uuid, text) to service_role;

-- The app may list which notes exist (names and versions, never content).
create or replace function public.list_context_files(fid uuid)
returns table (id uuid, member_id uuid, name text, current_version int, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.id, f.member_id, f.name, f.current_version, f.updated_at
  from public.context_files f
  where f.family_id = fid and f.deleted_at is null and private.is_family_parent(fid)
  order by f.name;
$$;
revoke execute on function public.list_context_files(uuid) from public, anon;
grant execute on function public.list_context_files(uuid) to authenticated;

-- No direct app access to the note tables at all; only the server function (service role).
alter table public.context_files enable row level security;
alter table public.context_file_revisions enable row level security;
revoke all on public.context_files, public.context_file_revisions from anon, authenticated;
