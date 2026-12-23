"use client";

import { useEffect } from "react";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { isStalePageError } from "@/lib/stale-page";

/** Failures outside a portal page, such as signing out from the top bar after an update. */
export default function RootError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => console.error(error), [error]);
  const stale = isStalePageError(error);
  return (
    <main className="flex min-h-[70dvh] flex-col items-center justify-center px-6 py-16 text-center">
      <Logo />
      <h1 className="mt-8 text-title-lg font-bold text-primary">{stale ? "The portal was just updated" : "Something went wrong"}</h1>
      <p className="mt-2 max-w-md text-body text-tertiary">{stale ? "This page was open from before the update, so your last click didn't go through. Refresh the page, then try again." : "Refresh the page and try again. If it keeps happening, tell the Learning team."}</p>
      <div className="mt-6">
        <Button onClick={() => window.location.reload()}>Refresh the page</Button>
      </div>
    </main>
  );
}
