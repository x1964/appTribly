import { Skeleton } from "@/components/ui/feedback";

/**
 * Loading state shared by the four authentication screens.
 *
 * It is the same white card the real form arrives in, with the same padding
 * and control heights, so nothing on the dark page moves when the form streams
 * in. The card is a `role="status"` region rather than a spinner across the page.
 */
export function AuthFormFallback() {
  return (
    <div className="w-full max-w-[27rem]" role="status" aria-live="polite">
      <span className="sr-only">Loading form…</span>

      <div className="rounded-[1.75rem] border border-white/10 bg-white p-6 shadow-[0_48px_100px_-32px_rgba(0,0,0,0.9)] sm:p-8">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="mt-5 h-9 w-52" />
        <Skeleton className="mt-3 h-5 w-full max-w-[23rem]" />

        <div className="mt-6 flex flex-col gap-4">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </div>
    </div>
  );
}
