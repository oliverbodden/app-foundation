// Roots & Routes look, from docs/roots-routes/brand.md and the design canvas journey screens.
export const colors = {
  root: "#16a34a", // Plant a root, the mark
  rootDark: "#15803d",
  rootDeep: "#166534",
  rootTint: "#f0fdf4",
  rootLine: "#86efac",
  route: "#0891b2", // Set a route (large text and accents only)
  routeTint: "#ecfeff",
  routeLine: "#cffafe",
  routeText: "#0e7490", // teal that passes 4.5:1 for small text
  coral: "#e11d48", // primary action
  coralTint: "#fff1f2",
  coralLine: "#ffe4e6",
  coralText: "#be123c",
  streak: "#ea580c",
  streakText: "#9a3412",
  streakTint: "#fff7ed",
  ink: "#1f2937",
  ink2: "#4b5563",
  muted: "#6b7280",
  line: "#eceae6",
  track: "#f3f1ee",
  soft: "#fbfaf8",
  cream: "#fbfaf6",
  white: "#ffffff",
};

export const fonts = {
  display: "Fraunces_700Bold",
  regular: "DMSans_400Regular",
  medium: "DMSans_500Medium",
  semibold: "DMSans_600SemiBold",
  bold: "DMSans_700Bold",
};

export const kindColor = { root: colors.root, route: colors.route } as const;
export const kindTint = { root: colors.rootTint, route: colors.routeTint } as const;
export const kindText = { root: colors.rootDark, route: colors.routeText } as const;

// Avatar colors for members without one set.
const AVATARS = ["#0ea5e9", "#16a34a", "#7c3aed", "#ea580c", "#db2777", "#0891b2"];
export function avatarColor(m: { id: string; avatar_color: string | null }, i: number): string {
  return m.avatar_color ?? AVATARS[i % AVATARS.length];
}
