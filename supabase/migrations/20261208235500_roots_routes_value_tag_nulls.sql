-- Applied to app-foundation-dev on 2026-12-08 (not prod yet).
-- Fix: an empty value_tag (null) on suggestions/insights failed the values check, because
-- array[null] <@ array[...] is false in Postgres. Ignore nulls when checking values.
create or replace function private.valid_values(v text[])
returns boolean language sql immutable set search_path = '' as $$
  select array_remove(v, null) <@ array['curiosity','kindness','faith','generosity','health','gratitude',
                                        'independence','grit','creativity','respect']::text[];
$$;
