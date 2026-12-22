"use client";

import { CoachMarks, type TourStep } from "@/components/learn/dashboard/onboarding";

const STEPS: Record<"admin" | "trainer", TourStep[]> = {
  admin: [
    { target: "admin-stats", title: "Your day starts here", body: "Programs waiting for your approval, queries that need an admin and learners at risk. Each tile opens its list." },
    { target: "admin-departments", title: "Every department", body: "Learners, programs, completion and who's at risk, per department. Open one for its report." },
  ],
  trainer: [
    { target: "trainer-stats", title: "Your day starts here", body: "Work waiting for review, open queries and trainees who need help. Each tile opens its list." },
    { target: "trainer-batches", title: "Batch progress", body: "Each bar shows what's done against where the batch should be today. Open a batch to add trainees or send a nudge." },
    { target: "trainer-attention", title: "Who needs you", body: "Trainees who are behind, inactive or retraining. Open one to see their work or assign retraining." },
  ],
};

/** The three-step quick tour on the admin and trainer dashboards (PRD 4, Onboarding). Shown until done or skipped. */
export function StaffTour({ role }: { role: "admin" | "trainer" }) {
  return <CoachMarks steps={STEPS[role]} />;
}
