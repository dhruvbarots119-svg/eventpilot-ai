import type { Metadata } from "next";
import { EventsDashboard } from "@/components/EventsDashboard";

export const metadata: Metadata = { title: "My events" };

export default function EventsPage() {
  return <EventsDashboard />;
}
