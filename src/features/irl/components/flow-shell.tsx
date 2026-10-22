import type { ReactNode } from "react";
import Link from "next/link";
import { StepProgress } from "@/features/irl/components/step-progress";
import { cn } from "@/lib/utils";

/**
 * The shared frame of the IRL flow.
 *
 * The reference draws one calm, mint surface with a floating back control and a
 * centred question. Every step uses this frame, so the screens read as one
 * journey instead of a set of unrelated pages. The frame is intentionally
 * narrower than the application shell: a decision screen should not compete
 * with a feed.
 *
 * `narrow` tightens the column further for the screens that are one question
 * and a list of cards, which is how the reference draws them.
 */
export function IrlFlowShell({
  backHref,
  backLabel,
  step,
  progressLabel,
  action,
  icon,
  title,
  subtitle,
  children,
  footer,
  narrow,
}: {
  backHref: string;
  backLabel: string;
  /** 1-3 on the three preference steps; omitted on the city/activity pickers. */
  step?: 1 | 2 | 3;
  /** What the three progress marks mean on this screen. */
  progressLabel?: string;
  /** A control that belongs in the top-right (for example "Leave the line"). */
  action?: ReactNode;
  /** The activity's glyph, when the step is about one activity. */
  icon?: ReactNode;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** A tighter column, for the screens that are one question and a list. */
  narrow?: boolean;
}) {
  return (
    <div className="relative isolate min-h-[calc(100dvh-var(--shell-topbar-height)-var(--shell-bottom-nav-height))] overflow-hidden bg-brand-50">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_55%_at_50%_-8%,#b7f2d3_0%,rgba(183,242,211,0.45)_38%,transparent_72%)]"
      />

      <div
        className={cn(
          "relative mx-auto flex w-full flex-col px-4 pb-16 pt-5 sm:px-6 sm:pt-8",
          narrow ? "max-w-sm" : "max-w-2xl",
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <BackControl href={backHref} label={backLabel} />
          {action}
        </div>

        {step ? <StepProgress step={step} total={3} label={progressLabel} /> : null}

        {icon ? (
          <div aria-hidden="true" className="mt-6 flex justify-center text-5xl leading-none drop-shadow-sm">
            {icon}
          </div>
        ) : null}

        <header className={icon ? "mt-4 text-center sm:mt-5" : "mt-8 text-center sm:mt-10"}>
          <h1 className="text-[2rem] font-black leading-[1.12] tracking-tight text-slate-950 sm:text-4xl">
            {title}
          </h1>
          {subtitle ? (
            <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-slate-500 sm:text-base">
              {subtitle}
            </p>
          ) : null}
        </header>

        <div className="mt-6 sm:mt-7">{children}</div>

        {footer ? <div className="mt-auto pt-10">{footer}</div> : null}
      </div>
    </div>
  );
}

export function BackControl({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.08),0_8px_20px_-12px_rgba(15,23,42,0.35)] ring-1 ring-slate-900/5 transition hover:bg-slate-50"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-5"
      >
        <path d="m15 18-6-6 6-6" />
      </svg>
    </Link>
  );
}
