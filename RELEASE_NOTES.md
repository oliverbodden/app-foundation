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

## 2026-12-08 · Release notes start here (this PR)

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
