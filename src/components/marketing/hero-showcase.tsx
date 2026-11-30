import {
  ArrowRight,
  CalendarDays,
  Check,
  Sparkles,
  Users,
} from "lucide-react";
import { interestEmoji, interestLabel } from "@/lib/labels";

/**
 * The hero's product composition.
 *
 * It is drawn from components rather than pasted screenshots, so it always
 * follows the product's own type, palette and vocabulary. Every interest chip
 * comes from the real catalogue through `lib/labels`, and the whole frame is
 * marked "Example": nothing here is a real member, community or event, and the
 * frame carries no invented member count, rating or testimonial.
 *
 * The frame is hidden from assistive technology and the caption describes what
 * it shows, so a screen reader hears the meaning instead of a fictional profile.
 */

const SHARED = ["photography", "hiking"] as const;
const ALSO = "cooking";

function ExampleBadge() {
  return (
    <span className="rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-800">
      Example
    </span>
  );
}

function SharedChip({ value }: { value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-900">
      <Check aria-hidden="true" className="size-3" strokeWidth={3} />
      {interestLabel(value)}
    </span>
  );
}

export function HeroShowcase() {
  return (
    <figure className="relative mx-auto w-full max-w-[34rem] lg:mx-0">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-8 -z-10 rounded-[3rem] bg-[radial-gradient(circle_at_60%_30%,rgba(0,201,80,0.22),transparent_65%)] blur-2xl"
      />

      <div
        aria-hidden="true"
        className="relative rounded-[2rem] border border-brand-900/20 bg-brand-950 p-2 shadow-[0_45px_90px_-45px_rgba(3,46,22,0.65)] sm:p-2.5"
      >
        <div className="rounded-[1.55rem] bg-[#fbfbf7] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              Discovery
            </span>
            <ExampleBadge />
          </div>

          <div className="mt-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-center gap-3">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-200 to-brand-400 text-base font-semibold text-brand-950 ring-4 ring-brand-50">
                N
              </span>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold leading-tight text-slate-900">
                  A member who shares your interests
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Ranked by what you have in common
                </p>
              </div>
            </div>

            <ul className="mt-4 flex flex-wrap gap-1.5">
              {SHARED.map((value) => (
                <li key={value}>
                  <SharedChip value={value} />
                </li>
              ))}
              <li className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600">
                <span aria-hidden="true">{interestEmoji(ALSO)}</span>
                {interestLabel(ALSO)}
              </li>
            </ul>

            <p className="mt-4 text-[13px] leading-6 text-slate-600">
              You both enjoy{" "}
              <span className="font-semibold text-slate-900">
                {interestLabel(SHARED[0])}
              </span>{" "}
              and{" "}
              <span className="font-semibold text-slate-900">
                {interestLabel(SHARED[1])}
              </span>
              .
            </p>

            <div className="mt-4 flex items-center gap-2">
              <span className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-brand-400 px-3 py-2 text-xs font-semibold text-brand-950">
                Say hello
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </span>
              <span className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600">
                View profile
              </span>
            </div>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                <Users aria-hidden="true" className="size-3.5 text-brand-700" />
                Community
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-900">
                Street Photography
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Feed, chat, projects and plans.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                <CalendarDays aria-hidden="true" className="size-3.5 text-brand-700" />
                Meetup
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-900">
                Sunrise photo walk
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                A real plan, in a real place.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="absolute -left-3 top-1/3 hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-lg sm:inline-flex"
      >
        <Sparkles className="size-3.5 text-brand-600" />
        Shared interests first
      </div>

      <figcaption className="mt-4 text-center text-xs text-slate-500 lg:text-left">
        An illustrative view of Discovery, a community and a meetup.
      </figcaption>
    </figure>
  );
}
