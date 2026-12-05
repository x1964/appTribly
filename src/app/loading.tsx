import { SplashContent } from "@/components/layout/splash-content";

/**
 * The application's launch screen.
 *
 * Before any route shell exists this is what a member sees: the brand mark
 * and the three-dot loader, centred on a soft brand-tinted gradient. It is
 * deliberately a splash rather than a guessed skeleton — the destination's
 * own `<Suspense>` fallback takes over as soon as its shell is ready, and a
 * guessed grid that flashes into a different layout is exactly what makes a
 * web app feel unlike an app.
 *
 * The markup is the same `SplashContent` `BootSplash` renders on first paint,
 * so a hard load and a client-side navigation read as one product — and
 * because it is server-safe, the animation starts before JavaScript runs.
 */
export default function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-gradient-to-b from-brand-50/70 via-white to-white px-6">
      <SplashContent />
    </div>
  );
}
