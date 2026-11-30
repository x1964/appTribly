import { INTEREST_OPTIONS } from "@/lib/constants";
import { interestLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";

/**
 * The interest catalogue, moving as a sea.
 *
 * Every label is read from `INTEREST_OPTIONS`, the same catalogue the database's
 * check constraints mirror and onboarding asks the member to choose from, so the
 * background can never advertise an interest the product does not offer.
 *
 * The wave is built rather than simulated. Three things work together:
 *
 *   1. each label sits at its own point on a sine curve, so a row bends;
 *   2. each label bobs on a delay that steps along the row, so the crest
 *      travels instead of the whole row rising in step;
 *   3. each row sways and tilts on its own duration and offset, alternating
 *      direction, so no two lines ever move together.
 *
 * Nothing scrolls sideways: a marquee reads as a ticker, while a row that
 * undulates in place reads as water. The rows are wider than the panel and
 * masked at the edges, so words dissolve out of the frame instead of being cut
 * by it, and each label keeps its own width, so no two words ever collide.
 *
 * Purely presentational: `aria-hidden`, no pointer events, and the global
 * `prefers-reduced-motion` block stops every animation here.
 */

type Row = {
  items: number;
  amplitude: number;
  size: string;
  tone: string;
  drift: string;
  phase: number;
};

const ROWS: Row[] = [
  {
    items: 7,
    amplitude: 22,
    size: "text-[26px]",
    tone: "text-white/[0.22]",
    drift: "26s",
    phase: 0.4,
  },
  {
    items: 8,
    amplitude: 17,
    size: "text-[20px]",
    tone: "text-white/[0.16]",
    drift: "21s",
    phase: 1.9,
  },
  {
    items: 9,
    amplitude: 13,
    size: "text-[16px]",
    tone: "text-white/[0.12]",
    drift: "31s",
    phase: 3.3,
  },
  {
    items: 10,
    amplitude: 10,
    size: "text-[13px]",
    tone: "text-white/[0.09]",
    drift: "36s",
    phase: 4.8,
  },
];

/** The row's labels, picked from the catalogue with a different stride per row. */
function labelsFor(row: number, count: number) {
  return Array.from(
    { length: count },
    (_, index) => INTEREST_OPTIONS[(row * 9 + index * 5) % INTEREST_OPTIONS.length].value,
  );
}

function WaveRow({ row, index }: { row: Row; index: number }) {
  const values = labelsFor(index, row.items);

  return (
    <div
      className="animate-wave-drift flex h-full items-center"
      style={{ animationDuration: row.drift, animationDelay: `${-index * 3.5}s` }}
    >
      <div className="flex w-max items-center gap-x-9 pl-[13%]">
        {values.map((value, item) => {
          const lift = Math.sin(item * 0.9 + row.phase) * row.amplitude;

          return (
            <span
              key={`${item}-${value}`}
              className={cn(
                "inline-block shrink-0 whitespace-nowrap font-semibold uppercase",
                row.size,
                row.tone,
                index % 2 === 0 ? "tracking-[0.04em]" : "tracking-[0.1em]",
              )}
              style={{ transform: `translateY(${lift.toFixed(2)}px)` }}
            >
              <span
                className="inline-block animate-wave-bob"
                style={{ animationDelay: `${-(item * 0.9 + index * 0.5)}s` }}
              >
                {interestLabel(value)}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function InterestWave({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none flex w-full flex-col justify-between overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_14%,black_86%,transparent)]",
        className,
      )}
    >
      {ROWS.map((row, index) => (
        <div key={index} className="h-[7rem]">
          <WaveRow row={row} index={index} />
        </div>
      ))}
    </div>
  );
}
