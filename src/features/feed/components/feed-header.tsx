"use client";

import { useEffect, useState } from "react";

function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/**
 * The home page's greeting block.
 *
 * The name is known on the server and renders immediately. The date and the
 * time-of-day greeting are the reader's own clock and zone, which the server
 * cannot know — so they fill in after hydration, exactly like `PostTimestamp`,
 * and the line keeps its height (`min-h-5`) so the feed below never jumps.
 * Until then the paragraph is empty on both the server and the first client
 * render, so hydration matches.
 */
export function FeedHeader({ firstName }: { firstName: string | null }) {
  const [today, setToday] = useState<string | null>(null);

  // One frame later, not synchronously: the state update is a post-mount
  // fill-in, not part of the render, so it cannot cascade.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const now = new Date();
      const date = new Intl.DateTimeFormat(undefined, {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(now);
      setToday(`${greeting(now.getHours())} · ${date}`);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <header className="flex flex-col gap-1">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[1.75rem]">
        {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
      </h1>
      <p className="min-h-5 text-sm text-slate-500">{today}</p>
    </header>
  );
}
