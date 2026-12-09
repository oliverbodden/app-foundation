// The round passport stamp from the design canvas.
import { View } from "react-native";
import { CATEGORY_LABEL, type Category, type Kind } from "@app/shared";
import { Icon } from "./Icon";
import { T } from "./ui";
import { colors } from "../lib/theme";

export function StampBadge({
  title,
  kind,
  category,
  size = 190,
}: {
  title: string;
  kind: Kind;
  category: Category | null;
  size?: number;
}) {
  const isRoot = kind === "root";
  const ink = isRoot ? colors.rootDark : colors.routeText;
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={`Stamp: ${title}`}
      style={{
        width: size,
        height: size,
        borderRadius: 999,
        borderWidth: 5,
        borderStyle: "dashed",
        borderColor: isRoot ? colors.root : colors.route,
        backgroundColor: isRoot ? colors.rootTint : colors.routeTint,
        alignItems: "center",
        justifyContent: "center",
        padding: size * 0.12,
        gap: 4,
        transform: [{ rotate: "-8deg" }],
      }}
    >
      <Icon name={isRoot ? "sprout" : "route"} size={size * 0.18} color={ink} strokeWidth={2} />
      <T w="bold" size={size > 120 ? 16 : 9.5} color={ink} style={{ textAlign: "center", letterSpacing: 0.6, textTransform: "uppercase" }} numberOfLines={size > 120 ? 3 : 2}>
        {title}
      </T>
      {category ? (
        <T w="bold" size={size > 120 ? 12 : 9} color={isRoot ? colors.rootDeep : colors.routeText} style={{ letterSpacing: 1.2, textTransform: "uppercase" }}>
          {CATEGORY_LABEL[category]}
        </T>
      ) : null}
    </View>
  );
}
