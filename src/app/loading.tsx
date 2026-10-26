import Image from "next/image";
import { APP_NAME } from "@/lib/constants";
import { TriblySpinner } from "@/components/ui/tribly-loader";

/**
 * The application's launch screen.
 *
 * Before any route shell exists this is what a member sees: the mark, the name
 * and one calm ring, centred on the page. It is deliberately a splash rather
 * than a guessed skeleton — the destination's own `<Suspense>` fallback takes
 * over as soon as its shell is ready, and a guessed grid that flashes into a
 * different layout is exactly what makes a web app feel unlike an app.
 *
 * The 192px app icon is used instead of the full brand file: this is the very
 * first paint on a phone, so it must be small enough to arrive immediately.
 */
export default function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-white px-6">
      <div
        role="status"
        aria-label={`Opening ${APP_NAME}`}
        className="flex flex-col items-center gap-4"
      >
        <Image
          src="/icons/icon-192.png"
          alt=""
          width={192}
          height={192}
          sizes="4rem"
          priority
          className="size-16 rounded-[22%]"
        />
        <p aria-hidden="true" className="text-lg font-semibold tracking-tight text-slate-900">
          {APP_NAME}
          <span className="text-brand-700">.</span>
        </p>
        <TriblySpinner size="sm" className="text-brand-700" />
      </div>
    </div>
  );
}
