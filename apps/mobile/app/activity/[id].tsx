// An idea up close: who's going and when, then set the route or plant the root.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { createPlan, driveMinutes, durationLabel, getActivity, listOpenSuggestions } from "@app/shared";
import { Hero } from "../../components/Hero";
import { Icon } from "../../components/Icon";
import { ErrorNote, Loading, MemberPicker, OutlineButton, Overline, PrimaryButton, T } from "../../components/ui";
import { useFamily, useLoad } from "../../lib/app";
import { kindLabel } from "../../lib/format";
import { colors, kindText } from "../../lib/theme";

type When = "today" | "tomorrow" | "weekend" | "later";

function whenDate(w: When): Date | null {
  const d = new Date();
  d.setHours(10, 0, 0, 0);
  if (w === "today") return new Date(Math.max(d.getTime(), Date.now()));
  if (w === "tomorrow") {
    d.setDate(d.getDate() + 1);
    return d;
  }
  if (w === "weekend") {
    const day = d.getDay(); // 0 Sun .. 6 Sat
    const toSat = day === 6 || day === 0 ? 0 : 6 - day;
    d.setDate(d.getDate() + toSat);
    return new Date(Math.max(d.getTime(), Date.now()));
  }
  return null;
}

export default function ActivityScreen() {
  const { id, suggestion } = useLocalSearchParams<{ id: string; suggestion?: string }>();
  const router = useRouter();
  const { db, family, members, me, bump } = useFamily();
  const [going, setGoing] = useState<Set<string>>(() => new Set(members.map((m) => m.id)));
  const [when, setWhen] = useState<When>("today");
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);

  const { data, error } = useLoad(async () => {
    const [activity, suggestions] = await Promise.all([
      getActivity(db, id),
      suggestion ? listOpenSuggestions(db, family.id) : Promise.resolve([]),
    ]);
    return { activity, suggestion: suggestions.find((s) => s.id === suggestion) ?? null };
  }, [id, suggestion]);

  if (error) {
    return (
      <SafeAreaView style={{ flex: 1, padding: 20 }}>
        <ErrorNote error={error} />
      </SafeAreaView>
    );
  }
  if (!data) return <Loading />;
  const a = data.activity;
  const drive = driveMinutes(family, a);
  const isRoute = a.kind === "route";

  function toggle(mid: string) {
    setGoing((s) => {
      const n = new Set(s);
      n.has(mid) ? n.delete(mid) : n.add(mid);
      return n;
    });
  }

  async function save() {
    setBusy(true);
    setSaveError(null);
    try {
      const planId = await createPlan(db, {
        familyId: family.id,
        activityId: a.id,
        createdBy: me.id,
        memberIds: [...going],
        scheduledFor: whenDate(when),
        suggestionId: data?.suggestion?.id ?? null,
      });
      bump();
      router.replace(`/plan/${planId}`);
    } catch (e) {
      setSaveError(e);
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <SafeAreaView edges={["top"]} style={{ backgroundColor: isRoute ? "#9cba84" : "#dcfce7" }}>
          <Hero kind={a.kind} onBack={() => router.back()} />
        </SafeAreaView>
        <View style={{ marginTop: -22, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: colors.white, padding: 20, gap: 16 }}>
          <View style={{ gap: 4 }}>
            <Overline color={kindText[a.kind]}>{kindLabel(a)}</Overline>
            <T w="bold" size={24} style={{ letterSpacing: -0.3 }}>
              {a.title}
            </T>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Icon name="clock" size={16} color={colors.muted} />
              <T size={14} color={colors.muted}>
                {drive != null ? `${drive} min drive · ` : ""}plan for {durationLabel(a.duration_min).toLowerCase()}
              </T>
            </View>
          </View>
          {a.description ? (
            <T size={15} color={colors.ink2} style={{ lineHeight: 21 }}>
              {a.description}
            </T>
          ) : null}
          {data.suggestion ? (
            <T size={14} color={colors.ink2} style={{ lineHeight: 20 }}>
              <T w="bold" size={14}>
                Why it fits:{" "}
              </T>
              {data.suggestion.reason}
            </T>
          ) : null}

          <View style={{ gap: 10 }}>
            <Overline>Who's going?</Overline>
            <MemberPicker members={members} selected={going} onToggle={toggle} />
          </View>

          <View style={{ gap: 10 }}>
            <Overline>When?</Overline>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {(
                [
                  ["today", "Today"],
                  ["tomorrow", "Tomorrow"],
                  ["weekend", "This weekend"],
                  ["later", "No date yet"],
                ] as [When, string][]
              ).map(([v, label]) => (
                <OutlineButton key={v} label={label} selected={when === v} onPress={() => setWhen(v)} />
              ))}
            </View>
          </View>

          {a.tip ? (
            <View style={{ padding: 12, borderRadius: 14, backgroundColor: colors.soft }}>
              <T size={14} color={colors.ink2} style={{ lineHeight: 20 }}>
                <T w="bold" size={14}>
                  Tip:{" "}
                </T>
                {a.tip}
              </T>
            </View>
          ) : null}
          <ErrorNote error={saveError} />
        </View>
      </ScrollView>
      <SafeAreaView edges={["bottom"]} style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14 }}>
        <PrimaryButton
          label={isRoute ? "Set this route" : "Plant this root"}
          icon={isRoute ? "route" : "sprout"}
          onPress={save}
          busy={busy}
          disabled={going.size === 0}
        />
      </SafeAreaView>
    </View>
  );
}
