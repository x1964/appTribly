import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Server-rendered pagination. `hrefFor` is a plain function because pagination
 * is only ever rendered from Server Components (never passed to a client
 * component, which would not be serialisable).
 */
export function Pagination({
  page,
  totalPages,
  hrefFor,
  className,
}: {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
  className?: string;
}) {
  if (totalPages <= 1) return null;

  const hasPrevious = page > 1;
  const hasNext = page < totalPages;
  const linkClass =
    "inline-flex h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50";
  const disabledClass =
    "inline-flex h-9 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-400";

  return (
    <nav
      aria-label="Pagination"
      className={cn("flex items-center justify-between gap-3 pt-2", className)}
    >
      {hasPrevious ? (
        <Link href={hrefFor(page - 1)} rel="prev" className={linkClass}>
          <ChevronLeft aria-hidden="true" className="size-4" />
          Previous
        </Link>
      ) : (
        <span aria-hidden="true" className={disabledClass}>
          <ChevronLeft className="size-4" />
          Previous
        </span>
      )}

      <p className="text-sm text-slate-600">
        Page {page} of {totalPages}
      </p>

      {hasNext ? (
        <Link href={hrefFor(page + 1)} rel="next" className={linkClass}>
          Next
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      ) : (
        <span aria-hidden="true" className={disabledClass}>
          Next
          <ChevronRight className="size-4" />
        </span>
      )}
    </nav>
  );
}
