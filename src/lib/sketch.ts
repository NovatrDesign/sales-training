/** Sketch, Novatr's cat, from the Sketch library in Figma. Sizes are the picture's own, so nothing jumps while it loads. */
export const POSES = {
  wave: { src: "/sketch/wave.webp", frame2: "/sketch/wave-2.webp" },
  cheer: { src: "/sketch/cheer.webp" },
  build: { src: "/sketch/build.webp" },
  laptop: { src: "/sketch/laptop.webp" },
  peek: { src: "/sketch/peek.webp" },
} as const;
export type Pose = keyof typeof POSES;

export type GuideFacts = {
  firstName: string;
  done: number;
  total: number;
  percent: number;
  streak: number;
  activeToday: boolean;
  /** what's next, if anything is open */
  next: { status: string; minutes: number | null } | null;
  /** nothing is open because work is waiting for the trainer */
  withTrainer?: boolean;
};

/** What Sketch says on the dashboard. One short line that fits the moment; never a telling-off. */
export function guideLine(f: GuideFacts): { pose: Pose; line: string } {
  if (f.total > 0 && f.done === f.total) return { pose: "build", line: `That's the whole program. Brilliant work, ${f.firstName}!` };
  if (!f.next && f.withTrainer) return { pose: "laptop", line: "You've done your part. It's with your trainer now." };
  if (!f.next) return { pose: "peek", line: "You're all caught up. I'll shout when something new opens." };
  if (f.done === 0 && f.next.status !== "overdue") return { pose: "wave", line: `Hi ${f.firstName}! I'll keep you company. Let's start here.` };
  if (f.next.status === "needs_resubmission") return { pose: "laptop", line: "Your trainer left you notes on this one. A small fix and it's done." };
  if (f.next.status === "below_pass") return { pose: "build", line: "So close last time. Have another go when you're ready." };
  if (f.next.status === "overdue") return { pose: "peek", line: "This one's still waiting for you. Shall we get it done?" };
  if (f.streak >= 2 && !f.activeToday) return { pose: "laptop", line: `${f.streak} days in a row! Finish one thing today to keep it going.` };
  if (f.activeToday) return { pose: "cheer", line: f.streak >= 2 ? `${f.streak} days in a row. You're flying!` : "Good going today. One more?" };
  return { pose: "laptop", line: f.next.minutes ? `You're ${f.percent}% there. This one takes about ${f.next.minutes} min.` : `You're ${f.percent}% there. Let's keep going.` };
}
