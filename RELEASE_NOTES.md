# Release notes

What changed in Roots & Routes, newest first, in plain language. Every pull request adds an entry here
(see the rule in `CLAUDE.md`). Each entry says what you can do now, what changed behind the scenes,
what's not done yet, and which database it touched.

<!--
Template for a new entry (copy above the newest one):

## YYYY-MM-DD · Short title in plain words (PR #N)

**What you can do now**
- ...

**Behind the scenes**
- ...

**Not yet**
- ...

**Database:** none / applied to dev / applied to dev and prod.
**Try it:** Vercel preview link
-->

## 2026-12-09 · Open the app in Expo Go (PR #6)

**What you can do now**
- Open the phone app in Expo Go from the App Store or Play Store. From a computer with the repo: `npm install`,
  add `apps/mobile/.env` (copy `.env.example`, use the dev Supabase URL and key), run `npm run mobile:tunnel`,
  then scan the QR code with your phone's camera (iPhone) or with Expo Go (Android).

**Behind the scenes**
- Upgraded the phone app from Expo SDK 54 to SDK 58 (React Native 0.88, React 19.3), the only version store
  Expo Go opens. The web app moved to React 19.3 too so both share one copy.

**Not yet**
- A standalone app in the stores (that needs an Expo/EAS account and store accounts).

**Database:** none.

## 2026-12-09 · Open the phone app from a link (PR #5)

**What you can do now**
- Open the phone app in your phone's browser: add `/app` to any Vercel preview link of the web app (for example
  the preview link on this PR). Sign in as a sample parent with the dev password. No installs needed.
- Every future PR gets the same link, so you can try changes before merging.

**Behind the scenes**
- The web app's build now also builds the phone app for the browser and serves it at `/app`, using the same
  Supabase settings as the preview (the dev database).

**Not yet**
- Expo Go: the version in the app stores only opens apps on the newest Expo version, and ours is older. Upgrading
  is the next PR.

**Database:** none.
**Try it:** the Vercel preview link on this PR, plus `/app`.

## 2026-12-09 · The everyday loop in the phone app (PR #4)

**What you can do now**
- Open the phone app, sign in as a sample parent (Maya, Dan, Priya or Grace) and use the everyday loop on the
  dev sample data:
  - **Today:** pick "Plant a root" or "Set a route", say how much time, budget and energy you have, see your
    streak, active quests and what's coming up.
  - **Ideas:** three picks that fit right now, with "Why it fits" from the family's suggestions and their votes.
    Shuffle for three more. Too-far places sink to the bottom.
  - **Set a route / plant a root:** choose who's going (kids and pets on the parent's phone) and when, then see the
    plan with directions, a "Bring" checklist and a tip.
  - **Stamp it:** "We did it!" asks who went, one line to remember it by, and "Would you do it again?". The
    celebration shows the points everyone earned, the streak, quest progress and any reward that just unlocked.
  - **Passport:** family level, roots planted and routes set, streak, next reward, points for the family and each
    person, stamps by category and recent memories.
- Screenshots: `docs/roots-routes/screens/`.

**Behind the scenes**
- The loop's data code lives in the shared package (`packages/shared/src/loop.ts`), so the web app can reuse it.
- The app never writes points: stamping inserts one row and the database awards points, quest steps, the streak
  bonus and reward unlocks, then the app reads back what happened. Checked on dev as Maya (row-level security on):
  a Siesta Key stamp gave +50 to the family and to each person who went, +30 for Summer of Beaches (now 3 of 5),
  and nothing for Bo the dog. That test was rolled back.
- Sign-in is remembered on the phone. The app uses the brand fonts (Fraunces, DM Sans) and the canvas colors.
- The app can also run in a browser (`npx expo start --web`), which is how the screenshots were taken.

**Not yet**
- Sign up and "create your family" (comes with onboarding), photos on stamps, voting on ideas, the Quests and
  Rewards screens, Add to calendar, nudges. Drive times are estimates from the family's rounded home point.

**Database:** none (uses the dev schema and sample data from PR #3).
**Try it:** in `apps/mobile`, copy `.env.example` to `.env` with the dev project's URL and anon key, run
`npm run mobile:tunnel` from the repo root and open it in Expo Go. Ask for the dev password in the project thread.

## 2026-12-08 · Full database, sample families and a data viewer (PR #3)

**What you can do now**
- Open `/data` on the preview link and sign in as a sample parent to browse everything the app stores:
  the family, what we know, plans and stamps, points, quests, rewards, ideas and votes, roots to plant,
  parent insights and nudges.
- Three sample families: the Riveras from the design canvas (Evan, Liam, Bo the dog, Summer of Beaches 2/5,
  Celery Fields, Siesta Key, Mote Marine), the Patels (just signed up, partner invite pending) and the Okafors
  (a teen and a tween, a finished quest, a lost streak).

**Behind the scenes**
- Every journey screen now has a place in the database: point values (+80 root, +50 route, +30 quest step,
  +25 weekly streak), family points next to personal points, whole-family rewards that unlock on their own,
  "Would you do it again?" on stamps, family-wide facts (free Sundays, 30 min drive), home area, quests,
  idea votes with "Why it fits", roots to plant, parent insights, connection score and nudges.
- Stamping does all the scoring in the database: points, quest progress, streak bonus and reward unlocks.
  The sample data was loaded through that same logic, so the numbers you see are what it computed.
- Parents can no longer attach a login to a family member directly; that only happens through sign-up or an invite.
- A small follow-up fix lets an idea have no value tag (found while loading the sample data).

**Assumptions you can change**
- Points go once to the family and separately to each person who went.
- Rewards are milestones: they unlock and stay unlocked. Points are never spent.
- Kids use a parent's phone for now. The account is created at "Get started", before the AI chat.

**Not yet**
- No real app screens; the viewer is read-only. The AI notes server function isn't built.

**Database:** two migrations applied to dev, plus sample data on dev. Not on prod.
**Try it:** https://app-foundation-git-claude-project-thread-z32ngy-oliver-d94f.vercel.app/data

## 2026-12-08 · Release notes start here (PR #2)

**What you can do now**
- Follow the project's progress in this file. Every pull request adds a short entry.

**Behind the scenes**
- `CLAUDE.md` now asks every session to update this file in each pull request.

**Not yet**
- No app screens for Roots & Routes yet. Next up: a dev-only schema update that closes the gaps found in
  the schema review (point values, whole-family rewards, stamp ratings, family-wide facts, home area).

**Database:** none.

## 2026-12-08 · Handoff docs for Claude Code and claude.ai

**What you can do now**
- Nothing new in the app. The product, brand, schema notes and a decisions log now live in the repo
  (`CLAUDE.md` and `docs/roots-routes/`), so every session starts from the same page.

**Database:** none.

## 2026-12-08 · Encrypted AI notes and real accounts for family data

**Behind the scenes**
- The AI's notes about your family are stored encrypted. The app can only see note names, never their contents.
- Family data now needs a real account. Guests can browse the built-in ideas but can't create a family.

**Not yet**
- The server function that reads and writes the notes (and talks to the AI) isn't built.

**Database:** applied to dev. Not on prod.

## 2026-12-08 · First Roots & Routes database

**Behind the scenes**
- Tables for families, members (parents, kids, pets), partner invites, consents, the idea library,
  plans, stamps, points and rewards, each locked to its own family.
- Stamping a plan gives everyone who went points and marks the plan done.
- Six built-in ideas to start with (three roots, three routes).

**Database:** applied to dev. Not on prod.
