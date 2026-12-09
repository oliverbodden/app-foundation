// Stroke icons from the design canvas (24px grid, round caps).
import Svg, { Circle, Path, Rect } from "react-native-svg";

export type IconName =
  | "sprout"
  | "route"
  | "flame"
  | "home"
  | "compass"
  | "flag"
  | "passport"
  | "back"
  | "check"
  | "clock"
  | "directions"
  | "calendar"
  | "gift"
  | "person"
  | "shuffle"
  | "thumbUp"
  | "thumbDown"
  | "meh"
  | "close";

export function Icon({
  name,
  size = 22,
  color = "#1f2937",
  strokeWidth = 1.9,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const p = { stroke: color, strokeWidth, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {name === "sprout" && (
        <>
          <Path {...p} d="M12 21v-9" />
          <Path {...p} d="M12 12c0-4-3-6.5-7.5-6.5 0 4 3 6.5 7.5 6.5z" />
          <Path {...p} d="M12 10c0-3.5 2.5-6 6.5-6 0 3.5-2.5 6-6.5 6z" />
        </>
      )}
      {name === "route" && (
        <>
          <Circle {...p} cx={6} cy={19} r={2} />
          <Circle {...p} cx={18} cy={5} r={2} />
          <Path {...p} d="M8 19h7.5a3.5 3.5 0 000-7h-7a3.5 3.5 0 010-7H16" />
        </>
      )}
      {name === "flame" && <Path {...p} d="M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-3 2-4 2-6 1 1 2 2 3 2 0-2-1-4 0-6z" />}
      {name === "home" && (
        <>
          <Path {...p} d="M3 11l9-7 9 7" />
          <Path {...p} d="M5 10v10h14V10" />
        </>
      )}
      {name === "compass" && (
        <>
          <Circle {...p} cx={12} cy={12} r={9} />
          <Path {...p} d="M15.5 8.5l-2 5-5 2 2-5z" />
        </>
      )}
      {name === "flag" && (
        <>
          <Path {...p} d="M5 21V4" />
          <Path {...p} d="M5 4h11l-2 4 2 4H5" />
        </>
      )}
      {name === "passport" && (
        <>
          <Path {...p} d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z" />
          <Path {...p} d="M4 19V5" />
        </>
      )}
      {name === "back" && <Path {...p} d="M15 5l-7 7 7 7" />}
      {name === "check" && <Path {...p} d="M5 12l5 5L20 7" />}
      {name === "clock" && (
        <>
          <Circle {...p} cx={12} cy={12} r={9} />
          <Path {...p} d="M12 7v5l3 2" />
        </>
      )}
      {name === "directions" && <Path {...p} d="M3 11l18-8-8 18-2-8z" />}
      {name === "calendar" && (
        <>
          <Rect {...p} x={3} y={5} width={18} height={16} rx={2} />
          <Path {...p} d="M3 10h18M8 3v4M16 3v4" />
        </>
      )}
      {name === "gift" && (
        <>
          <Rect {...p} x={3} y={8} width={18} height={4} rx={1} />
          <Path {...p} d="M5 12v8h14v-8M12 8v12M12 8c-2-4-6-3-5 0M12 8c2-4 6-3 5 0" />
        </>
      )}
      {name === "person" && (
        <>
          <Circle {...p} cx={12} cy={8} r={4} />
          <Path {...p} d="M4 21c1-4 4-6 8-6s7 2 8 6" />
        </>
      )}
      {name === "shuffle" && (
        <Path {...p} d="M4 7h3c5 0 5 10 10 10h3M4 17h3c2 0 3-1.5 4-3M14 9c1-1.2 2-2 3-2h3M18 4l3 3-3 3M18 14l3 3-3 3" />
      )}
      {name === "thumbUp" && <Path {...p} d="M7 11v9H4v-9zM7 11l4-8a2 2 0 012 2v4h6a2 2 0 012 2.3l-1.2 7A2 2 0 0117.8 20H7" />}
      {name === "thumbDown" && <Path {...p} d="M7 13V4H4v9zM7 13l4 8a2 2 0 002-2v-4h6a2 2 0 002-2.3l-1.2-7A2 2 0 0017.8 4H7" />}
      {name === "meh" && (
        <>
          <Circle {...p} cx={12} cy={12} r={9} />
          <Path {...p} d="M8.5 15h7M9 9.5h.01M15 9.5h.01" />
        </>
      )}
      {name === "close" && <Path {...p} d="M6 6l12 12M18 6L6 18" />}
    </Svg>
  );
}

/** The solid sprout logo mark (S2). */
export function SproutMark({ size = 40, color = "#16a34a" }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" accessibilityLabel="Roots & Routes">
      <Path fill={color} d="M60 62 C60 42 48 30 26 28 C26 50 40 62 60 62 Z" />
      <Path fill={color} d="M60 62 C60 42 72 30 94 28 C94 50 80 62 60 62 Z" />
      <Rect fill={color} x={55} y={56} width={10} height={50} rx={5} />
    </Svg>
  );
}
