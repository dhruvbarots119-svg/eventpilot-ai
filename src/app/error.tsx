"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button, ButtonLink, Card, EmptyState } from "@/components/ui";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
      <Card>
        <EmptyState
          icon={<TriangleAlert className="h-5 w-5" />}
          title="Something went wrong"
          body={error.digest ? `Error reference: ${error.digest}` : "An unexpected error stopped this page from loading. Your saved events are safe in this browser."}
          action={
            <div className="flex gap-2">
              <ButtonLink href="/">Home</ButtonLink>
              <Button variant="primary" icon={<RotateCcw className="h-4 w-4" />} onClick={reset}>
                Try again
              </Button>
            </div>
          }
        />
      </Card>
    </div>
  );
}
