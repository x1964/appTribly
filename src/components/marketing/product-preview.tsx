import { CalendarDays, Check, MessageSquare, Sparkles, UserRound } from "lucide-react";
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

function ExampleBadge() {
  return (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-900">
      Example
    </span>
  );
}

function ScreenLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
      {children}
    </p>
  );
}

function DiscoveryScreen() {
  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <ScreenLabel>Discover</ScreenLabel>
        <ExampleBadge />
      </div>

      <div className="mt-3 flex items-center gap-2.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-900">
          <UserRound aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">Mariam</p>
          <p className="truncate text-xs text-slate-500">Shared interests first</p>
        </div>
      </div>

      <ul className="mt-3 flex flex-wrap gap-1.5">
        {SHARED.map((value) => (
          <li
            key={value}
            className="inline-flex items-center gap-1 rounded-full border border-brand-300 bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-900"
          >
            <Check aria-hidden="true" className="size-3" />
            {interestLabel(value)}
          </li>
        ))}
        <li className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600">
          <span aria-hidden="true">{interestEmoji("cooking")}</span>
          {interestLabel("cooking")}
        </li>
      </ul>

      <p className="mt-3 text-xs leading-5 text-slate-700">
        You both enjoy {interestLabel(SHARED[0])} and {interestLabel(SHARED[1])}.
      </p>

      <span className="mt-auto block rounded-lg bg-brand-400 px-3 py-2 text-center text-xs font-semibold text-brand-950">
        Say hello
      </span>
    </div>
  );
}

function TribeScreen() {
  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <ScreenLabel>Tribe</ScreenLabel>
        <ExampleBadge />
      </div>

      <p className="mt-3 text-sm font-semibold leading-tight text-slate-900">
        Street Photography
      </p>
      <p className="mt-1 inline-flex w-fit items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-[10px] text-slate-600">
        <span aria-hidden="true">{interestEmoji("photography")}</span>
        {interestLabel("photography")}
      </p>

      <p className="mt-2 text-xs leading-5 text-slate-500">
        A workspace for people who shoot the city, with its own feed, projects and meetups.
      </p>

      <div className="mt-3 flex gap-1 overflow-hidden rounded-lg bg-slate-100 p-1 text-[10px] text-slate-600">
        <span className="rounded-md bg-white px-2 py-1 font-semibold text-slate-900">Feed</span>
        <span className="px-2 py-1">Projects</span>
        <span className="px-2 py-1">Tasks</span>
        <span className="px-2 py-1">Chat</span>
      </div>

      <div className="mt-3 rounded-lg border border-slate-200 p-2.5">
        <p className="text-[11px] font-semibold text-slate-900">Mariam</p>
        <p className="mt-1 text-[11px] leading-4 text-slate-600">
          Anyone shooting at golden hour this week?
        </p>
      </div>

      <p className="mt-auto flex items-center gap-1 pt-3 text-[11px] text-slate-500">
        <MessageSquare aria-hidden="true" className="size-3" />
        Reply in the tribe
      </p>
    </div>
  );
}

function EventScreen() {
  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <ScreenLabel>Event</ScreenLabel>
        <ExampleBadge />
      </div>

      <p className="mt-3 text-sm font-semibold leading-tight text-slate-900">
        Sunrise photo walk
      </p>

      <ul className="mt-2 flex flex-col gap-1.5 text-[11px] text-slate-600">
        <li className="flex items-center gap-1.5">
          <CalendarDays aria-hidden="true" className="size-3 text-slate-400" />
          Saturday, 07:00
        </li>
        <li className="flex items-center gap-1.5">
          <Sparkles aria-hidden="true" className="size-3 text-slate-400" />
          Hosted by Street Photography
        </li>
      </ul>

      <p className="mt-3 text-xs leading-5 text-slate-500">
        A small group, a fixed meeting point, and a walk that ends with coffee.
      </p>

      <span className="mt-auto block rounded-lg border border-brand-300 bg-brand-50 px-3 py-2 text-center text-xs font-semibold text-brand-900">
        RSVP
      </span>
    </div>
  );
}

export function ProductPreview() {
  return (
    <figure className="reveal-on-scroll">
      <div className="rounded-[1.75rem] border border-slate-800 bg-slate-900 p-2 shadow-[0_40px_80px_-40px_rgba(3,46,22,0.55)] sm:p-3">
        <div className="flex items-center gap-1.5 px-2 pb-2 pt-1" aria-hidden="true">
          <span className="size-2 rounded-full bg-white/20" />
          <span className="size-2 rounded-full bg-white/20" />
          <span className="size-2 rounded-full bg-white/20" />
          <span className="ml-2 rounded bg-white/10 px-2 py-0.5 text-[10px] text-white/60">
            tribly
          </span>
        </div>

        <div className="rounded-2xl bg-[#eef2ee] p-2 sm:p-3" aria-hidden="true">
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
