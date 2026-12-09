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
