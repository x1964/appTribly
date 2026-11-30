import { ClipboardCheck } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";

/**
 * The "share how the day went" band.
 *
 * The band is the Connections entry point for the real Check-ins workflow.
 */
export function ConnectionsUpdateBanner() {
  return (
    <section
      aria-labelledby="connections-update-heading"
      className="relative overflow-hidden rounded-2xl border border-brand-100 bg-gradient-to-r from-brand-50 via-white to-brand-50 p-4 shadow-xs sm:p-5"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -end-6 -top-8 size-28 rounded-full bg-brand-100/60"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-10 end-24 size-24 rounded-full bg-brand-100/40"
      />

      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-brand-800 shadow-sm ring-1 ring-brand-100">
            <ClipboardCheck aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h2 id="connections-update-heading" className="text-base font-semibold text-slate-900">
              Share how the day went.
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              A short update is enough. Check in and your friends can see how the day went.
            </p>
          </div>
        </div>

        <ButtonLink href="/check-ins" size="sm" className="shrink-0 self-start sm:self-auto">
          Start a Check-in
        </ButtonLink>
      </div>
    </section>
  );
}
