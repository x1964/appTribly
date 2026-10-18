import { Skeleton } from "@/components/ui/feedback";

/** Loading state shared by the four authentication screens. */
export function AuthFormFallback() {
  return (
    <div className="w-full max-w-md" role="status" aria-live="polite">
      <span className="sr-only">Loading form…</span>
      <div className="mb-6 flex justify-center">
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="mt-2 h-4 w-full" />
        <div className="mt-6 flex flex-col gap-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </div>
  );
}
