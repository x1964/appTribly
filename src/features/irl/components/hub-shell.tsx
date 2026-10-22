import type { ReactNode } from "react";
import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { BackControl } from "@/features/irl/components/flow-shell";

/**
 * The frame for the IRL hub.
 *
 * The reference opens on one calm, narrow column: a circular back control, a
 * circular feedback control, the promise, and then the plans. The hub is
 * deliberately narrower than the application shell — it is a decision screen,
 * not a feed — and it shares the mint surface of the rest of the IRL flow so the
 * journey reads as one place.
 */
export function IrlHubShell({
  backHref,
  backLabel,
  title,
  subtitle,
  children,
}: {
  backHref: string;
  backLabel: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="relative isolate min-h-[calc(100dvh-var(--shell-topbar-height)-var(--shell-bottom-nav-height))] overflow-hidden bg-brand-50">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_55%_at_50%_-8%,#b7f2d3_0%,rgba(183,242,211,0.45)_38%,transparent_72%)]"
      />

      <div className="relative mx-auto flex w-full max-w-sm flex-col px-4 pb-16 pt-5 sm:px-6 sm:pt-8">
        <div className="flex items-center justify-between gap-3">
          <BackControl href={backHref} label={backLabel} />

          <Link
            href="/feedback"
            aria-label="Send feedback"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.08),0_8px_20px_-12px_rgba(15,23,42,0.35)] ring-1 ring-slate-900/5 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            <MessageSquare aria-hidden="true" className="size-5" />
          </Link>
        </div>

        <header className="mt-8 text-center sm:mt-10">
          <h1 className="text-[28px] font-black leading-tight tracking-[-0.04em] text-slate-950">
            {title}
          </h1>
          <p className="mx-auto mt-2 max-w-[22rem] text-[15px] leading-relaxed text-slate-600">
            {subtitle}
          </p>
        </header>

        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}
