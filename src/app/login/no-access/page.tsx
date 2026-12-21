import type { Metadata } from "next";
import { ShieldX } from "lucide-react";
import { AuthCard } from "@/components/auth/auth-card";
import { Button, LinkButton } from "@/components/ui/button";
import { supportMailto } from "@/lib/config";
import { signOutAction } from "@/server/actions/auth";

export const metadata: Metadata = { title: "No access" };

export default async function NoAccessPage({ searchParams }: { searchParams: Promise<{ email?: string; reason?: string }> }) {
  const { email, reason } = await searchParams;
  const notAdded = reason === "not-added";
  const deactivated = reason === "deactivated";
  const mail = supportMailto("Access to Novatr Learn", `Please add ${email ?? "me"} to Novatr Learn.`);
  return (
    <AuthCard
      icon={ShieldX}
      title="You don't have access yet"
      intro={
        deactivated ? (
          <>
            The account <span className="font-semibold text-strong">{email}</span> has been deactivated. Ask the L&amp;D admin to reactivate it if you still need access.
          </>
        ) : notAdded ? (
          <>
            <span className="font-semibold text-strong">{email}</span> is a Novatr account, but an admin needs to add you to a department or batch before you can sign in.
          </>
        ) : (
          <>
            You signed in as <span className="font-semibold text-strong">{email || "an unknown account"}</span>. Novatr Learn only accepts @novatr.com work accounts.
          </>
        )
      }
    >
      <div className="flex flex-col gap-3">
        <form action={signOutAction}>
          <Button type="submit" size="lg" className="w-full">
            Try another account
          </Button>
        </form>
        {mail && (
          <LinkButton href={mail} variant="secondary" size="lg">
            Email the L&amp;D admin
          </LinkButton>
        )}
      </div>
    </AuthCard>
  );
}
