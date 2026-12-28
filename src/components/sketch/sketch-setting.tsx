"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Card } from "@/components/ui/card";
import { Toggle } from "@/components/ui/form";
import { offCookie } from "@/lib/sketch-prefs";

/** Profile switch for trainers and admins: Sketch, or plain icons and no strip. */
export function SketchSetting({ userId, on: initial }: { userId: string; on: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [, start] = useTransition();
  const set = (v: boolean) => {
    setOn(v);
    document.cookie = `${offCookie(userId)}=${v ? "" : "1"}; path=/; max-age=${v ? 0 : 31536000}; samesite=lax`;
    start(() => router.refresh());
  };
  return (
    <Card title="Cat guide" titleId="sketch-setting">
      <div className="flex items-center justify-between gap-6">
        <p className="max-w-md text-body text-secondary">The cat points out what to do first and what comes next. Turn it off for plain icons and no note on your dashboard. This applies to this browser.</p>
        <Toggle checked={on} onChange={set} label="Show the cat guide" />
      </div>
    </Card>
  );
}
