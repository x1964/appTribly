import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/**
 * One labelled section of a profile card.
 *
 * The profile is a single card with a stack of sections in it — interests, then
 * the four favourite lists — and two features draw them (`profiles` for the
 * first, `favorites` for the rest), so the shape lives here rather than being
 * copied into one of them and allowed to drift from the other.
 *
 * The header is deliberately not a `CardTitle`: a section is a shelf, not a
 * page. It is a small uppercase label with the entry count beside it, in the
 * manner of the design reference, and the count is always the real one,
 * including the entries behind the fold — a shelf that said "5" while holding
 * twelve would be the kind of number this product does not show.
 *
 * The fold is `<details>`, not state: it opens without JavaScript, it is
 * keyboard-operable and announced by the platform, and nothing else on the page
 * needs to know whether it is open.
 */
export function ProfileSection({
  title,
  count,
  icon,
  action,
  more,
  children,
}: {
  title: string;
  /** Entries in the whole section, folded or not. Omitted when a section is not a list. */
  count?: number;
  /** The section's mark, drawn before the label. Decorative: the label says it. */
  icon?: ReactNode;
  /** The Edit control. Supplied by the feature, so the section owns no permissions. */
  action?: ReactNode;
  /** What the fold holds, and the words that open it. */
  more?: { label: string; content: ReactNode };
  children: ReactNode;
}) {
  return (
    <section className="px-4 py-4 sm:px-6 sm:py-5">
      <div className="flex items-center gap-2">
        {icon ? (
          <span aria-hidden="true" className="shrink-0 text-slate-400 [&>svg]:size-3.5">
            {icon}
          </span>
        ) : null}

        <h2 className="text-[11px] font-semibold tracking-[0.09em] text-slate-500 uppercase">
          {title}
        </h2>

        {typeof count === "number" ? (
          <span className="text-[11px] font-medium text-slate-400 tabular-nums">{count}</span>
        ) : null}

        {action ? <div className="ms-auto flex items-center gap-1">{action}</div> : null}
      </div>

      <div className="mt-3">
        {children}

        {more ? (
          <details className="group mt-3">
            <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 rounded-md text-xs font-medium text-brand-700 transition-colors hover:text-brand-800 [&::-webkit-details-marker]:hidden">
              <ChevronDown
                aria-hidden="true"
                className="size-3.5 transition-transform group-open:rotate-180"
              />
              {more.label}
            </summary>
            <div className="mt-3">{more.content}</div>
          </details>
        ) : null}
      </div>
    </section>
  );
}
