"use client";

import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/card";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <ErrorBanner
      message="Couldn't load this page."
      retry={
        <Button size="sm" variant="secondary" onClick={reset}>
          Retry
        </Button>
      }
    />
  );
}
