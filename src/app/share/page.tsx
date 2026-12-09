import type { Metadata } from "next";
import { SharedPlan } from "@/components/SharedPlan";

export const metadata: Metadata = { title: "Shared plan", robots: { index: false } };

export default function SharePage() {
  return <SharedPlan />;
}
