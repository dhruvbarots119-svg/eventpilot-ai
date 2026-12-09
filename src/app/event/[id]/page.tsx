import type { Metadata } from "next";
import { Suspense } from "react";
import { Workspace, WorkspaceSkeleton } from "@/components/workspace/Workspace";

export const metadata: Metadata = { title: "Event workspace" };

export default function EventPage({ params }: PageProps<"/event/[id]">) {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      {params.then(({ id }) => (
        <Workspace id={id} />
      ))}
    </Suspense>
  );
}
