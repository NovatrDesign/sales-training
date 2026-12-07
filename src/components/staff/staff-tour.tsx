"use client";

import { CoachMarks, type TourStep } from "@/components/learn/dashboard/onboarding";

const STEPS: Record<"admin" | "trainer", TourStep[]> = {
  admin: [
    { target: "admin-stats", title: "Your organisation at a glance", body: "Active learners, live programs, completion against where trainees should be by now, and open queries. Pick an earlier month above to look back." },
    { target: "admin-departments", title: "Every department", body: "Learners, programs, completion and who's at risk, per department. Open one for its report." },
    { target: "admin-activity", title: "Who changed what", body: "Publishes, role changes and imports land here. The full history is in the Audit log." },
  ],
  trainer: [
    { target: "trainer-stats", title: "Your day starts here", body: "Work waiting for review, open queries and how your trainees are moving. Each card opens its list." },
    { target: "trainer-batches", title: "Batch progress", body: "Each bar shows what's done against where the batch should be today. Open a batch to add trainees or send a nudge." },
    { target: "trainer-attention", title: "Who needs you", body: "Trainees who are behind, inactive or retraining. Open one to see their work or assign retraining." },
  ],
};

/** The three-step quick tour on the admin and trainer dashboards (PRD 4, Onboarding). Shown until done or skipped. */
export function StaffTour({ role }: { role: "admin" | "trainer" }) {
  return <CoachMarks steps={STEPS[role]} />;
}
