import { APP_NAME } from "@/lib/constants";
import { Logo } from "@/components/layout/logo";
import { TriblySpinner } from "@/components/ui/tribly-loader";

/**
 * The application's launch screen.
 *
 * Before any route shell exists this is what a member sees: the brand mark,
 * the name and one calm ring underneath, centred on the page. It is
 * deliberately a splash rather than a guessed skeleton — the destination's
 * own `<Suspense>` fallback takes over as soon as its shell is ready, and a
 * guessed grid that flashes into a different layout is exactly what makes a
 * web app feel unlike an app.
 *
 * The same mark-and-ring treatment as `BootSplash` (the root layout's first
 * paint), so a hard load and a client-side navigation read as one product.
 */
export default function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-white px-6">
      <div
        role="status"
        aria-label={`Opening ${APP_NAME}`}
        className="flex flex-col items-center gap-4"
      >
        <Logo href="/" size="lg" />
        <TriblySpinner size="sm" className="text-brand-700" />
      </div>
    </div>
  );
}
