import { and, count, eq, inArray } from "drizzle-orm";
import { AppShell } from "@/components/shell/app-shell";
import { ProgramSwitcher } from "@/components/shell/program-switcher";
import type { SerializableNav } from "@/components/shell/sidebar";
import { db, schema as s } from "@/db";
import { getTraineeEnrolments, loadProgramState } from "@/server/learning";
import { announcementsFor } from "@/server/announcements";
import { showLibrary } from "@/server/resources";
import { requireUser } from "@/server/session";
import { loadMotivation } from "@/server/motivation";
import { Celebrate } from "@/components/sketch/celebrate";
import { formatTime } from "@/lib/time";
import { effectiveOpenRule, openingPoint, unitLabel } from "@/lib/units";

export default async function TraineeLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("trainee");
  const { enrolments, active } = await getTraineeEnrolments(user.id);
  const [state, [{ open } = { open: 0 }], news, library] = await Promise.all([
    active ? loadProgramState(active.enrolmentId, user.id) : null,
    enrolments.length
      ? db
          .select({ open: count() })
          .from(s.queries)
          .where(and(inArray(s.queries.enrolmentId, enrolments.map((e) => e.enrolmentId)), eq(s.queries.status, "answered")))
      : [],
    announcementsFor(user.id),
    showLibrary(user),
  ]);

  const nav: SerializableNav = [
    {
      items: [
        { label: "Dashboard", href: "/learn", icon: "home", exact: true },
        { label: "Performance", href: "/learn/performance", icon: "chart" },
      ],
    },
    { label: "Structured Learning", items: [{ label: "Training Studio", href: "/learn/studio", icon: "book", tourId: "nav-studio" }, { label: "My notes", href: "/learn/notes", icon: "notes" }, ...(library ? [{ label: "Resource library", href: "/learn/resources", icon: "library" }] : [])] },
    {
      label: "Help",
      items: [
        { label: "Queries", href: "/learn/queries", icon: "message", badge: open || undefined },
        { label: "Announcements", href: "/learn/announcements", icon: "announcements", badge: news.filter((a) => a.onDashboard && !a.seen).length || undefined },
      ],
    },
    { label: "Account", items: [{ label: "Profile", href: "/learn/profile", icon: "user" }] },
  ];

  const searchIndex =
    state?.items.map((i) => ({ title: i.activity.title, meta: `${i.label} · ${unitLabel(i.unit, i.dayOrder)}`, href: `/learn/item/${i.activity.id}` })) ?? [];
  const opening = state && openingPoint(state.program.unitName, state.days.length, effectiveOpenRule(state.program, state.batch.unlockRule), formatTime(state.startsAt));

  const motivation = state?.started ? await loadMotivation(state) : null;

  return (
    <AppShell
      portal="trainee"
      user={user}
      nav={nav}
      searchIndex={searchIndex}
      welcomeNote={state ? `You're enrolled in ${state.program.name}. ${opening!.body}` : undefined}
      canTour={!!state?.started}
      scope={
        <ProgramSwitcher
          activeId={active?.enrolmentId ?? null}
          options={enrolments.map((e) => ({ enrolmentId: e.enrolmentId, programName: e.programName, batchName: e.batchName, selfPaced: e.freeAccess }))}
        />
      }
    >
      {children}
      {motivation && <Celebrate key={state!.enrolment.id} storageKey={`novatr-celebrated:${state!.enrolment.id}`} events={motivation.events} hold={!user.welcomeSeenAt} />}
    </AppShell>
  );
}
