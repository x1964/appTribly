import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";

/**
 * The in-person safety line.
 *
 * One wording, two pages: a scheduled meetup's detail page and an IRL activity's
 * detail page. It states what the product actually guarantees — a public venue
 * is required and a home address is rejected by the database — and what it does
 * not: Tribly does not vet hosts or venues. It never implies verification.
 *
 * It used to be a three-point card. The three points repeated the same two
 * facts, so the card outweighed the meetup it was describing and the IRL page
 * printed the "does not vet" sentence twice. One line keeps the promise, the
 * limit of the promise and the way to report, without a second panel.
 *
 * `reportAction` is the sentence that tells the reader how to report. The meetup
 * page already carries a report dialog, so it passes nothing; the IRL activity
 * page points at the feedback form instead, so the line stays true on both.
 */
export function SessionSafetyNote({ reportAction }: { reportAction?: ReactNode }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs leading-relaxed text-slate-600">
      <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-brand-700" />
      <span>
        Public place only. Tribly does not vet hosts or venues — check the plan before you go.
      </span>
      {reportAction ? (
        <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          {reportAction}
        </span>
      ) : null}
    </p>
  );
}
