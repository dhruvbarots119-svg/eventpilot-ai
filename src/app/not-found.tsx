import { Compass } from "lucide-react";
import { ButtonLink, Card, EmptyState } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
      <Card>
        <EmptyState icon={<Compass className="h-5 w-5" />} title="Page not found" body="That page doesn't exist. Start a new plan or open one of your saved events." action={<div className="flex gap-2"><ButtonLink href="/events">My events</ButtonLink><ButtonLink href="/" variant="primary">New plan</ButtonLink></div>} />
      </Card>
    </div>
  );
}
