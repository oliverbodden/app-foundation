// Today: pick plant a root or set a route, say what we have right now, see what's coming up.
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import {
  getStreak,
  listActiveQuests,
  listUpcomingPlans,
  type Kind,
  type Plan,
} from "@app/shared";
import { Icon } from "../../components/Icon";
import { Avatar, Card, ErrorNote, OutlineButton, Overline, PrimaryButton, ProgressBar, Screen, Segmented, T } from "../../components/ui";
import { useFamily, useLoad } from "../../lib/app";
import { whenLabel } from "../../lib/format";
import { colors, kindColor, kindText, kindTint } from "../../lib/theme";

export default function Today() {
  const router = useRouter();
  const { db, family, members, me, kind, setKind, filters, setFilters } = useFamily();
  const [showMe, setShowMe] = useState(false);

  const { data, error } = useLoad(
    async () => {
      const [streak, quests, plans] = await Promise.all([
        getStreak(db, family.id),
        listActiveQuests(db, family.id),
        listUpcomingPlans(db, family.id),
      ]);
      return { streak, quests, plans };
    },
    [family.id]
  );

  const day = new Date().toLocaleDateString(undefined, { weekday: "long" });
  const meIndex = members.findIndex((m) => m.id === me.id);

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <T size={14} color={colors.muted}>
              {day} · {family.name}
            </T>
            {data && data.streak > 0 ? (
              <>
                <Icon name="flame" size={15} color={colors.streak} />
                <T w="semibold" size={14} color={colors.streakText}>
                  {data.streak}-week streak
                </T>
              </>
            ) : null}
          </View>
          <T w="bold" size={26} style={{ letterSpacing: -0.5, marginTop: 2 }}>
            What's next for us?
          </T>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="My account" onPress={() => setShowMe((v) => !v)}>
          <Avatar member={me} index={meIndex} size={44} />
        </Pressable>
      </View>

      {showMe ? (
        <View style={styles.meRow}>
          <T size={14} color={colors.ink2} style={{ flex: 1 }}>
            Signed in as {me.display_name}
          </T>
          <OutlineButton label="Sign out" onPress={() => db.auth.signOut()} />
        </View>
      ) : null}

      <View style={{ flexDirection: "row", gap: 10 }}>
        <KindCard kind="root" selected={kind === "root"} onPress={() => setKind("root")} />
        <KindCard kind="route" selected={kind === "route"} onPress={() => setKind("route")} />
      </View>

      <Card>
        <T w="bold" size={16}>
          Right now we have…
        </T>
        <Segmented
          label="Time"
          value={filters.time}
          onChange={(time) => setFilters({ ...filters, time })}
          options={[
            { value: "short", label: "1–2 hrs" },
            { value: "half", label: "Half day" },
            { value: "day", label: "All day" },
          ]}
        />
        <Segmented
          label="Budget"
          value={filters.budget}
          onChange={(budget) => setFilters({ ...filters, budget })}
          options={[
            { value: "free", label: "Free" },
            { value: "low", label: "$" },
            { value: "any", label: "$$+" },
          ]}
        />
        <Segmented
          label="Energy"
          value={filters.energy}
          onChange={(energy) => setFilters({ ...filters, energy })}
          options={[
            { value: "chill", label: "Chill" },
            { value: "some", label: "Some" },
            { value: "go", label: "Let's go" },
          ]}
        />
      </Card>

      {data?.quests.map((q) => (
        <View key={q.id} style={[styles.quest, { backgroundColor: kindTint[q.kind] }]}>
          <Icon name="flag" size={20} color={kindColor[q.kind]} />
          <View style={{ flex: 1, gap: 5 }}>
            <T w="bold" size={14}>
              {q.title} · {q.done} of {q.target}
            </T>
            <ProgressBar
              value={q.done}
              max={q.target}
              color={kindColor[q.kind]}
              track={q.kind === "route" ? colors.routeLine : "#dcfce7"}
            />
          </View>
        </View>
      ))}

      <PrimaryButton
        label={kind === "route" ? "Show us 3 routes" : "Show us 3 roots"}
        icon={kind === "route" ? "route" : "sprout"}
        onPress={() => router.navigate("/ideas")}
      />

      <ErrorNote error={error} />

      {data && data.plans.length > 0 ? (
        <View style={{ gap: 8, marginTop: 6 }}>
          <Overline>Coming up</Overline>
          {data.plans.map((p) => (
            <PlanRow key={p.id} plan={p} onPress={() => router.push(`/plan/${p.id}`)} />
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

function KindCard({ kind, selected, onPress }: { kind: Kind; selected: boolean; onPress: () => void }) {
  const isRoot = kind === "root";
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[
        styles.kind,
        selected && { borderWidth: 2.5, borderColor: kindColor[kind], backgroundColor: kindTint[kind] },
      ]}
    >
      <Icon name={isRoot ? "sprout" : "route"} size={26} color={kindColor[kind]} strokeWidth={2} />
      <T w="bold" size={16}>
        {isRoot ? "Plant a root" : "Set a route"}
      </T>
      <T size={12.5} color={colors.muted} style={{ lineHeight: 17 }}>
        {isRoot ? "Grow closer at home or one-on-one" : "Go explore somewhere together"}
      </T>
    </Pressable>
  );
}

function PlanRow({ plan, onPress }: { plan: Plan; onPress: () => void }) {
  const k = plan.activity.kind;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.planRow}>
      <View style={[styles.planIcon, { backgroundColor: kindTint[k] }]}>
        <Icon name={k === "root" ? "sprout" : "route"} size={20} color={kindColor[k]} />
      </View>
      <View style={{ flex: 1 }}>
        <T w="bold" size={15}>
          {plan.activity.title}
        </T>
        <T size={13} color={kindText[k]}>
          {whenLabel(plan.scheduled_for)} · {plan.plan_members.length} going
        </T>
      </View>
      <View style={{ transform: [{ rotate: "180deg" }] }}>
        <Icon name="back" size={18} color={colors.muted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  kind: {
    flex: 1,
    alignItems: "flex-start",
    gap: 6,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  quest: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16 },
  planRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
  },
  planIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  meRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.soft },
});
