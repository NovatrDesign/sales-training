import type { ReactNode } from "react";
import { desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { fullName, shortName } from "@/server/session";
import { ShellProvider } from "./shell-context";
import { Sidebar, type SerializableNav } from "./sidebar";
import { TopBar, type SearchEntry } from "./top-bar";
import { QueryPopups } from "./query-popups";
import { Star } from "@/components/brand";
import { WelcomeGuide } from "@/components/guide/welcome-guide";
import { NextStepProvider } from "@/components/sketch/next-step";
import { sketchOn } from "@/server/sketch";

type Portal = "trainee" | "trainer" | "admin";
const ROLE_LABEL: Record<Portal, string> = { trainee: "Trainee", trainer: "Trainer", admin: "Admin" };
const HOME: Record<Portal, string> = { trainee: "/learn", trainer: "/train", admin: "/admin" };

/** Every signed-in screen uses this shell; only the theme, sidebar items and switcher change (Handoff §3). */
export async function AppShell({
  portal,
  user,
  nav,
  scope,
  searchIndex = [],
  welcomeNote,
  canTour = true,
  children,
}: {
  portal: Portal;
  user: typeof s.users.$inferSelect;
  nav: SerializableNav;
  scope: ReactNode;
  searchIndex?: SearchEntry[];
  /** a line about their own program, shown in the first sign-in welcome */
  welcomeNote?: string;
  /** whether the dashboard has anything for the quick tour to point at yet */
  canTour?: boolean;
  children: ReactNode;
}) {
  const [notes, sketch] = await Promise.all([
    db.query.notifications.findMany({ where: eq(s.notifications.userId, user.id), orderBy: desc(s.notifications.createdAt), limit: 30 }),
    // only trainers and admins can turn Sketch off
    portal === "trainee" ? true : sketchOn(user.id),
  ]);
  return (
    <ShellProvider portal={portal}>
      <div data-portal={portal} data-sketch={sketch ? undefined : "off"} className="min-h-dvh bg-page">
        <a href="#main" data-print-hide className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:shadow-lg">
          Skip to content
        </a>
        <div className="sticky top-0 z-50 h-[3px] bg-brand-600" aria-hidden data-print-hide />
        <div data-print-hide className="contents">
          <TopBar
          home={HOME[portal]}
          scope={scope}
          user={{ name: fullName(user), shortName: shortName(user), photoUrl: user.photoUrl }}
          notifications={notes.map((n) => ({ id: n.id, title: n.title, body: n.body, href: n.href, read: !!n.readAt, createdAt: n.createdAt.toISOString() }))}
          searchIndex={searchIndex}
          profileHref={`${HOME[portal]}/profile`}
          guideHref={`${HOME[portal]}/guide`}
          />
          <QueryPopups />
          <WelcomeGuide role={portal} show={!user.welcomeSeenAt} firstName={user.firstName} note={welcomeNote} canTour={canTour} />
        </div>
        <div className="flex">
          <div data-print-hide className="contents">
            <Sidebar groups={nav} roleLabel={ROLE_LABEL[portal]} />
          </div>
          <main id="main" className="relative min-w-0 flex-1 overflow-x-clip">
            <Star size={56} className="right-6 top-2" opacity={0.08} />
            <Star size={20} className="right-2 top-14" opacity={0.08} />
            <div className="relative mx-auto flex max-w-[1200px] flex-col gap-[26px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">{portal === "trainee" ? children : <NextStepProvider>{children}</NextStepProvider>}</div>
          </main>
        </div>
      </div>
    </ShellProvider>
  );
}
