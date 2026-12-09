# Roots & Routes: product

Tagline: **Grow closer. Go further.**

## The idea

A family app that helps parents and kids spend better time together, based on where the family is in life.
Two kinds of activity, used everywhere in the app:

- **Plant a root** (green, sprout icon): time that grows the family core. One-on-ones, at-home rituals,
  living your values, giving back.
- **Set a route** (teal, path icon): adventures out in the world. Outings, trips, quests.

Points, stamps, quests and insights count both, and nudges suggest whichever the family needs more of.

## Core features

1. **AI onboarding, different for parents and kids.** Parents share their values and priorities in raising kids;
   kids share interests. Optional context from photos, calendar and location (with consent). Context is kept
   and refined over time.
2. **Family members**: parents (with accounts), kids (usually no account), pets. A second parent joins by invite.
3. **Cross-member correlation**: the AI suggests "roots to plant" between two specific members.
4. **The loop**: ideas → plan (who's going, when) → stamp when done (photo, note) → points.
5. **Passport** of stamps, and **quests** that chain activities.
6. **Rewards**: parents set rewards (point cost or a rule like "3 roots this week") that unlock automatically.
7. **Parent insights**: what to do better.
8. **Nudges**: pop-ups recommending "plant a root" or "set a route".

## Journey (21 screens on the design canvas, "Family Adventures journey" page)

1. Set up the family: Welcome, Talk (AI onboarding), Values, AddFamily, KidSetup, Connect, Learned
2. Everyday loop: Home, Ideas, Plan, Stamp, Passport
3. Quests and rewards: Quests, QuestDetail, Rewards
4. Connection and insights: Family, Connections ("Roots to plant"), Insights, Memory
5. Nudges: NudgeRoot, NudgeRoute

Canvas: https://claude.ai/artifact/SQ4viSjcMEqEUwuVNUCMU7

## Built so far (phone app)

Everyday loop: Today, Ideas, plan (Set a route / Plant a root), Stamp + celebration, Passport. Screenshots in
`docs/roots-routes/screens/`. Data code in `packages/shared/src/loop.ts`.

## v1 scope

Family + invites, AI notes (server-encrypted), the root/route loop, points and rewards.
Later: quests, connection ideas, insights, nudges (tables on dev since 2026-12-08; no screens yet).
