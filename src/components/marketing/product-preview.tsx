import {
  ArrowRight,
  Check,
  MessageSquare,
  UserRound,
  Users,
} from "lucide-react";
import { interestEmoji, interestLabel } from "@/lib/labels";

/**
 * Three product screens, drawn as components rather than pasted screenshots.
 *
 * They are a triptych inside one device frame: a discovery card, a tribe
 * workspace and an event page. Every label and chip comes from the product's
 * own catalogue (`lib/labels`), so the vocabulary a visitor sees here is the
 * vocabulary onboarding asks them to choose from.
 *
 * Nothing in the frame is a real person, a real community or a real event, so
 * the frame is `aria-hidden` and the caption carries the meaning: a screen
 * reader is told what the three screens show instead of meeting a fictional
 * member called Mariam. Each screen also carries a visible "Example" badge, so
 * the same is true for a sighted visitor at a glance.
 *
 * There are no counts, ratings, logos or quotes anywhere in this figure. The
 * only numbers are the catalogue's own interest labels.
 */

const SHARED = ["photography", "hiking"] as const;

const CARD =
  "relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.05)] sm:p-5";

function ExampleBadge() {
  return (
    <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-amber-800">
      Example
    </span>
  );
}

function ScreenLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
      {children}
    </p>
  );
}

function ScreenHeader({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <ScreenLabel>{label}</ScreenLabel>
      <ExampleBadge />
    </div>
  );
}

function DiscoveryScreen() {
  return (
    <div className={CARD}>
      <ScreenHeader label="Discover" />

      <div className="mt-4 flex flex-1 flex-col justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-900 ring-1 ring-brand-200/70">
              <UserRound aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold leading-tight text-slate-900">
                Mariam
              </p>
              <p className="truncate text-xs text-slate-500">Shared interests first</p>
            </div>
          </div>

          <ul className="mt-4 flex flex-wrap gap-1.5">
            {SHARED.map((value) => (
              <li
                key={value}
                className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-900"
              >
                <Check aria-hidden="true" className="size-3" />
                {interestLabel(value)}
              </li>
            ))}
            <li className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600">
              <span aria-hidden="true">{interestEmoji("cooking")}</span>
              {interestLabel("cooking")}
            </li>
          </ul>
        </div>

        <p className="text-xs leading-5 text-slate-600">
          You both enjoy{" "}
          <span className="font-medium text-slate-900">{interestLabel(SHARED[0])}</span>{" "}
          and{" "}
          <span className="font-medium text-slate-900">{interestLabel(SHARED[1])}</span>.
        </p>

        <span className="flex items-center justify-center gap-1.5 rounded-lg bg-brand-400 px-3 py-2 text-xs font-semibold text-brand-950">
          Say hello
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </span>
      </div>
    </div>
  );
}

function TribeScreen() {
  return (
    <div className={CARD}>
      <ScreenHeader label="Tribe" />

      <div className="mt-4 flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-700 to-brand-950 text-lg shadow-[0_6px_14px_-8px_rgba(3,46,22,0.8)]"
        >
          {interestEmoji("photography")}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold leading-tight text-slate-900">
            Street Photography
          </p>
          <p className="truncate text-xs text-slate-500">
            {interestLabel("photography")}
          </p>
        </div>
      </div>

      <p className="mt-3 text-xs leading-5 text-slate-600">
        A workspace for people who shoot the city, with its own feed, projects and meetups.
      </p>

      <div className="mt-4 flex gap-1 overflow-hidden rounded-lg bg-slate-100 p-1 text-[11px] text-slate-600">
        <span className="rounded-md bg-white px-2 py-1 font-semibold text-slate-900 shadow-sm">
          Feed
        </span>
        <span className="px-2 py-1">Projects</span>
        <span className="px-2 py-1">Tasks</span>
        <span className="px-2 py-1">Chat</span>
      </div>

      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
        <div className="flex items-center gap-2">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-100 text-[10px] font-semibold text-brand-900">
            M
          </span>
          <p className="text-[11px] font-semibold text-slate-900">Mariam</p>
        </div>
        <p className="mt-1.5 text-[11px] leading-4 text-slate-600">
          Anyone shooting at golden hour this week?
        </p>
      </div>

      <p className="mt-auto flex items-center gap-1.5 pt-3 text-[11px] font-medium text-slate-500">
        <MessageSquare aria-hidden="true" className="size-3.5" />
        Reply in the tribe
      </p>
    </div>
  );
}

function EventScreen() {
  return (
    <div className={CARD}>
      <ScreenHeader label="Event" />

      <div className="mt-4 flex flex-1 flex-col justify-between gap-4">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-white shadow-sm ring-1 ring-slate-200/70">
            <span className="text-[9px] font-semibold uppercase leading-none tracking-[0.08em] text-brand-700">
              Sat
            </span>
            <span className="mt-0.5 text-sm font-semibold leading-none tabular-nums text-slate-900">
              07:00
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold leading-tight text-slate-900">
              Sunrise photo walk
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              Hosted by Street Photography
            </p>
          </div>
        </div>

        <p className="text-xs leading-5 text-slate-600">
          A small group, a fixed meeting point, and a walk that ends with coffee.
        </p>

        <span className="flex items-center justify-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-900">
          <Users aria-hidden="true" className="size-3.5" />
          RSVP
        </span>
      </div>
    </div>
  );
}

export function ProductPreview() {
  return (
    <figure className="reveal-on-scroll">
      <div className="mx-auto rounded-[1.75rem] border border-white/10 bg-brand-950 p-2 shadow-[0_40px_80px_-40px_rgba(3,46,22,0.55)] sm:rounded-[2rem] sm:p-3">
        <div className="relative flex items-center px-2 pb-2.5 pt-1" aria-hidden="true">
          <div className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-white/20" />
            <span className="size-2 rounded-full bg-white/20" />
            <span className="size-2 rounded-full bg-white/20" />
          </div>
          <span className="absolute left-1/2 -translate-x-1/2 rounded bg-white/10 px-2.5 py-0.5 text-[10px] text-white/60">
            tribly
          </span>
        </div>

        <div
          className="rounded-[1.25rem] bg-[radial-gradient(120%_120%_at_50%_0%,#f2f7f2_0%,#e7eee8_100%)] p-2 sm:p-4"
          aria-hidden="true"
        >
          <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
            <DiscoveryScreen />
            <TribeScreen />
            <EventScreen />
          </div>
        </div>
      </div>

      <figcaption className="mx-auto mt-5 max-w-2xl text-center text-sm leading-6 text-slate-500">
        Example screens: discovery, a tribe, and an event.
      </figcaption>
    </figure>
  );
}
