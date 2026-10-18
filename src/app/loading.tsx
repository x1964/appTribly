import { Loader2 } from "lucide-react";

/** Root-level loading state. Kept deliberately plain so it never flashes. */
export default function Loading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-1 items-center justify-center gap-2 px-4 py-24 text-sm text-slate-500"
    >
      <Loader2 aria-hidden="true" className="size-4 animate-spin" />
      Loading…
    </div>
  );
}
