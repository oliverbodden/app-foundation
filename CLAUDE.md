# CLAUDE.md

Guidance for Claude (Claude Code and claude.ai chats) working in this repo. Read this first, then the
docs it points to. Keep it short and current: if something here is wrong, fix it in the same PR.

## What this is

**Roots & Routes**: a gamified family-activities app (web + iOS/Android). Families "plant a root"
(time that grows the family core at home) and "set a route" (adventures out in the world), collect
passport stamps, earn points, unlock rewards parents set up, and get AI suggestions tailored to each
member. Built on this repo's app foundation (Next.js + Expo monorepo + Supabase).

The `feature/lot-planner` branch is an unrelated, parked experiment (Google Maps lot planner).
Don't merge it or build on it.

## Where things are

```
apps/web/          Next.js 16 (App Router), deployed on Vercel
apps/mobile/       Expo SDK 58 + expo-router (iOS/Android)
packages/shared/   @app/shared: types, data access, validation used by both apps
supabase/migrations/  Database schema; the source of truth for the DB
docs/roots-routes/    Product, brand, schema notes and the decisions log (start here)
```

- Product and screens: `docs/roots-routes/product.md`
- Brand (logo, colors, fonts): `docs/roots-routes/brand.md`
- Database: `docs/roots-routes/schema.md` (summary) and `supabase/migrations/` (truth)
- Decisions log: `docs/roots-routes/decisions.md` (append, newest first)
- Release notes: `RELEASE_NOTES.md` (one entry per PR, newest first)
- Design canvas (journey, logo, lockups, schema diagram), claude.ai only:
  https://claude.ai/artifact/SQ4viSjcMEqEUwuVNUCMU7

## Commands

```bash
npm install
npm run web          # web dev server
npm run mobile       # Expo (use mobile:tunnel from a cloud environment)
npm run typecheck    # all workspaces
npm run build:web    # also builds the phone app for the browser, served at /app
```

Every Vercel preview serves the phone app at `<preview-url>/app` (built by `apps/web/scripts/build-phone-app.mjs`).

## Environments

| Stage | Hosting | Database |
| --- | --- | --- |
| Preview (every PR) | Vercel preview URL | Supabase `app-foundation-dev` |
| Production (`main`) | https://app-foundation-ten.vercel.app | Supabase `app-foundation-prod` |

Env vars live in Vercel and in local `.env` files (see the `.env.example` files). Never commit secrets.
Both Supabase projects are shared with the parked lot planner for now (free plan allows two).

## Rules

- **Branches and PRs.** Work on a feature branch, open a PR, let Vercel build a preview. Never push to `main` directly.
- **Database changes** go in a new file in `supabase/migrations/` (timestamped, never edit an applied one).
  Apply to **dev** first and note it in the file's first line. **Ask before applying anything to prod.**
- **Every table is family-scoped with row-level security.** Use `private.is_family_member(family_id)` /
  `private.is_family_parent(family_id)` in policies. Family data requires a real (non-anonymous) account.
- **Points and reward unlocks are written only by the server** (triggers / server functions), never by app code.
- **AI notes** (`context_files`, `context_file_revisions`) are never read by the app directly. Only the server
  function reads and writes them: it encrypts (AES-256-GCM, key in its secrets), checks membership, and calls the
  AI with zero retention. Saves must pass the version they started from (`commit_context_revision`).
- **Kids' data:** no exact locations, no raw photos except ones attached to a stamp, consent per child and source.
- Use the product's language in UI copy: "Plant a root", "Set a route", "Passport", "Stamp".
- **Release notes.** Every PR adds an entry at the top of `RELEASE_NOTES.md`, in plain language for a non-developer:
  what you can do now, behind the scenes, not yet, and which database it touched. Use the template in that file.

## Handing off between Claude Code and claude.ai

The repo is the shared memory. When you make or learn a decision that a future session needs
(product, design, schema, infrastructure), add a dated line to `docs/roots-routes/decisions.md`
and update the relevant doc in the same PR. Pull before starting work.
