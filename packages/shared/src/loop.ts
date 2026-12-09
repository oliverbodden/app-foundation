// Roots & Routes everyday loop: ideas -> plan -> stamp -> points -> passport.
// Shared by the phone app and the web app. All reads and writes go through
// row-level security as the signed-in parent; points, streaks, quest progress
// and reward unlocks are written by database triggers, never from here.

import type { SupabaseClient } from "@supabase/supabase-js";

export type Kind = "root" | "route";
export type Role = "parent" | "kid" | "pet";

export type Family = {
  id: string;
  name: string;
  home_area: string | null;
  home_lat: number | null;
  home_lng: number | null;
  max_drive_min: number | null;
  timezone: string;
};

export type Member = {
  id: string;
  family_id: string;
  user_id: string | null;
  role: Role;
  species: string | null;
  display_name: string;
  avatar_color: string | null;
  status: "active" | "removed";
};

export type Category =
  | "at_home"
  | "one_on_one"
  | "giving_back"
  | "outdoors"
  | "water"
  | "food"
  | "culture"
  | "active";

export type Activity = {
  id: string;
  family_id: string | null;
  kind: Kind;
  title: string;
  description: string;
  duration_min: number | null;
  cost_level: number;
  min_age: number | null;
  max_age: number | null;
  tags: string[];
  place_name: string | null;
  category: Category | null;
  value_tags: string[];
  energy: number | null;
  bring: string[];
  tip: string | null;
  points: number | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  season: string | null;
};

export type Plan = {
  id: string;
  family_id: string;
  activity_id: string;
  scheduled_for: string | null;
  status: "planned" | "done" | "skipped";
  origin: string;
  note: string | null;
  created_at: string;
  completed_at: string | null;
  activity: Activity;
  plan_members: { member_id: string }[];
};

export type Stamp = {
  id: string;
  plan_id: string;
  note: string | null;
  place_name: string | null;
  would_repeat: "yes" | "maybe" | "no" | null;
  stamped_at: string;
  plan: { activity: Pick<Activity, "id" | "title" | "kind" | "category" | "place_name"> };
};

export type Suggestion = {
  id: string;
  activity_id: string;
  reason: string;
  value_tag: string | null;
  status: string;
  votes: number;
};

// Product language for categories (the passport grid uses these, in this order).
export const ROOT_CATEGORIES: Category[] = ["at_home", "one_on_one", "giving_back"];
export const ROUTE_CATEGORIES: Category[] = ["outdoors", "water", "food", "culture", "active"];
export const CATEGORY_LABEL: Record<Category, string> = {
  at_home: "At home",
  one_on_one: "One-on-one",
  giving_back: "Giving back",
  outdoors: "Outdoors",
  water: "Water",
  food: "Food",
  culture: "Culture",
  active: "Active",
};

// Defaults if point_values can't be read; the database is the source of truth.
export const DEFAULT_POINTS: Record<Kind, number> = { root: 80, route: 50 };

// ---------------------------------------------------------------------------
// "Right now we have…" filters on Today
// ---------------------------------------------------------------------------
export type TimeChoice = "short" | "half" | "day";
export type BudgetChoice = "free" | "low" | "any";
export type EnergyChoice = "chill" | "some" | "go";
export type Filters = { time: TimeChoice; budget: BudgetChoice; energy: EnergyChoice };
export const DEFAULT_FILTERS: Filters = { time: "short", budget: "free", energy: "some" };

const TIME_MAX: Record<TimeChoice, number> = { short: 120, half: 300, day: 24 * 60 };
const BUDGET_MAX: Record<BudgetChoice, number> = { free: 0, low: 1, any: 3 };
const ENERGY_TARGET: Record<EnergyChoice, number> = { chill: 0, some: 1, go: 2 };

/** Rough drive time in minutes from the family's rounded home point (~55 km/h average, roads 1.3x straight line). */
export function driveMinutes(family: Family | null, a: Pick<Activity, "lat" | "lng">): number | null {
  if (!family?.home_lat || !family?.home_lng || a.lat == null || a.lng == null) return null;
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(Number(a.lat) - Number(family.home_lat));
  const dLng = toRad(Number(a.lng) - Number(family.home_lng));
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(Number(family.home_lat))) * Math.cos(toRad(Number(a.lat))) * Math.sin(dLng / 2) ** 2;
  const km = 2 * R * Math.asin(Math.sqrt(h)) * 1.3; // roads aren't straight
  return Math.max(5, Math.round(((km / 55) * 60) / 5) * 5);
}

/**
 * Scores an activity against the filters. Higher is better. Filters are soft so
 * there are always ideas to show; a too-far place is the only hard cut.
 */
export function scoreActivity(a: Activity, f: Filters, family: Family | null, suggested: boolean): number {
  let s = 0;
  const dur = a.duration_min ?? 60;
  s += dur <= TIME_MAX[f.time] ? 3 : -3;
  s += a.cost_level <= BUDGET_MAX[f.budget] ? 2 : -2;
  if (a.energy != null) s += 2 - Math.abs(a.energy - ENERGY_TARGET[f.energy]) * 1.5;
  const drive = driveMinutes(family, a);
  if (drive != null && family?.max_drive_min && drive > family.max_drive_min) s -= 5;
  if (suggested) s += 2;
  return s;
}

export function costLabel(level: number): string {
  return level === 0 ? "Free" : "$".repeat(level);
}

export function durationLabel(min: number | null): string {
  if (!min) return "Any time";
  if (min <= 60) return "About an hour";
  if (min <= 120) return "1–2 hrs";
  if (min <= 180) return "2–3 hrs";
  if (min <= 300) return "Half day";
  return "All day";
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------
const ACTIVITY_COLS =
  "id,family_id,kind,title,description,duration_min,cost_level,min_age,max_age,tags,place_name,category,value_tags,energy,bring,tip,points,address,lat,lng,season";

function check<T>(res: { data: unknown; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data as T;
}

/** The family the signed-in parent belongs to (the first one, if several), with its members. */
export async function loadMyFamily(
  db: SupabaseClient,
  userId: string
): Promise<{ family: Family; members: Member[]; me: Member } | null> {
  const mine = check(
    await db.from("members").select("family_id").eq("user_id", userId).eq("status", "active").limit(1)
  ) as { family_id: string }[];
  if (!mine.length) return null;
  const fid = mine[0].family_id;
  const [family, members] = await Promise.all([
    db
      .from("families")
      .select("id,name,home_area,home_lat,home_lng,max_drive_min,timezone")
      .eq("id", fid)
      .single()
      .then(check<Family>),
    db
      .from("members")
      .select("id,family_id,user_id,role,species,display_name,avatar_color,status")
      .eq("family_id", fid)
      .eq("status", "active")
      .order("created_at")
      .then(check<Member[]>),
  ]);
  const me = members.find((m) => m.user_id === userId)!;
  return { family, members, me };
}

export async function listActivities(db: SupabaseClient, kind?: Kind): Promise<Activity[]> {
  let q = db.from("activities").select(ACTIVITY_COLS).is("retired_at", null);
  if (kind) q = q.eq("kind", kind);
  return check(await q.order("title")) as Activity[];
}

export async function getActivity(db: SupabaseClient, id: string): Promise<Activity> {
  return check(await db.from("activities").select(ACTIVITY_COLS).eq("id", id).single()) as Activity;
}

/** Open "idea" suggestions with their "Why it fits" and vote counts. */
export async function listOpenSuggestions(db: SupabaseClient, familyId: string): Promise<Suggestion[]> {
  const rows = check(
    await db
      .from("suggestions")
      .select("id,activity_id,reason,value_tag,status,suggestion_votes(count)")
      .eq("family_id", familyId)
      .eq("kind", "idea")
      .eq("status", "open")
  ) as (Omit<Suggestion, "votes"> & { suggestion_votes: { count: number }[] })[];
  return rows.map(({ suggestion_votes, ...s }) => ({ ...s, votes: suggestion_votes?.[0]?.count ?? 0 }));
}

const PLAN_COLS = `id,family_id,activity_id,scheduled_for,status,origin,note,created_at,completed_at,
  activity:activities(${ACTIVITY_COLS}),plan_members(member_id)`;

export async function listUpcomingPlans(db: SupabaseClient, familyId: string): Promise<Plan[]> {
  return check(
    await db
      .from("plans")
      .select(PLAN_COLS)
      .eq("family_id", familyId)
      .eq("status", "planned")
      .is("deleted_at", null)
      .order("scheduled_for", { ascending: true, nullsFirst: false })
      .limit(10)
  ) as unknown as Plan[];
}

export async function getPlan(db: SupabaseClient, id: string): Promise<Plan> {
  return check(await db.from("plans").select(PLAN_COLS).eq("id", id).single()) as unknown as Plan;
}

export async function getStreak(db: SupabaseClient, familyId: string): Promise<number> {
  const { data, error } = await db.rpc("family_streak", { fid: familyId });
  if (error) throw error;
  return (data as number | null) ?? 0;
}

export type ActiveQuest = {
  id: string;
  title: string;
  kind: Kind;
  target: number;
  done: number;
  ends_at: string | null;
};

export async function listActiveQuests(db: SupabaseClient, familyId: string): Promise<ActiveQuest[]> {
  const rows = check(
    await db
      .from("family_quests")
      .select("id,ends_at,quest:quests(title,kind,target_count),family_quest_steps(count)")
      .eq("family_id", familyId)
      .eq("status", "active")
      .order("started_at", { ascending: false })
  ) as unknown as {
    id: string;
    ends_at: string | null;
    quest: { title: string; kind: Kind; target_count: number };
    family_quest_steps: { count: number }[];
  }[];
  return rows.map((r) => ({
    id: r.id,
    title: r.quest.title,
    kind: r.quest.kind,
    target: r.quest.target_count,
    done: r.family_quest_steps?.[0]?.count ?? 0,
    ends_at: r.ends_at,
  }));
}

export type FamilyStats = { roots_planted: number; routes_set: number; stamps: number; level: number };

export async function getFamilyStats(db: SupabaseClient, familyId: string): Promise<FamilyStats> {
  const row = check(
    await db
      .from("family_stats")
      .select("roots_planted,routes_set,stamps,level")
      .eq("family_id", familyId)
      .maybeSingle()
  ) as FamilyStats | null;
  return row ?? { roots_planted: 0, routes_set: 0, stamps: 0, level: 1 };
}

export type PointsSummary = {
  family: number;
  members: { member_id: string; total: number }[];
};

export async function getPoints(db: SupabaseClient, familyId: string): Promise<PointsSummary> {
  const [fam, mem] = await Promise.all([
    db.from("family_points").select("total").eq("family_id", familyId).maybeSingle().then(check<{ total: number } | null>),
    db.from("member_points").select("member_id,total").eq("family_id", familyId).then(check<{ member_id: string; total: number }[]>),
  ]);
  return { family: fam?.total ?? 0, members: mem ?? [] };
}

export type RewardProgress = {
  id: string;
  title: string;
  for_member: string | null;
  progress: number;
  target: number;
  unlocked: boolean;
};

export async function getRewardProgress(db: SupabaseClient, familyId: string): Promise<RewardProgress[]> {
  const [progress, rewards] = await Promise.all([
    db.rpc("reward_progress", { fid: familyId }).then(check<{ reward_id: string; progress: number; target: number; unlocked: boolean }[]>),
    db
      .from("rewards")
      .select("id,title,for_member")
      .eq("family_id", familyId)
      .eq("active", true)
      .is("deleted_at", null)
      .then(check<{ id: string; title: string; for_member: string | null }[]>),
  ]);
  const byId = new Map(rewards.map((r) => [r.id, r]));
  return (progress ?? [])
    .filter((p) => byId.has(p.reward_id))
    .map((p) => ({ ...byId.get(p.reward_id)!, progress: p.progress, target: p.target, unlocked: p.unlocked }));
}

/** The next whole-family reward to work toward: not yet unlocked, closest to done. */
export function nextReward(list: RewardProgress[]): RewardProgress | null {
  const open = list.filter((r) => !r.unlocked && r.target > 0 && r.for_member == null);
  open.sort((a, b) => b.progress / b.target - a.progress / a.target);
  return open[0] ?? null;
}

export async function listStamps(db: SupabaseClient, familyId: string, limit = 50): Promise<Stamp[]> {
  return check(
    await db
      .from("stamps")
      .select("id,plan_id,note,place_name,would_repeat,stamped_at,plan:plans(activity:activities(id,title,kind,category,place_name))")
      .eq("family_id", familyId)
      .order("stamped_at", { ascending: false })
      .limit(limit)
  ) as unknown as Stamp[];
}

// ---------------------------------------------------------------------------
// Writes: plan and stamp. Everything else follows from database triggers.
// ---------------------------------------------------------------------------
export type NewPlan = {
  familyId: string;
  activityId: string;
  createdBy: string; // member id of the signed-in parent
  memberIds: string[]; // who's going
  scheduledFor: Date | null;
  suggestionId?: string | null;
};

export async function createPlan(db: SupabaseClient, p: NewPlan): Promise<string> {
  if (!p.memberIds.length) throw new Error("Pick at least one person who's going");
  const plan = check(
    await db
      .from("plans")
      .insert({
        family_id: p.familyId,
        activity_id: p.activityId,
        created_by: p.createdBy,
        scheduled_for: p.scheduledFor?.toISOString() ?? null,
        origin: p.suggestionId ? "suggestion" : "manual",
        origin_id: p.suggestionId ?? null,
      })
      .select("id")
      .single()
  ) as { id: string };
  const { error } = await db
    .from("plan_members")
    .insert(p.memberIds.map((member_id) => ({ plan_id: plan.id, member_id, family_id: p.familyId })));
  if (error) {
    // Don't leave a plan with nobody on it.
    await db.from("plans").update({ deleted_at: new Date().toISOString() }).eq("id", plan.id);
    throw error;
  }
  if (p.suggestionId) {
    await db.from("suggestions").update({ status: "planned", plan_id: plan.id }).eq("id", p.suggestionId);
  }
  return plan.id;
}

/** Updates who went before stamping (people often change on the day). */
export async function setPlanMembers(db: SupabaseClient, plan: Plan, memberIds: string[]): Promise<void> {
  if (!memberIds.length) throw new Error("Pick at least one person who went");
  const current = new Set(plan.plan_members.map((m) => m.member_id));
  const next = new Set(memberIds);
  const add = memberIds.filter((id) => !current.has(id));
  const remove = [...current].filter((id) => !next.has(id));
  if (add.length) {
    const { error } = await db
      .from("plan_members")
      .insert(add.map((member_id) => ({ plan_id: plan.id, member_id, family_id: plan.family_id })));
    if (error) throw error;
  }
  if (remove.length) {
    const { error } = await db.from("plan_members").delete().eq("plan_id", plan.id).in("member_id", remove);
    if (error) throw error;
  }
}

export type NewStamp = {
  plan: Plan;
  note: string | null;
  wouldRepeat: "yes" | "maybe" | "no" | null;
};

export type StampResult = {
  stampId: string;
  points: number; // what each person who went (and the family) earned for the stamp itself
  questSteps: { title: string; done: number; target: number; finished: boolean }[];
  questPoints: number; // quest step and finish bonus points, for each person and the family
  streakBonus: number; // family only
  streak: number;
  unlocked: { title: string }[];
};

/**
 * Stamps a plan. The database trigger awards points, marks the plan done,
 * advances quests, pays the weekly streak and unlocks rewards; this reads
 * back what happened so the celebration screen can show it.
 */
export async function stampPlan(db: SupabaseClient, s: NewStamp): Promise<StampResult> {
  const stamp = check(
    await db
      .from("stamps")
      .insert({
        family_id: s.plan.family_id,
        plan_id: s.plan.id,
        note: s.note?.trim() || null,
        would_repeat: s.wouldRepeat,
        place_name: s.plan.activity.place_name,
      })
      .select("id,stamped_at")
      .single()
  ) as { id: string; stamped_at: string };

  const [ledger, questSteps, unlocks, streak] = await Promise.all([
    db
      .from("points_ledger")
      .select("amount,source,family_quest_id,period_key")
      .eq("family_id", s.plan.family_id)
      .is("member_id", null)
      .eq("created_at", stamp.stamped_at)
      .then(check<{ amount: number; source: string; family_quest_id: string | null; period_key: string | null }[]>),
    db
      .from("family_quest_steps")
      .select("family_quest:family_quests(id,status,quest:quests(title,target_count),family_quest_steps(count))")
      .eq("stamp_id", stamp.id)
      .then(
        check<
          {
            family_quest: {
              id: string;
              status: string;
              quest: { title: string; target_count: number };
              family_quest_steps: { count: number }[];
            };
          }[]
        >
      ),
    db
      .from("reward_unlocks")
      .select("reward:rewards(title)")
      .eq("family_id", s.plan.family_id)
      .eq("unlocked_at", stamp.stamped_at)
      .then(check<{ reward: { title: string } }[]>),
    getStreak(db, s.plan.family_id),
  ]);

  const stampPts = (ledger ?? []).filter((l) => l.source === "stamp").reduce((n, l) => n + l.amount, 0);
  const questPoints = (ledger ?? []).filter((l) => l.source === "quest").reduce((n, l) => n + l.amount, 0);
  const streakBonus = (ledger ?? []).filter((l) => l.source === "streak").reduce((n, l) => n + l.amount, 0);
  return {
    stampId: stamp.id,
    points: stampPts || s.plan.activity.points || DEFAULT_POINTS[s.plan.activity.kind],
    questSteps: (questSteps ?? []).map((q) => ({
      title: q.family_quest.quest.title,
      done: q.family_quest.family_quest_steps?.[0]?.count ?? 0,
      target: q.family_quest.quest.target_count,
      finished: q.family_quest.status === "completed",
    })),
    questPoints,
    streakBonus,
    streak,
    unlocked: (unlocks ?? []).map((u) => ({ title: u.reward.title })),
  };
}
