"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/components/layout/logo";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * The launch splash shown on the very first paint of a full page load.
 *
 * It lives in the root layout, so its markup is part of the server-rendered
 * HTML: the mark and the ring are on screen before a single byte of JavaScript
 * has run, which is the whole point of a launch screen. A client-side
 * navigation never remounts the layout, so this appears once per visit — not
 * on every route change.
 *
 * The overlay lifts itself when the window finishes loading (with a short
 * minimum so a fast cache hit does not flash it for a single frame) and a
 * safety timeout guarantees it can never trap the page behind it. While it is
 * up it swallows pointer events, so nobody taps a half-hydrated screen.
 */
export function BootSplash() {
  const [phase, setPhase] = useState<"show" | "fade" | "gone">("show");

  useEffect(() => {
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      setPhase("fade");
      window.setTimeout(() => setPhase("gone"), 300);
    };

    /*
     * `DOMContentLoaded`, not `load`: the splash only needs the document's
     * markup, and waiting for every image and stylesheet meant the brand
     * screen sat over content that was already usable underneath. The shell
     * and its Suspense skeletons are in the initial HTML, so they can take
     * over the moment the parser finishes — data keeps streaming in behind
     * them, which is what makes the app feel instant instead of blocked.
     */
    const onReady = () => window.setTimeout(finish, 350);

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", onReady, { once: true });
    } else {
      onReady();
    }

    const safety = window.setTimeout(finish, 5000);

    return () => {
      document.removeEventListener("DOMContentLoaded", onReady);
      window.clearTimeout(safety);
    };
  }, []);

  if (phase === "gone") return null;

  return (
    <div
      role="status"
      aria-label={`Opening ${APP_NAME}`}
      className={cn(
        "fixed inset-0 z-[100] grid place-items-center bg-white transition-opacity duration-300",
        phase === "fade" ? "pointer-events-none opacity-0" : "opacity-100",
      )}
    >
      <div className="flex flex-col items-center gap-5">
        <Logo href="/" size="lg" />
        <TriblySpinner size="md" className="text-brand-700" />
      </div>
    </div>
  );
}
