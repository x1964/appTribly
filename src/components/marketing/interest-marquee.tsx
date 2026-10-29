import { INTEREST_OPTIONS } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * The interest catalogue, moving.
 *
 * Two rows of the same real list (`INTEREST_OPTIONS`, the one the database's
 * check constraints mirror) travel in opposite directions, so the strip reads as
 * a living catalogue rather than a decoration with invented labels. Each row is
 * rendered twice: the second copy is `aria-hidden` and exists only so the -50%
 * translate lands on a seam.
 *
 * The clipping lives on the row, not on the strip: a `w-max` track inside a
 * full-width row scrolls invisibly under the mask instead of widening the page.
 * Hovering pauses a row so a label can actually be read, and the reduced-motion
 * state drops the second copy and wraps the first — the same content, standing
 * still.
 */

const HALF = Math.ceil(INTEREST_OPTIONS.length / 2);
const ROWS = [INTEREST_OPTIONS.slice(0, HALF), INTEREST_OPTIONS.slice(HALF)];

function Chips({
  options,
}: {
  options: readonly (typeof INTEREST_OPTIONS)[number][];
}) {
  return (
    <ul className="flex shrink-0 items-center gap-2 pr-2">
      {options.map((option) => (
        <li
          key={option.value}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 shadow-xs"
        >
          <span aria-hidden="true">{option.emoji}</span>
          {option.label}
        </li>
      ))}
    </ul>
  );
}

export function InterestMarquee() {
  return (
    <div className="flex flex-col gap-2 [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)] motion-reduce:[mask-image:none]">
      {ROWS.map((row, index) => (
        <div
          key={index}
          className="group w-full overflow-hidden motion-reduce:overflow-visible"
        >
          <div
            className={cn(
              "flex w-max group-hover:[animation-play-state:paused] motion-reduce:w-full motion-reduce:flex-wrap",
              index === 0 ? "animate-marquee-left" : "animate-marquee-right",
            )}
          >
            <Chips options={row} />
            <div aria-hidden="true" className="motion-reduce:hidden">
              <Chips options={row} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
