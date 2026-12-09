// Ideas: three picks that fit right now, from the family's open suggestions and the library.
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { listActivities, listOpenSuggestions, scoreActivity, type Activity, type Kind, type Suggestion } from "@app/shared";
import { Icon } from "../../components/Icon";
import { ErrorNote, IconButton, OutlineButton, PrimaryButton, Screen, T } from "../../components/ui";
import { useFamily, useLoad } from "../../lib/app";
import { filtersLine, kindLabel, metaLine } from "../../lib/format";
import { colors, kindColor, kindText } from "../../lib/theme";

const CATEGORY_SWATCH: Record<string, string> = {
  at_home: "#16a34a",
  one_on_one: "#15803d",
  giving_back: "#db2777",
  outdoors: "#16a34a",
  water: "#0891b2",
  food: "#ea580c",
  culture: "#7c3aed",
  active: "#0284c7",
};

type Pick = { activity: Activity; suggestion: Suggestion | null };

export default function Ideas() {
  const router = useRouter();
  const { db, family, kind, setKind, filters } = useFamily();
  const [page, setPage] = useState(0);

  const { data, error, loading } = useLoad(
    async () => {
      const [activities, suggestions] = await Promise.all([
        listActivities(db),
        listOpenSuggestions(db, family.id),
      ]);
      return { activities, suggestions };
    },
    [family.id]
  );

  const ranked: Pick[] = useMemo(() => {
    if (!data) return [];
    const byActivity = new Map(data.suggestions.map((s) => [s.activity_id, s]));
    return data.activities
      .filter((a) => a.kind === kind)
      .map((a) => ({ activity: a, suggestion: byActivity.get(a.id) ?? null }))
      .map((p) => ({ p, score: scoreActivity(p.activity, filters, family, !!p.suggestion) + (p.suggestion?.votes ?? 0) * 0.5 }))
      .sort((x, y) => y.score - x.score || x.p.activity.title.localeCompare(y.p.activity.title))
      .map((x) => x.p);
  }, [data, kind, filters, family]);

  const pages = Math.max(1, Math.ceil(ranked.length / 3));
  const shown = ranked.slice((page % pages) * 3, (page % pages) * 3 + 3);

  function switchKind(k: Kind) {
    setKind(k);
    setPage(0);
  }

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ width: 44 }} />
        <T w="bold" size={17} style={{ flex: 1, textAlign: "center" }}>
          {kind === "route" ? "Pick a route together" : "Pick a root together"}
        </T>
        <IconButton icon="shuffle" label="Shuffle ideas" onPress={() => setPage((p) => p + 1)} />
      </View>
      <T size={14} color={colors.muted} style={{ textAlign: "center" }}>
        {filtersLine(filters, family)}
      </T>
      <View style={{ flexDirection: "row", gap: 8, justifyContent: "center" }}>
        <OutlineButton label="Plant a root" icon="sprout" selected={kind === "root"} onPress={() => switchKind("root")} />
        <OutlineButton label="Set a route" icon="route" selected={kind === "route"} onPress={() => switchKind("route")} />
      </View>

      <ErrorNote error={error} />
      {!loading && shown.length === 0 ? (
        <T size={15} color={colors.ink2}>
          No ideas for this yet.
        </T>
      ) : null}

      {shown.map((p, i) => (
        <IdeaCard
          key={p.activity.id}
          pick={p}
          top={i === 0}
          onPick={() =>
            router.push({
              pathname: "/activity/[id]",
              params: { id: p.activity.id, ...(p.suggestion ? { suggestion: p.suggestion.id } : {}) },
            })
          }
        />
      ))}
    </Screen>
  );
}

function IdeaCard({ pick, top, onPick }: { pick: Pick; top: boolean; onPick: () => void }) {
  const { family } = useFamily();
  const a = pick.activity;
  const why = pick.suggestion?.reason ?? a.description;
  const votes = pick.suggestion?.votes ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPick}
      style={[styles.card, top && { borderWidth: 2, borderColor: colors.coral }]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={[styles.swatch, { backgroundColor: CATEGORY_SWATCH[a.category ?? ""] ?? kindColor[a.kind] }]}>
          <Icon name={a.kind === "root" ? "sprout" : "route"} size={24} color={colors.white} strokeWidth={2} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T w="bold" size={12} color={kindText[a.kind]} style={{ letterSpacing: 0.7, textTransform: "uppercase" }}>
            {kindLabel(a)}
          </T>
          <T w="bold" size={17}>
            {a.title}
          </T>
          <T size={13} color={colors.muted}>
            {metaLine(a, family)}
          </T>
        </View>
      </View>
      {why ? (
        <T size={14} color={colors.ink2} style={{ lineHeight: 20 }}>
          <T w="bold" size={14}>
            {pick.suggestion ? "Why it fits: " : ""}
          </T>
          {why}
        </T>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <T size={12.5} color={colors.muted}>
          {pick.suggestion ? (votes === 1 ? "1 vote" : votes ? `${votes} votes` : "Suggested for you") : ""}
        </T>
        {top ? (
          <View style={{ minWidth: 150 }}>
            <PrimaryButton label={a.kind === "route" ? "Set route" : "Plant root"} onPress={onPick} />
          </View>
        ) : (
          <OutlineButton label="Look closer" onPress={onPick} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, padding: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  swatch: { width: 52, height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
