// Illustrated header for an activity, like the design canvas "Go" screen.
import { View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { Kind } from "@app/shared";
import { IconButton } from "./ui";

export function Hero({ kind, onBack }: { kind: Kind; onBack: () => void }) {
  return (
    <View style={{ height: 200, backgroundColor: kind === "route" ? "#9cba84" : "#bbf7d0", overflow: "hidden" }}>
      <Svg viewBox="0 0 390 200" width="100%" height="200" preserveAspectRatio="xMidYMid slice" style={{ position: "absolute" }}>
        {kind === "route" ? (
          <>
            <Rect width="390" height="200" fill="#9cba84" />
            <Path d="M0 140 C90 100 160 170 250 130 S390 100 390 100 V200 H0z" fill="#7fb3c9" />
            <Path d="M40 0 V200" stroke="#e7e2d6" strokeWidth={14} />
            <Path d="M60 50 C140 70 220 50 300 90" stroke="#d6c7a1" strokeWidth={6} strokeDasharray="10 8" fill="none" />
            <Circle cx="300" cy="90" r="10" fill="#e11d48" stroke="#ffffff" strokeWidth={4} />
          </>
        ) : (
          <>
            <Rect width="390" height="200" fill="#dcfce7" />
            <Path d="M0 160 C120 140 270 150 390 135 V200 H0z" fill="#86efac" />
            <Path d="M150 160 V100 L195 62 L240 100 V160z" fill="#ffffff" stroke="#15803d" strokeWidth={4} strokeLinejoin="round" />
            <Rect x="182" y="124" width="26" height="36" rx="3" fill="#16a34a" />
            <Path d="M300 150 C300 128 290 118 272 116 C272 134 284 144 300 144z" fill="#16a34a" />
            <Path d="M300 150 C300 128 310 118 328 116 C328 134 316 144 300 144z" fill="#16a34a" />
            <Rect x="297" y="140" width="6" height="22" rx="3" fill="#16a34a" />
          </>
        )}
      </Svg>
      <View style={{ position: "absolute", top: 14, left: 16 }}>
        <IconButton icon="back" label="Back" onPress={onBack} bg="#ffffff" />
      </View>
    </View>
  );
}
