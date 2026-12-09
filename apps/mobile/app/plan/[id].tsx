// A planned root or route: what to bring, a tip, who's going, then "We did it!".
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Linking, Platform, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { durationLabel, getPlan, driveMinutes } from "@app/shared";
import { Hero } from "../../components/Hero";
import { Icon } from "../../components/Icon";
import { Avatar, ErrorNote, Loading, OutlineButton, Overline, PrimaryButton, T } from "../../components/ui";
import { useFamily, useLoad } from "../../lib/app";
import { kindLabel, whenLabel } from "../../lib/format";
import { colors, kindText } from "../../lib/theme";

function openDirections(address: string) {
  const q = encodeURIComponent(address);
  const url = Platform.OS === "ios" ? `http://maps.apple.com/?daddr=${q}` : `https://www.google.com/maps/dir/?api=1&destination=${q}`;
  Linking.openURL(url);
}

export default function PlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { db, family, members, bump } = useFamily();
  const [packed, setPacked] = useState<Set<number>>(new Set());
  const [skipError, setSkipError] = useState<unknown>(null);
  const { data: plan, error } = useLoad(() => getPlan(db, id), [id]);

  if (error) {
    return (
      <SafeAreaView style={{ flex: 1, padding: 20 }}>
        <ErrorNote error={error} />
      </SafeAreaView>
    );
  }
  if (!plan) return <Loading />;
  const a = plan.activity;
  const isRoute = a.kind === "route";
  const drive = driveMinutes(family, a);
  const goingIds = new Set(plan.plan_members.map((m) => m.member_id));
  const going = members.map((m, i) => ({ m, i })).filter(({ m }) => goingIds.has(m.id));
  const done = plan.status === "done";

  function back() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  async function skip() {
    const { error } = await db.from("plans").update({ status: "skipped" }).eq("id", plan!.id);
    if (error) return setSkipError(error);
    bump();
    back();
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <SafeAreaView edges={["top"]} style={{ backgroundColor: isRoute ? "#9cba84" : "#dcfce7" }}>
          <Hero kind={a.kind} onBack={back} />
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
                {whenLabel(plan.scheduled_for)} · {drive != null ? `${drive} min drive · ` : ""}
                {durationLabel(a.duration_min).toLowerCase()}
              </T>
            </View>
          </View>

          {a.address ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <OutlineButton label="Directions" icon="directions" onPress={() => openDirections(a.address!)} />
            </View>
          ) : null}

          <View style={{ gap: 8 }}>
            <Overline>Who's going</Overline>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {going.map(({ m, i }) => (
                <View key={m.id} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Avatar member={m} index={i} size={28} />
                  <T w="semibold" size={14}>
                    {m.display_name}
                  </T>
                </View>
              ))}
            </View>
          </View>

          {a.bring.length > 0 ? (
            <View style={{ gap: 2 }}>
              <Overline>Bring</Overline>
              {a.bring.map((item, i) => {
                const on = packed.has(i);
                return (
                  <Pressable
                    key={item}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    onPress={() =>
                      setPacked((s) => {
                        const n = new Set(s);
                        n.has(i) ? n.delete(i) : n.add(i);
                        return n;
                      })
                    }
                    style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}
                  >
                    <View
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 7,
                        borderWidth: 2,
                        borderColor: on ? colors.coral : colors.line,
                        backgroundColor: on ? colors.coral : colors.white,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {on ? <Icon name="check" size={14} color={colors.white} strokeWidth={3} /> : null}
                    </View>
                    <T size={15}>{item}</T>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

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
          <ErrorNote error={skipError} />
          {!done ? (
            <View style={{ alignItems: "flex-start" }}>
              <OutlineButton label="We can't make it" onPress={skip} />
            </View>
          ) : null}
        </View>
      </ScrollView>
      <SafeAreaView edges={["bottom"]} style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14 }}>
        {done ? (
          <PrimaryButton label="See it in our passport" onPress={() => router.replace("/passport")} />
        ) : (
          <PrimaryButton label="We did it!" icon="check" onPress={() => router.push(`/stamp/${plan.id}`)} />
        )}
      </SafeAreaView>
    </View>
  );
}
