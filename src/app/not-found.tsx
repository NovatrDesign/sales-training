import type { Metadata } from "next";
import { Logo } from "@/components/brand";
import { LinkButton } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

/** Unknown addresses and things that were deleted. "/" sends each person to their own dashboard. */
export default function NotFound() {
  return (
    <main className="flex min-h-[70dvh] flex-col items-center justify-center px-6 py-16 text-center">
      <Logo />
      <h1 className="mt-8 text-title-lg font-bold text-primary">We can&apos;t find that page</h1>
      <p className="mt-2 max-w-md text-body text-tertiary">The link may be wrong, or what it pointed to was moved or deleted. You may also not have access to it.</p>
      <div className="mt-6">
        <LinkButton href="/">Go to your dashboard</LinkButton>
      </div>
    </main>
  );
}
