"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/card";
import { isStalePageError } from "@/lib/stale-page";

export function pageErrorText(error: unknown) {
  return isStalePageError(error) ? "The portal was just updated. Refresh the page, then try again." : "Something went wrong on this page. Refresh it and try again.";
}

/** Shown inside the portal when a page fails, so the menu stays usable. */
export function PageError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => console.error(error), [error]);
  return (
    <ErrorBanner
      message={pageErrorText(error)}
      retry={
        <Button size="sm" variant="secondary" onClick={() => window.location.reload()}>
          Refresh
        </Button>
      }
    />
  );
}
