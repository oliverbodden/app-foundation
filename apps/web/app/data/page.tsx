"use client";

// Data viewer for Roots & Routes (dev tool, read-only).
// Signs in as a family member and shows what that account can see, so it also
// shows row-level security working: you only ever see your own family.

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { makeSupabase } from "@app/shared";

type Row = Record<string, unknown>;

const DEMO_ACCOUNTS = [
  { email: "maya.rivera@example.com", label: "Maya (Riveras, the canvas family)" },
  { email: "dan.rivera@example.com", label: "Dan (Riveras)" },
  { email: "priya.patel@example.com", label: "Priya (Patels, just signed up)" },
  { email: "grace.okafor@example.com", label: "Grace (Okafors, teen + tween)" },
];

const TABS = [
  "Overview",
  "Family",
  "What we know",
  "Plans & stamps",
  "Points",
  "Quests",
  "Rewards",
  "Ideas",
  "Insights",
  "Nudges",
  "Library",
] as const;
type Tab = (typeof TABS)[number];

export default function DataViewer() {
  const db = useMemo(
    () => makeSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    []
  );
  const [session, setSession] = useState<Session | null>(null);
  const [families, setFamilies] = useState<Row[]>([]);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("Overview");

  useEffect(() => {
    if (!db) return;
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [db]);

  useEffect(() => {
    if (!db || !session) return;
    db.from("families")
      .select("*")
      .order("name")
      .then(({ data }) => {
        setFamilies(data ?? []);
        setFamilyId((data?.[0]?.id as string) ?? null);
      });
  }, [db, session]);

  if (!db) {
    return (
      <div className="viewer">
        <h1>Roots &amp; Routes data</h1>
        <p className="muted">
          Supabase isn&apos;t configured. Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (dev project) in <code>apps/web/.env.local</code>.
        </p>
      </div>
    );
  }

  if (!session) return <SignIn db={db} />;

  const family = families.find((f) => f.id === familyId);

  return (
    <div className="viewer">
      <header className="v-head">
        <div>
          <h1>Roots &amp; Routes data</h1>
          <p className="muted">
            Signed in as {session.user.email}. You see only what this account&apos;s family can see.
          </p>
        </div>
        <div className="v-actions">
          {families.length > 1 && (
            <select value={familyId ?? ""} onChange={(e) => setFamilyId(e.target.value)}>
              {families.map((f) => (
                <option key={String(f.id)} value={String(f.id)}>
                  {String(f.name)}
                </option>
              ))}
            </select>
          )}
          <button className="secondary" onClick={() => db.auth.signOut()}>
            Sign out
          </button>
        </div>
      </header>

      {!family ? (
        <p className="muted">This account isn&apos;t in a family yet.</p>
      ) : (
        <>
          <nav className="v-tabs">
            {TABS.map((t) => (
              <button key={t} className={t === tab ? "on" : ""} onClick={() => setTab(t)}>
                {t}
              </button>
            ))}
          </nav>
          <TabView key={`${familyId}-${tab}`} db={db} family={family} tab={tab} />
        </>
      )}
    </div>
  );
}

function SignIn({ db }: { db: SupabaseClient }) {
  const [email, setEmail] = useState(DEMO_ACCOUNTS[0].email);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
  }

  return (
    <div className="viewer narrow">
      <h1>Roots &amp; Routes data</h1>
      <p className="muted">
        A read-only look at the dev database. Sign in as one of the sample parents (the dev password is in the
        project thread, not in the repo).
      </p>
      <form onSubmit={onSubmit} className="v-signin">
        <select value={email} onChange={(e) => setEmail(e.target.value)}>
          {DEMO_ACCOUNTS.map((a) => (
            <option key={a.email} value={a.email}>
              {a.label}
            </option>
          ))}
        </select>
        <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button type="submit">Sign in</button>
      </form>
      {error && <p className="error">{error}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Loading helpers
// ---------------------------------------------------------------------------

type Loaded = Record<string, Row[] | Row | number | null>;

function useLoad(load: () => Promise<Loaded>) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    load().then(setData, (e: Error) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { data, error };
}

async function rows(q: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<Row[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data as Row[]) ?? [];
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

function TabView({ db, family, tab }: { db: SupabaseClient; family: Row; tab: Tab }) {
  const fid = String(family.id);
  const { data, error } = useLoad(() => loadTab(db, fid, tab));
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;
  return <>{renderTab(tab, family, data)}</>;
}

async function loadTab(db: SupabaseClient, fid: string, tab: Tab): Promise<Loaded> {
  const members = await rows(db.from("members").select("*").eq("family_id", fid).order("created_at"));
  const base: Loaded = { members };
  switch (tab) {
    case "Overview": {
      const [stats, fpoints, mpoints, streak] = await Promise.all([
        rows(db.from("family_stats").select("*").eq("family_id", fid)),
        rows(db.from("family_points").select("*").eq("family_id", fid)),
        rows(db.from("member_points").select("*").eq("family_id", fid)),
        db.rpc("family_streak", { fid }),
      ]);
      return { ...base, stats: stats[0] ?? null, fpoints: fpoints[0] ?? null, mpoints, streak: (streak.data as number) ?? 0 };
    }
    case "Family": {
      const [invites, consents, files] = await Promise.all([
        rows(db.from("family_invites").select("email, role, created_at, expires_at, accepted_at, revoked_at").eq("family_id", fid)),
        rows(db.from("consents").select("source, subject_member, granted_by, scope, granted_at, revoked_at").eq("family_id", fid)),
        rows(db.rpc("list_context_files", { fid })),
      ]);
      return { ...base, invites, consents, files };
    }
    case "What we know":
      return {
        ...base,
        context: await rows(
          db.from("member_context")
            .select("member_id, about_member, kind, text, source, visibility, confidence, created_at, last_confirmed_at, retired_at")
            .eq("family_id", fid)
            .order("kind")
        ),
      };
    case "Plans & stamps":
      return {
        ...base,
        plans: await rows(
          db.from("plans")
            .select("id, scheduled_for, status, origin, picked_by, note, activities(title, kind, category), plan_members(member_id), stamps(stamped_at, note, would_repeat)")
            .eq("family_id", fid)
            .order("scheduled_for", { ascending: false })
        ),
      };
    case "Points":
      return {
        ...base,
        ledger: await rows(
          db.from("points_ledger")
            .select("created_at, member_id, amount, kind, source, period_key, stamp_id, family_quest_id")
            .eq("family_id", fid)
            .order("created_at", { ascending: false })
            .limit(500)
        ),
        values: await rows(db.from("point_values").select("*").order("amount", { ascending: false })),
      };
    case "Quests":
      return {
        ...base,
        quests: await rows(
          db.from("family_quests")
            .select("id, status, started_at, ends_at, completed_at, for_member, quests(title, kind, description, target_count, bonus_points, quest_steps(position, activities(title))), family_quest_steps(counted_at, activities(title))")
            .eq("family_id", fid)
            .order("started_at", { ascending: false })
        ),
      };
    case "Rewards": {
      const [rewards, progress, unlocks] = await Promise.all([
        rows(db.from("rewards").select("id, title, description, rule, cost_points, repeat, for_member, active, created_at").eq("family_id", fid)),
        rows(db.rpc("reward_progress", { fid })),
        rows(db.from("reward_unlocks").select("reward_id, member_id, period_key, unlocked_at, celebrated_at, redeemed_at").eq("family_id", fid).order("unlocked_at", { ascending: false })),
      ]);
      return { ...base, rewards, progress, unlocks };
    }
    case "Ideas":
      return {
        ...base,
        suggestions: await rows(
          db.from("suggestions")
            .select("id, kind, reason, value_tag, source, for_date, status, activities(title, kind, points, place_name), suggestion_members(member_id), suggestion_votes(member_id)")
            .eq("family_id", fid)
            .order("created_at", { ascending: false })
        ),
      };
    case "Insights": {
      const [insights, scores] = await Promise.all([
        rows(db.from("insights").select("period_start, kind, title, body, status, value_tag, member_id").eq("family_id", fid).order("period_start", { ascending: false })),
        rows(db.from("connection_scores").select("month, score, breakdown").eq("family_id", fid).order("month")),
      ]);
      return { ...base, insights, scores };
    }
    case "Nudges":
      return {
        ...base,
        nudges: await rows(
          db.from("nudges")
            .select("scheduled_for, kind, title, body, chips, delivered_at, opened_at, response, activities(title)")
            .eq("family_id", fid)
            .order("scheduled_for", { ascending: false })
        ),
      };
    case "Library": {
      const [activities, quests] = await Promise.all([
        rows(db.from("activities").select("title, kind, category, family_id, duration_min, cost_level, energy, points, value_tags, tags, place_name, region").order("kind").order("title")),
        rows(db.from("quests").select("title, kind, target_count, match_tags, match_category, distinct_activities, kid_pick, duration_days, bonus_points, family_id").order("title")),
      ]);
      return { ...base, activities, quests };
    }
  }
}

function renderTab(tab: Tab, family: Row, d: Loaded): ReactNode {
  const members = d.members as Row[];
  const name = (id: unknown) => (id ? String(members.find((m) => m.id === id)?.display_name ?? "?") : "Whole family");
  const names = (list: unknown) => ((list as Row[]) ?? []).map((x) => name(x.member_id)).join(", ");

  switch (tab) {
    case "Overview": {
      const s = (d.stats as Row) ?? {};
      const fp = (d.fpoints as Row) ?? {};
      const mp = d.mpoints as Row[];
      return (
        <>
          <section className="cards">
            <Card label="Family level" value={s.level} />
            <Card label="Family points" value={fp.total ?? 0} />
            <Card label="Roots planted" value={s.roots_planted} />
            <Card label="Routes set" value={s.routes_set} />
            <Card label="Week streak" value={d.streak as number} />
          </section>
          <h2>Family</h2>
          <Table
            rows={[family]}
            cols={["name", "home_area", "max_drive_min", "life_stage", "timezone", "created_at"]}
          />
          <h2>Members and personal points</h2>
          <Table
            rows={members.map((m) => {
              const p = mp.find((x) => x.member_id === m.id);
              return { ...m, points: m.role === "pet" ? "—" : (p?.total ?? 0), roots: p?.roots ?? "", routes: p?.routes ?? "" };
            })}
            cols={["display_name", "role", "species", "birth_date", "points", "roots", "routes", "setup_done_at", "user_id"]}
            fmt={{ user_id: (v) => (v ? "has login" : "no login") }}
          />
        </>
      );
    }
    case "Family":
      return (
        <>
          <h2>Members</h2>
          <Table rows={members} cols={["display_name", "role", "species", "birth_date", "status", "setup_done_at", "user_id"]} fmt={{ user_id: (v) => (v ? "has login" : "no login") }} />
          <h2>Invites</h2>
          <Table rows={d.invites as Row[]} cols={["email", "role", "created_at", "expires_at", "accepted_at", "revoked_at"]} />
          <h2>Connected sources (consents)</h2>
          <Table rows={d.consents as Row[]} cols={["source", "subject_member", "granted_by", "scope", "granted_at", "revoked_at"]} fmt={{ subject_member: (v) => (v ? name(v) : "everyone"), granted_by: name }} />
          <h2>AI notes (names only; contents are encrypted)</h2>
          <Table rows={d.files as Row[]} cols={["name", "member_id", "current_version", "updated_at"]} fmt={{ member_id: name }} />
        </>
      );
    case "What we know":
      return (
        <>
          <p className="muted">Tags shown on &quot;What we know&quot;. No member = a fact about the whole family.</p>
          <Table rows={d.context as Row[]} cols={["member_id", "kind", "text", "about_member", "source", "visibility", "confidence", "last_confirmed_at", "retired_at"]} fmt={{ member_id: name, about_member: (v) => (v ? name(v) : "") }} />
        </>
      );
    case "Plans & stamps":
      return (
        <Table
          rows={(d.plans as Row[]).map((p) => {
            const a = (p.activities as Row) ?? {};
            const st = p.stamps as Row | Row[] | null;
            const stamp = Array.isArray(st) ? st[0] : st;
            return {
              when: p.scheduled_for,
              activity: a.title,
              kind: a.kind,
              category: a.category,
              status: p.status,
              who: names(p.plan_members),
              origin: p.origin,
              picked_by: p.picked_by ? name(p.picked_by) : "",
              stamp_note: stamp?.note ?? "",
              again: stamp?.would_repeat ?? "",
            };
          })}
          cols={["when", "activity", "kind", "category", "status", "who", "origin", "picked_by", "stamp_note", "again"]}
        />
      );
    case "Points":
      return (
        <>
          <h2>How points work</h2>
          <Table rows={d.values as Row[]} cols={["label", "amount", "key"]} />
          <h2>Ledger (newest first)</h2>
          <p className="muted">Each stamp pays every person who went and the family once (rows marked Whole family).</p>
          <Table rows={d.ledger as Row[]} cols={["created_at", "member_id", "amount", "kind", "source", "period_key"]} fmt={{ member_id: name }} />
        </>
      );
    case "Quests":
      return (
        <>
          {(d.quests as Row[]).map((fq) => {
            const q = (fq.quests as Row) ?? {};
            const steps = (fq.family_quest_steps as Row[]) ?? [];
            const counted = steps.map((x) => String(((x.activities as Row) ?? {}).title));
            const stops = ((q.quest_steps as Row[]) ?? [])
              .sort((a, b) => Number(a.position) - Number(b.position))
              .map((x) => String(((x.activities as Row) ?? {}).title));
            return (
              <section key={String(fq.id)} className="quest">
                <h3>
                  {String(q.title)} <span className={`pill ${String(q.kind)}`}>{String(q.kind)}</span>{" "}
                  <span className="pill">{String(fq.status)}</span>
                </h3>
                <p className="muted">
                  {String(q.description ?? "")} · {steps.length}/{String(q.target_count)}
                  {fq.for_member ? ` · ${name(fq.for_member)}'s pick` : ""}
                  {Number(q.bonus_points) > 0 ? ` · +${String(q.bonus_points)} when done` : ""}
                  {fq.ends_at ? ` · ends ${fmtDate(fq.ends_at)}` : ""}
                </p>
                <Progress value={steps.length} max={Number(q.target_count)} />
                {counted.length > 0 && <p>Stamps that counted: {counted.join(", ")}</p>}
                {stops.length > 0 && <p className="muted">Still to visit: {stops.filter((s) => !counted.includes(s)).join(", ") || "none"}</p>}
              </section>
            );
          })}
          {(d.quests as Row[]).length === 0 && <p className="muted">No quests started.</p>}
        </>
      );
    case "Rewards": {
      const progress = d.progress as Row[];
      const unlocks = d.unlocks as Row[];
      return (
        <>
          {(d.rewards as Row[]).map((r) => {
            const p = progress.find((x) => x.reward_id === r.id) ?? {};
            return (
              <section key={String(r.id)} className="quest">
                <h3>
                  {String(r.title)} {p.unlocked ? <span className="pill root">Unlocked!</span> : null}
                </h3>
                <p className="muted">
                  {name(r.for_member)} · {describeRule(r)} · repeats {String(r.repeat)}
                </p>
                <Progress value={Number(p.progress ?? 0)} max={Number(p.target ?? 1)} />
              </section>
            );
          })}
          <h2>Unlock history</h2>
          <Table
            rows={unlocks.map((u) => ({ ...u, reward: (d.rewards as Row[]).find((r) => r.id === u.reward_id)?.title }))}
            cols={["reward", "member_id", "period_key", "unlocked_at", "celebrated_at", "redeemed_at"]}
            fmt={{ member_id: name }}
          />
        </>
      );
    }
    case "Ideas":
      return (
        <Table
          rows={(d.suggestions as Row[]).map((s) => {
            const a = (s.activities as Row) ?? {};
            return {
              type: s.kind === "connection" ? "Root to plant" : "Idea",
              activity: a.title,
              kind: a.kind,
              why_it_fits: s.reason,
              for: names(s.suggestion_members) || "everyone",
              votes: ((s.suggestion_votes as Row[]) ?? []).length,
              voters: names(s.suggestion_votes),
              points: a.points ?? "",
              value: s.value_tag,
              status: s.status,
              for_date: s.for_date,
            };
          })}
          cols={["type", "activity", "kind", "why_it_fits", "for", "votes", "voters", "points", "value", "status", "for_date"]}
        />
      );
    case "Insights": {
      const scores = d.scores as Row[];
      return (
        <>
          <section className="cards">
            {scores.map((s) => (
              <Card key={String(s.month)} label={`Connection score ${String(s.month).slice(0, 7)}`} value={s.score} />
            ))}
          </section>
          <Table rows={d.insights as Row[]} cols={["period_start", "kind", "title", "body", "status", "value_tag", "member_id"]} fmt={{ member_id: (v) => (v ? name(v) : "") }} />
        </>
      );
    }
    case "Nudges":
      return (
        <Table
          rows={(d.nudges as Row[]).map((n) => ({ ...n, activity: ((n.activities as Row) ?? {}).title }))}
          cols={["scheduled_for", "kind", "title", "body", "chips", "activity", "delivered_at", "opened_at", "response"]}
        />
      );
    case "Library":
      return (
        <>
          <h2>Activities (built-in and this family&apos;s own)</h2>
          <Table rows={d.activities as Row[]} cols={["title", "kind", "category", "family_id", "duration_min", "cost_level", "energy", "points", "value_tags", "tags", "place_name"]} fmt={{ family_id: (v) => (v ? "family" : "built-in") }} />
          <h2>Quests</h2>
          <Table rows={d.quests as Row[]} cols={["title", "kind", "target_count", "match_tags", "match_category", "distinct_activities", "kid_pick", "duration_days", "bonus_points", "family_id"]} fmt={{ family_id: (v) => (v ? "family" : "built-in") }} />
        </>
      );
  }
}

// ---------------------------------------------------------------------------
// Small components
// ---------------------------------------------------------------------------

function describeRule(r: Row): string {
  const rule = (r.rule as Row | null) ?? { type: "points", points: r.cost_points };
  if (rule.type === "points") return `${String(rule.points)} points`;
  if (rule.type === "stamps") return `${String(rule.count)} ${rule.kind ? String(rule.kind) + " " : ""}stamps`;
  return "finish a quest";
}

function Card({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="card">
      <div className="card-value">{value === null || value === undefined ? "—" : String(value)}</div>
      <div className="card-label">{label}</div>
    </div>
  );
}

function Progress({ value, max }: { value: number; max: number }) {
  const pct = Math.max(0, Math.min(100, (value / (max || 1)) * 100));
  return (
    <div className="progress" title={`${value} / ${max}`}>
      <div style={{ width: `${pct}%` }} />
      <span>
        {value} / {max}
      </span>
    </div>
  );
}

function fmtDate(v: unknown): string {
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? String(v) : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function fmtCell(v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "object") return JSON.stringify(v);
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
    const d = new Date(v);
    return d.toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  }
  return String(v);
}

function Table({ rows, cols, fmt = {} }: { rows: Row[]; cols: string[]; fmt?: Record<string, (v: unknown) => string> }) {
  if (!rows || rows.length === 0) return <p className="muted">Nothing here.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c}>{c.replace(/_/g, " ")}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {cols.map((c) => (
                <td key={c}>{fmt[c] ? fmt[c](r[c]) : fmtCell(r[c])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">{rows.length} rows</p>
    </div>
  );
}
