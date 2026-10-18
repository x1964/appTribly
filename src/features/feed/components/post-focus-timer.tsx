"use client";

import { useEffect, useState } from "react";
import { Check, Timer } from "lucide-react";
import { focusClock, focusTimeLeft } from "@/features/feed/rules";

/** A live, server-anchored countdown for a focus post. */
export function PostFocusTimer({
  createdAt,
  durationMinutes,
}: {
  createdAt: string;
  durationMinutes: number;
}) {
  const [now, setNow] = useState(() => Date.now());
  const remaining = focusTimeLeft(createdAt, durationMinutes, now);
  const complete = remaining === 0;

  useEffect(() => {
    if (complete) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, [complete]);

  return (
    <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50/70 px-3 py-2.5">
      <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-brand-900">
        {complete ? <Check aria-hidden="true" className="size-4 shrink-0" /> : <Timer aria-hidden="true" className="size-4 shrink-0" />}
        <span>{complete ? "Focus session complete" : "In a focus session"}</span>
      </p>
      <time className="shrink-0 font-mono text-sm font-semibold tabular-nums text-brand-900">
        {complete ? "Done" : focusClock(remaining)}
      </time>
    </div>
  );
}
