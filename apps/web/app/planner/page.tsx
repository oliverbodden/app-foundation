import type { Metadata } from "next";
import Planner from "./Planner";

export const metadata: Metadata = {
  title: "Lot Planner · App Foundation",
  description: "Trace your lot on a satellite map and try real-size layouts",
};

export default function PlannerPage() {
  return <Planner />;
}
