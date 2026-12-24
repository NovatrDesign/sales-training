import { describe, expect, it } from "vitest";
import { adminBrief, trainerBrief, waited, type AdminFacts, type TrainerFacts } from "./staff-brief";

const now = new Date("2026-12-24T10:00:00Z");
const ago = (h: number) => new Date(now.getTime() - h * 3_600_000);
const quiet: TrainerFacts = { review: null, query: null, help: null, running: 1 };
const review = (h: number) => ({ id: "r1", title: "Introduction", trainee: "Asha Example", submittedAt: ago(h) });
const query = { id: "q1", from: "Kabir", createdAt: ago(3) };
const help = { userId: "u1", name: "Meera Sample", issue: "2 days behind" };

describe("trainer brief", () => {
  it("puts a review over 48 hours before everything else", () => {
    const b = trainerBrief({ review: review(50), query, help, running: 1 }, now);
    expect(b.title).toBe("Start with Asha's work");
    expect(b.body).toBe("“Introduction” has waited 2 days for your review.");
    expect(b.action?.href).toBe("/train/reviews/r1");
  });
  it("answers a question before a newer review", () => {
    expect(trainerBrief({ review: review(5), query, help, running: 1 }, now).action?.href).toBe("/train/queries/q1");
  });
  it("then reviews, then trainees who need help", () => {
    expect(trainerBrief({ ...quiet, review: review(5), help }, now).action?.href).toBe("/train/reviews/r1");
    const b = trainerBrief({ ...quiet, help }, now);
    expect(b.title).toBe("Check in with Meera");
    expect(b.body).toBe("2 days behind. No reviews or queries are waiting.");
  });
  it("has no button when nothing is waiting, and doesn't say everyone is on track with no batch running", () => {
    expect(trainerBrief(quiet, now).action).toBe(null);
    expect(trainerBrief({ ...quiet, running: 0 }, now).body).toBe("Reviews and queries are clear, and no batch is running today.");
  });
});

describe("admin brief", () => {
  const none: AdminFacts = { approval: null, queries: 0, risk: null };
  const risk = { id: "d1", name: "Admissions", learners: 2, completion: 52, expected: 70 };
  it("puts approvals first, then queries, then departments", () => {
    const approval = { id: "p1", name: "CRM Basics", by: "Nisha", submittedAt: ago(26) };
    const b = adminBrief({ approval, queries: 2, risk }, now);
    expect(b.title).toBe("CRM Basics is waiting for your approval");
    expect(b.body).toBe("Nisha sent it 1 day ago. It goes live once you approve it.");
    expect(adminBrief({ ...none, queries: 2, risk }, now).title).toBe("2 queries are waiting for an admin");
    expect(adminBrief({ ...none, queries: 1 }, now).body).toBe("Answer it, or hand it to a trainer.");
  });
  it("only compares with the plan when the department is behind it", () => {
    expect(adminBrief({ ...none, risk }, now).body).toBe("2 learners are at risk. The department is at 52%, and 70% was expected by today.");
    expect(adminBrief({ ...none, risk: { ...risk, learners: 1, completion: 80 } }, now).body).toBe("1 learner is at risk.");
  });
  it("has no button on a quiet day", () => {
    expect(adminBrief(none, now).action).toBe(null);
  });
});

describe("waited", () => {
  it("reads as words", () => {
    expect(waited(ago(0), now)).toBe("less than a minute");
    expect(waited(ago(0.5), now)).toBe("30 minutes");
    expect(waited(ago(1), now)).toBe("1 hour");
    expect(waited(ago(23.9), now)).toBe("23 hours");
    expect(waited(ago(24), now)).toBe("1 day");
  });
});
