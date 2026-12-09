# Decisions log

Newest first. One line per decision: date, what, why. Add to this whenever a future session needs to know.

- 2026-12-09: Phone app upgraded to Expo SDK 58 (React Native 0.88, React 19.3; web on React 19.3 too) so store
  Expo Go can open it. Keep the SDK current: store Expo Go drops older SDKs.
- 2026-12-09: The phone app's browser build is served by the web app at `/app` on every Vercel preview, so the app can
  be tried from a phone link. Expo Go from the stores only supports the newest SDK (58); upgrading from 54 is next.
- 2026-12-09: Everyday loop built in the phone app (Today, Ideas, plan, Stamp, Passport) on the dev sample data.
  Ideas rank the family's open suggestions and the library by the "Right now we have…" choices (soft scoring, so there
  are always three; a place past the family's max drive sinks). Kids and pets are picked on the parent's phone; pets
  can go but don't score. "Who went?" can change at stamp time. Bottom tabs are Today, Ideas, Passport for now
  (Quests comes with its screens). Sign-in only; sign-up arrives with onboarding.
- 2026-12-08: Full schema on dev (quests, suggestions/roots to plant, insights, nudges, point values, family points).
  Assumptions from the schema review's recommendations, pending Oliver's OK: (1) points go once to the family and
  separately to each person who went; (2) rewards are milestones that stay unlocked, points are never spent;
  (3) kids use a parent's phone in v1; (4) account is created at "Get started", before the AI chat.
  Also assumed: weekly streak bonus goes to the family only; family level = 1 + stamps / 4; weeks are ISO weeks in UTC.
- 2026-12-08: Sample families seeded on dev only; demo logins use @example.com and a dev password kept out of the repo
  (the repo is public). `/data` in the web app is a read-only viewer that signs in as a family member.
- 2026-12-08: Work is tracked in `RELEASE_NOTES.md`: one plain-language entry per PR, newest first (Oliver's request).
- 2026-12-08: Repo is the shared memory between Claude Code and claude.ai: `CLAUDE.md` + `docs/roots-routes/`.
- 2026-12-08: Building moves to Claude Code; product/design stays in claude.ai (design canvas).
- 2026-12-08: Family data requires a real account; guests (anonymous sign-in) can only browse built-in ideas.
- 2026-12-08: AI notes are encrypted server-side (AES-256-GCM, key in the server function's secrets), not end-to-end.
  Why: the AI step reads plaintext on the server anyway, so E2EE added complexity without much protection in v1.
  E2EE (device keys, approval, rotation) is a v2 option.
- 2026-12-08: Schema reviewed by 3 independent reviewers + 1 on encryption; agreed fixes applied (family_id on every
  table with composite FKs, idempotent points/unlocks, text+check instead of enums, invites, consent tracking).
- 2026-12-08: v1 schema applied to Supabase dev on branch `feature/roots-routes`.
- 2026-12-07: Logo mark = solid sprout (S2), single color `#16a34a`; wordmark in Fraunces. Main lockup not chosen yet.
- 2026-12-07: Name = Roots & Routes; vocabulary "plant a root" / "set a route".
- 2026-12-07: Lot planner dropped (parked on `feature/lot-planner`).
