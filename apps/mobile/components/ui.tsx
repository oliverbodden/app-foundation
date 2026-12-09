// Small building blocks that match the design canvas.
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Member } from "@app/shared";
import { avatarColor, colors, fonts } from "../lib/theme";
import { Icon, type IconName } from "./Icon";

type Weight = "regular" | "medium" | "semibold" | "bold" | "display";

export function T({
  w = "regular",
  size = 15,
  color = colors.ink,
  style,
  ...rest
}: TextProps & { w?: Weight; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  return <Text {...rest} style={[{ fontFamily: fonts[w], fontSize: size, color }, style]} />;
}

export function Screen({
  children,
  scroll = true,
  footer,
  edges = ["top"],
  bg = colors.white,
}: {
  children: ReactNode;
  scroll?: boolean;
  footer?: ReactNode;
  edges?: ("top" | "bottom")[];
  bg?: string;
}) {
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: bg }}>
      {scroll ? (
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 32, gap: 14 }}>{children}</ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{children}</View>
      )}
      {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24 }}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.white }}>
      <ActivityIndicator color={colors.root} />
    </View>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  const msg = (error as { message?: string })?.message ?? String(error);
  return (
    <View style={{ padding: 12, borderRadius: 12, backgroundColor: colors.coralTint }}>
      <T size={14} color={colors.coralText}>
        {msg}
      </T>
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  icon,
  disabled,
  busy,
  color = colors.coral,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  color?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.primary,
        { backgroundColor: color, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={colors.white} />
      ) : (
        <>
          {icon ? <Icon name={icon} color={colors.white} size={20} strokeWidth={2.4} /> : null}
          <T w="bold" size={16} color={colors.white}>
            {label}
          </T>
        </>
      )}
    </Pressable>
  );
}

export function OutlineButton({
  label,
  onPress,
  icon,
  selected,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.outline,
        selected && { borderColor: colors.coral, backgroundColor: colors.coralTint, borderWidth: 2 },
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={selected ? colors.coral : colors.ink} /> : null}
      <T w="semibold" size={14} color={selected ? colors.coralText : colors.ink}>
        {label}
      </T>
    </Pressable>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  bg = colors.soft,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  bg?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconBtn, { backgroundColor: bg, opacity: pressed ? 0.8 : 1 }]}
    >
      <Icon name={icon} size={20} />
    </Pressable>
  );
}

export function Segmented<V extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      <T w="semibold" size={13} color={colors.ink2}>
        {label}
      </T>
      <View style={styles.segTrack} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => onChange(o.value)}
              style={[styles.segItem, on && styles.segOn]}
            >
              <T w="semibold" size={13} color={on ? colors.ink : colors.muted}>
                {o.label}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Overline({ children, color = colors.muted }: { children: ReactNode; color?: string }) {
  return (
    <T w="bold" size={12} color={color} style={{ letterSpacing: 0.7, textTransform: "uppercase" }}>
      {children}
    </T>
  );
}

export function ProgressBar({
  value,
  max,
  color,
  track,
}: {
  value: number;
  max: number;
  color: string;
  track: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max, now: value }}
      style={{ height: 7, borderRadius: 99, backgroundColor: track, overflow: "hidden" }}
    >
      <View style={{ width: `${pct}%`, height: 7, borderRadius: 99, backgroundColor: color }} />
    </View>
  );
}

export function Avatar({ member, index, size = 30 }: { member: Member; index: number; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 99,
        backgroundColor: avatarColor(member, index),
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 2,
        borderColor: colors.white,
      }}
    >
      <T w="bold" size={size * 0.42} color={colors.white}>
        {member.display_name.slice(0, 1).toUpperCase()}
      </T>
    </View>
  );
}

/** "Who's going?" chips. Kids use a parent's phone, so the parent taps for everyone. */
export function MemberPicker({
  members,
  selected,
  onToggle,
}: {
  members: Member[];
  selected: Set<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {members.map((m, i) => {
        const on = selected.has(m.id);
        return (
          <Pressable
            key={m.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={m.display_name}
            onPress={() => onToggle(m.id)}
            style={[styles.memberChip, on && { borderColor: colors.coral, backgroundColor: colors.coralTint }]}
          >
            <Avatar member={m} index={i} size={28} />
            <T w="semibold" size={14} color={on ? colors.coralText : colors.ink}>
              {m.display_name}
              {m.role === "pet" ? " (cheers)" : ""}
            </T>
            {on ? <Icon name="check" size={16} color={colors.coral} strokeWidth={2.6} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  primary: {
    minHeight: 52,
    borderRadius: 999,
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  outline: {
    minHeight: 44,
    borderRadius: 999,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  iconBtn: { width: 44, height: 44, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  segTrack: { flexDirection: "row", gap: 2, padding: 3, borderRadius: 999, backgroundColor: colors.track },
  segItem: { flex: 1, minHeight: 40, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  segOn: {
    backgroundColor: colors.white,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  card: {
    gap: 14,
    padding: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    shadowColor: "#1f2937",
    shadowOpacity: 0.06,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
  },
  memberChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingLeft: 6,
    paddingRight: 12,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
});
