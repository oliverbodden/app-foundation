import type { Metadata } from "next";
import { DM_Sans } from "next/font/google";
import Planner from "./Planner";

const warm = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-warm" });

export const metadata: Metadata = {
  title: "Lot Planner · App Foundation",
  description: "Trace your lot on a satellite map and try real-size layouts",
};

export default function PlannerPage() {
  return (
    <div className={warm.variable}>
      <Planner />
    </div>
  );
}
