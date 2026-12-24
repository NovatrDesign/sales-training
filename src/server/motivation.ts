import "server-only";
import { cache } from "react";
import { asc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { ROLL, workOutBadges } from "@/lib/badges";
import type { CelebrationEvent } from "@/lib/celebrations";
import { istInstant } from "@/lib/time";
import { workOutStreak, type Work } from "@/lib/streak";
import type { ProgramState } from "./learning";

const latest = (d: (Date | null)[]) => d.reduce<Date | null>((a, b) => (b && (!a || b > a) ? b : a), null);

/** Streak, badges and what to celebrate, worked out from the trainee's own records. Nothing here is stored. */
export const loadMotivation = cache(async (state: ProgramState, now = new Date()) => {
  const { progress, attempts, subs } = state.history;
  const firstQuestion = await db.query.queries.findFirst({ where: eq(s.queries.enrolmentId, state.enrolment.id), orderBy: asc(s.queries.createdAt), columns: { createdAt: true } });
  const passMark = state.batch.passMarkOverride ?? state.program.passMark;

  const turnedIn = subs.filter((x) => x.submittedAt);
  const finishedAt = new Map<string, Date>();
  const handledAt = new Map<string, Date>();
  const tries: { at: Date; score: number | null }[][] = [];
  for (const i of state.items) {
    const a = i.activity;
    const mine =
      a.type === "assessment"
        ? attempts.filter((x) => x.activityId === a.id).map((x) => ({ at: x.submittedAt!, score: x.score }))
        : a.type === "assignment"
          ? turnedIn.filter((x) => x.activityId === a.id).map((x) => ({ at: x.submittedAt!, score: x.score == null || (x.status !== "reviewed" && x.status !== "needs_resubmission") ? null : Math.round((x.score / (a.config.maxPoints ?? 10)) * 100) }))
          : [];
    mine.sort((x, y) => x.at.getTime() - y.at.getTime());
    if (mine.length) {
      tries.push(mine);
      handledAt.set(a.id, mine[0].at);
      const good = mine.find((x) => x.score != null && (passMark == null || x.score >= passMark));
      if (i.completed) finishedAt.set(a.id, (good ?? mine[mine.length - 1]).at);
    } else if (i.completed) {
      const at = a.type === "qa" && a.config.startsAt ? new Date(a.config.startsAt) : (progress.find((p) => p.activityId === a.id)?.completedAt ?? null);
      if (at) {
        finishedAt.set(a.id, at);
        handledAt.set(a.id, at);
      }
    }
  }

  // when each thing opened: on its date, and once the required work before it was dealt with
  const free = state.program.freeAccess || state.program.openRule === "all_open";
  let gate: Date | null = new Date(0);
  const work: Work[] = [];
  for (const d of state.days) {
    const openAt: Date | null = gate && gate > d.unlockAt ? gate : gate ? d.unlockAt : null;
    for (const i of d.items) {
      if (i.status === "scheduled" || i.approval) continue; // nothing they can do yet
      work.push({ openAt, handledAt: handledAt.get(i.activity.id) ?? null });
    }
    if (!free && gate) {
      const required = d.items.filter((i) => i.activity.required);
      gate = required.some((i) => !handledAt.has(i.activity.id)) ? null : latest([gate, ...required.map((i) => finishedAt.get(i.activity.id) ?? handledAt.get(i.activity.id)!)]);
    }
  }

  const active = [...progress.map((p) => p.completedAt), ...attempts.map((x) => x.submittedAt), ...turnedIn.map((x) => x.submittedAt)].filter((x): x is Date => !!x);
  const streak = workOutStreak({ active, work, from: state.startsAt, now });

  const doneAt = (items: typeof state.items) => latest(items.map((i) => finishedAt.get(i.activity.id) ?? null));
  const units = state.days.filter((d) => d.status === "completed" && d.items.length).map((d) => ({ day: d.day, at: doneAt(d.items) }));
  const allDone = state.items.length > 0 && state.items.every((i) => i.completed);
  const programDone = allDone ? doneAt(state.items) : null;
  const roll = streak.bestReached[ROLL];

  const badges = workOutBadges({
    unit: state.program.unitName,
    units: state.days.length,
    passMark,
    finished: [...finishedAt.values()],
    tries,
    hasScored: state.items.some((i) => i.activity.type === "assessment" || i.activity.type === "assignment"),
    unitsDone: units.map((u) => u.at).filter((x): x is Date => !!x),
    programDone,
    rollReached: roll ? (active.find((d) => d >= istInstant(roll)) ?? istInstant(roll)) : null,
    firstQuestion: firstQuestion?.createdAt ?? null,
  });

  const events: CelebrationEvent[] = [
    ...(programDone ? [{ key: "program", kind: "program" as const, title: "You did it!", body: `You've completed ${state.program.name}.`, at: programDone.toISOString() }] : []),
    ...units.flatMap((u) => (u.at ? [{ key: `unit:${u.day.id}`, kind: "unit" as const, title: `${state.program.unitName} ${u.day.order} done!`, body: `That's everything in ${u.day.title}.`, at: u.at.toISOString() }] : [])),
    ...badges.flatMap((b) => (b.at ? [{ key: `badge:${b.key}`, kind: "badge" as const, title: b.name, body: b.won, at: b.at, badge: b.key }] : [])),
  ];
  return { streak, badges, events };
});
