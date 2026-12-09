// Stamp it: who went, one line to remember it by, would you do it again.
// Then celebrate what the database awarded: points, streak, quest steps, rewards.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View, } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getPlan, setPlanMembers, stampPlan, type StampResult } from "@app/shared";
import { Icon, type IconName } from "../../components/Icon";
import { StampBadge } from "../../components/StampBadge";
import { ErrorNote, IconButton, Loading, MemberPicker, Overline, PrimaryButton, T } from "../../components/ui";
import { useFamily, useLoad } from "../../lib/app";
import { colors, fonts } from "../../lib/theme";

type Repeat = "yes" | "maybe" | "no";

export default function StampScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { db, members, bump } = useFamily();
  const { data: plan, error } = useLoad(() => getPlan(db, id), [id]);
  const [went, setWent] = useState<Set<string> | null>(null);
  const [note, setNote] = useState("");
  const [repeat, setRepeat] = useState<Repeat | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [result, setResult] = useState<StampResult | null>(null);

  useEffect(() => {
    if (plan && !went) setWent(new Set(plan.plan_members.map((m) => m.member_id)));
  }, [plan, went]);

  if (error) {
    return (
      <SafeAreaView style={{ flex: 1, padding: 20 }}>
        <ErrorNote error={error} />
      </SafeAreaView>
    );
  }
  if (!plan || !went) return <Loading />;
  const a = plan.activity;
  const isRoute = a.kind === "route";

  async function save() {
    setBusy(true);
    setSaveError(null);
    try {
      await setPlanMembers(db, plan!, [...went!]);
      setResult(await stampPlan(db, { plan: plan!, note, wouldRepeat: repeat }));
      bump();
    } catch (e) {
      setSaveError(e);
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    const scorers = members.filter((m) => went.has(m.id) && m.role !== "pet").length;
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.white }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 36, gap: 18, alignItems: "center" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name={isRoute ? "route" : "sprout"} size={18} color={isRoute ? colors.route : colors.root} strokeWidth={2.2} />
            <T w="bold" size={15} color={isRoute ? colors.routeText : colors.rootDark}>
              {isRoute ? "Route complete!" : "Root planted!"}
            </T>
          </View>
          <StampBadge title={a.place_name ?? a.title} kind={a.kind} category={a.category} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10, marginTop: 8 }}>
            <Chip label={`+${result.points} points${scorers > 1 ? " each" : ""}`} bg={colors.coralTint} color={colors.coralText} />
            {result.streak > 0 ? (
              <Chip label={`${result.streak}-week streak`} icon="flame" bg={colors.streakTint} color={colors.streakText} iconColor={colors.streak} />
            ) : null}
            {result.streakBonus > 0 ? (
              <Chip label={`+${result.streakBonus} streak bonus`} bg={colors.streakTint} color={colors.streakText} />
            ) : null}
          </View>

          {result.questSteps.map((q) => (
            <Banner
              key={q.title}
              icon="flag"
              tint={colors.routeTint}
              iconColor={colors.route}
              title={q.finished ? `${q.title} finished!` : `${q.title} · ${q.done} of ${q.target}`}
              body={`Quest step: +${result.questPoints} more points${scorers > 1 ? " each" : ""}${q.finished ? ", including the finish bonus" : ""}.`}
            />
          ))}
          {result.unlocked.map((r) => (
            <Banner
              key={r.title}
              icon="gift"
              tint={colors.coralTint}
              iconColor={colors.coral}
              title={`Reward unlocked: ${r.title}`}
              body="You earned it together. Enjoy!"
            />
          ))}
          {isRoute ? (
            <Banner
              icon="sprout"
              tint={colors.rootTint}
              iconColor={colors.root}
              dashed
              title="Plant a root tonight?"
              body="At dinner, everyone shares their favorite moment from today."
            />
          ) : null}
        </ScrollView>
        <SafeAreaView edges={["bottom"]} style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 14 }}>
          <PrimaryButton label="Save to our passport" onPress={() => router.dismissTo("/passport")} />
        </SafeAreaView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.white }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <IconButton icon="back" label="Back" onPress={() => router.back()} />
          <T w="bold" size={17} style={{ flex: 1, textAlign: "center" }}>
            Stamp our passport
          </T>
          <View style={{ width: 44 }} />
        </View>
        <View style={{ alignItems: "center", paddingVertical: 8 }}>
          <StampBadge title={a.place_name ?? a.title} kind={a.kind} category={a.category} size={150} />
        </View>

        <View style={{ gap: 10 }}>
          <Overline>Who went?</Overline>
          <MemberPicker
            members={members}
            selected={went}
            onToggle={(mid) =>
              setWent((s) => {
                const n = new Set(s);
                n.has(mid) ? n.delete(mid) : n.add(mid);
                return n;
              })
            }
          />
        </View>

        <View style={{ gap: 6 }}>
          <T w="semibold" size={13} color={colors.ink2}>
            One line to remember it by
          </T>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={isRoute ? "Evan spotted a spoonbill!" : "Liam made the pancakes"}
            placeholderTextColor="#9ca3af"
            maxLength={200}
            style={styles.input}
            accessibilityLabel="One line to remember it by"
          />
        </View>

        <View style={{ gap: 10 }}>
          <T w="semibold" size={15}>
            Would you do it again?
          </T>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <RepeatButton icon="thumbUp" label="Yes" on={repeat === "yes"} onPress={() => setRepeat("yes")} />
            <RepeatButton icon="meh" label="Maybe" on={repeat === "maybe"} onPress={() => setRepeat("maybe")} />
            <RepeatButton icon="thumbDown" label="No" on={repeat === "no"} onPress={() => setRepeat("no")} />
          </View>
        </View>
        <ErrorNote error={saveError} />
      </ScrollView>
      <SafeAreaView edges={["bottom"]} style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 }}>
        <PrimaryButton label="Stamp it" icon="check" onPress={save} busy={busy} disabled={went.size === 0} />
      </SafeAreaView>
    </SafeAreaView>
  );
}

function RepeatButton({ icon, label, on, onPress }: { icon: IconName; label: string; on: boolean; onPress: () => void }) {
  return (
    <View style={{ flex: 1 }}>
      <PressableChoice on={on} onPress={onPress} label={label}>
        <Icon name={icon} size={22} color={on ? colors.coral : colors.muted} />
        <T w="semibold" size={14} color={on ? colors.coralText : colors.ink2}>
          {label}
        </T>
      </PressableChoice>
    </View>
  );
}

function PressableChoice({ on, onPress, label, children }: { on: boolean; onPress: () => void; label: string; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minHeight: 52,
        borderRadius: 16,
        borderWidth: on ? 2 : 1,
        borderColor: on ? colors.coral : colors.line,
        backgroundColor: on ? colors.coralTint : colors.white,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
      }}
    >
      {children}
    </Pressable>
  );
}

function Chip({ label, bg, color, icon, iconColor }: { label: string; bg: string; color: string; icon?: IconName; iconColor?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: bg }}>
      {icon ? <Icon name={icon} size={16} color={iconColor ?? color} /> : null}
      <T w="bold" size={14} color={color}>
        {label}
      </T>
    </View>
  );
}

function Banner({
  icon,
  tint,
  iconColor,
  title,
  body,
  dashed,
}: {
  icon: IconName;
  tint: string;
  iconColor: string;
  title: string;
  body: string;
  dashed?: boolean;
}) {
  return (
    <View
      style={{
        alignSelf: "stretch",
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 14,
        borderRadius: 16,
        backgroundColor: tint,
        borderWidth: dashed ? 1.5 : 0,
        borderStyle: "dashed",
        borderColor: colors.rootLine,
      }}
    >
      <Icon name={icon} size={24} color={iconColor} strokeWidth={2} />
      <View style={{ flex: 1, gap: 2 }}>
        <T w="bold" size={14}>
          {title}
        </T>
        <T size={13} color={colors.ink2} style={{ lineHeight: 18 }}>
          {body}
        </T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.ink,
  },
});
