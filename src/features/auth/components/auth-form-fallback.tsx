import { Skeleton } from "@/components/ui/feedback";

/**
 * Loading state shared by the four authentication screens.
 *
 * It mirrors the shape of `AuthCard` — the heading on the page and one sheet
 * below it — so the real form arrives without moving anything around it.
 */
export function AuthFormFallback() {
  return (
    <div className="w-full max-w-[27rem]" role="status" aria-live="polite">
      <span className="sr-only">Loading form…</span>
      <div className="mb-9 flex flex-col items-center gap-4 lg:hidden">
        <Skeleton className="h-10 w-28" />
        <Skeleton className="h-3 w-44" />
      </div>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="mt-3 h-10 w-full max-w-[24rem]" />
      <div className="mt-7 rounded-[1.75rem] border border-white/70 bg-white p-5 shadow-[0_24px_50px_-28px_rgba(3,46,22,0.38)] ring-1 ring-slate-900/[0.04] sm:p-7">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      </div>
    </div>
  );
}
