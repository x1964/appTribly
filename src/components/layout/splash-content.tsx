import { Logo } from "@/components/layout/logo";
import { APP_NAME } from "@/lib/constants";

/**
 * The launch screen's content, shared by `BootSplash` (the client overlay on
 * first paint) and `app/loading.tsx` (the route fallback), so a hard load and
 * a client-side navigation read as one product.
 *
 * Server-safe on purpose: no hooks, no state — the mark and the loader are
 * pure markup, so the server-rendered HTML already carries the finished
 * layout and the CSS animations start without waiting for JavaScript.
 */
export function SplashContent() {
  return (
    <div className="relative flex flex-col items-center gap-9">
      {/* Soft brand glow behind the mark — decorative, never announced. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute top-1/2 left-1/2 size-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-200/50 blur-3xl" />
        <div className="absolute top-1/2 left-1/2 size-40 -translate-x-[120%] -translate-y-1/2 rounded-full bg-brand-100/70 blur-2xl" />
      </div>

      <div role="status" aria-label={`Opening ${APP_NAME}`} className="animate-fade-up">
        <Logo href="/" size="xl" />
      </div>

      {/*
        Indeterminate progress: a highlight crossing a thin track. It says
        "still working" without pretending to know a percentage, and it is
        hidden from assistive tech — the status label above already announces
        the wait.
      */}
      <div
        aria-hidden="true"
        className="h-1 w-44 overflow-hidden rounded-full bg-brand-100"
      >
        <div className="h-full w-1/3 animate-splash-bar rounded-full bg-gradient-to-r from-transparent via-brand-500 to-transparent" />
      </div>
    </div>
  );
}
