// Our passport: level, streak, next reward, points, stamps by category, recent memories.
import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import {
  CATEGORY_LABEL,
  ROOT_CATEGORIES,
  ROUTE_CATEGORIES,
  getFamilyStats,
  getPoints,
  getRewardProgress,
  getStreak,
  listStamps,
  nextReward,
  type Category,
  type Stamp,
} from "@app/shared";
import { Icon } from "../../components/Icon";
import { StampBadge } from "../../components/StampBadge";
import { Avatar, ErrorNote, Overline, ProgressBar, Screen, T } from "../../components/ui";
import { useFamily, useLoad } from "../../lib/app";
import { colors } from "../../lib/theme";

export default function Passport() {
  const router = useRouter();
  const { db, family, members } = useFamily();
  const { data, error } = useLoad(async () => {
    const [stats, streak, rewards, points, stamps] = await Promise.all([
      getFamilyStats(db, family.id),
      getStreak(db, family.id),
      getRewardProgress(db, family.id),
      getPoints(db, family.id),
      listStamps(db, family.id, 200),
    ]);
    return { stats, streak, reward: nextReward(rewards), points, stamps };
  }, [family.id]);

  const counts = new Map<Category, number>();
  for (const s of data?.stamps ?? []) {
    const c = s.plan?.activity?.category;
    if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  const fmt = (n: number) => n.toLocaleString();

  return (
    <Screen>
      <View>
        <T size={14} color={colors.muted}>
          {data
            ? `Family level ${data.stats.level} · ${data.stats.roots_planted} roots planted · ${data.stats.routes_set} routes set`
            : " "}
        </T>
        <T w="bold" size={26} style={{ letterSpacing: -0.5, marginTop: 2 }}>
          Our passport
        </T>
      </View>
      <ErrorNote error={error} />

      {data ? (
        <>
          <View style={[styles.row, { backgroundColor: colors.streakTint, padding: 16, borderRadius: 18 }]}>
            <Icon name="flame" size={26} color={colors.streak} />
            <View style={{ flex: 1 }}>
              <T w="bold" size={16}>
                {data.streak > 0 ? `${data.streak}-week streak` : "Start a streak"}
              </T>
              <T size={13} color={colors.streakText}>
                {data.streak > 0 ? "One stamp a week keeps it going" : "Stamp something this week to start one"}
              </T>
            </View>
          </View>

          {data.reward ? (
            <View style={[styles.row, styles.reward]}>
              <Icon name="gift" size={22} color={colors.coral} />
              <View style={{ flex: 1, gap: 5 }}>
                <T w="bold" size={14}>
                  Next reward: {data.reward.title} · {fmt(data.reward.progress)} / {fmt(data.reward.target)}
                </T>
                <ProgressBar value={data.reward.progress} max={data.reward.target} color={colors.coral} track={colors.coralLine} />
              </View>
            </View>
          ) : null}

          <View style={{ gap: 8 }}>
            <Overline>Points</Overline>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <View style={[styles.pointsTile, { backgroundColor: colors.rootTint, borderColor: colors.rootLine }]}>
                <T w="bold" size={13} color={colors.rootDeep}>
                  {family.name}
                </T>
                <T w="display" size={22} color={colors.rootDark}>
                  {fmt(data.points.family)}
                </T>
              </View>
              {members
                .map((m, i) => ({ m, i }))
                .filter(({ m }) => m.role !== "pet")
                .map(({ m, i }) => (
                  <View key={m.id} style={styles.pointsTile}>
                    <View style={styles.row}>
                      <Avatar member={m} index={i} size={22} />
                      <T w="bold" size={13}>
                        {m.display_name}
                      </T>
                    </View>
                    <T w="display" size={22}>
                      {fmt(data.points.members.find((p) => p.member_id === m.id)?.total ?? 0)}
                    </T>
                  </View>
                ))}
            </ScrollView>
          </View>

          <CategoryGrid title="Roots planted" icon="sprout" color={colors.root} cats={ROOT_CATEGORIES} counts={counts} />
          <CategoryGrid title="Routes set" icon="route" color={colors.route} cats={ROUTE_CATEGORIES} counts={counts} />

          <View style={{ gap: 8 }}>
            <Overline>Recent memories</Overline>
            {data.stamps.length === 0 ? (
              <T size={14} color={colors.ink2}>
                Your first stamp will show up here.
              </T>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                {data.stamps.slice(0, 12).map((s) => (
                  <Memory key={s.id} stamp={s} onPress={() => router.push(`/plan/${s.plan_id}`)} />
                ))}
              </ScrollView>
            )}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

function CategoryGrid({
  title,
  icon,
  color,
  cats,
  counts,
}: {
  title: string;
  icon: "sprout" | "route";
  color: string;
  cats: Category[];
  counts: Map<Category, number>;
}) {
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.row}>
        <Icon name={icon} size={16} color={color} />
        <Overline>{title}</Overline>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {cats.map((c) => {
          const n = counts.get(c) ?? 0;
          return (
            <View key={c} style={styles.catTile}>
              <T w="bold" size={13}>
                {CATEGORY_LABEL[c]}
              </T>
              <View style={{ flexDirection: "row", gap: 3 }}>
                {Array.from({ length: 5 }, (_, i) => (
                  <View
                    key={i}
                    style={[
                      styles.dot,
                      i < n ? { backgroundColor: color } : { borderWidth: 2, borderColor: colors.line },
                    ]}
                  />
                ))}
              </View>
              <T size={11.5} color={colors.muted}>
                {n === 1 ? "1 stamp" : `${n} stamps`}
              </T>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Memory({ stamp, onPress }: { stamp: Stamp; onPress: () => void }) {
  const a = stamp.plan.activity;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ width: 132, gap: 6 }}>
      <View style={{ height: 112, borderRadius: 16, backgroundColor: a.kind === "root" ? "#dcfce7" : "#cffafe", alignItems: "center", justifyContent: "center" }}>
        <StampBadge title={a.place_name ?? a.title} kind={a.kind} category={null} size={92} />
      </View>
      <T w="semibold" size={12.5} numberOfLines={1}>
        {a.title}
      </T>
      {stamp.note ? (
        <T size={12} color={colors.muted} numberOfLines={2}>
          {stamp.note}
        </T>
      ) : null}
      <T size={11.5} color={colors.muted}>
        {new Date(stamp.stamped_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  reward: { padding: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.coral, backgroundColor: colors.coralTint, gap: 12 },
  pointsTile: { minWidth: 110, gap: 4, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  catTile: { flexBasis: "31%", flexGrow: 1, gap: 6, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.line },
  dot: { width: 13, height: 13, borderRadius: 99 },
});
