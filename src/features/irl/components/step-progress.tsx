import { cn } from "@/lib/utils";

/**
 * The three-segment progress mark from the reference.
 *
 * The current step is a long green bar, steps already answered are short
 * green bars, and steps still ahead are pale dots. It is decoration plus a
 * position, so the numeric "Step 1 of 3" is announced to assistive tech while
 * the bars are hidden from it.
 */
export function StepProgress({ step, total }: { step: number; total: number }) {
  return (
    <div
      role="progressbar"
      aria-label={`Step ${step} of ${total}`}
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={step}
      className="mx-auto mt-8 flex items-center justify-center gap-2 sm:mt-10"
    >
      {Array.from({ length: total }, (_, index) => {
        const position = index + 1;
        const state = position < step ? "done" : position === step ? "current" : "ahead";
        return (
          <span
            key={position}
            aria-hidden="true"
            className={cn(
              "h-2 rounded-full transition-all",
              state === "current" && "w-8 bg-brand-500",
              state === "done" && "w-2 bg-brand-400",
              state === "ahead" && "w-2 bg-brand-200",
            )}
          />
        );
      })}
    </div>
  );
}
