import { SlidersHorizontal } from "lucide-react";
import { COMMUNITY_MATCH_WEIGHTS } from "@/lib/community-match";

/**
 * The community matcher, drawn with the weights the product actually uses.
 *
 * The numbers are imported from `lib/community-match.ts`, not written into the
 * page, so a change to the product changes what this section claims. That is the
 * point of showing them at all: the alternative is a vague promise about an
 * algorithm nobody can check, and this product has decided not to make one.
 *
 * A skipped optional question is described the way the code behaves — its weight
 * is removed and the remaining ones are renormalised, so skipping never lowers a
 * community's score.
 */

const SIGNALS = [
  {
    label: "Your interests",
    detail: "The community's category is one your interests point at.",
    weight: COMMUNITY_MATCH_WEIGHTS.interest,
  },
  {
    label: "What you want to do together",
    detail: "Its category matches the activities you chose in the questionnaire.",
    weight: COMMUNITY_MATCH_WEIGHTS.activity,
  },
  {
    label: "The group size you prefer",
    detail: "Its real member count falls in the range you picked. Optional.",
    weight: COMMUNITY_MATCH_WEIGHTS.groupSize,
  },
] as const;

export function CommunityWeights() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <SlidersHorizontal aria-hidden="true" className="size-4 text-brand-700" />
          How a community is scored
        </h3>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
          Three signals
        </span>
      </div>

      <ul className="mt-5 flex flex-col gap-4">
        {SIGNALS.map((signal, index) => {
          const percent = Math.round(signal.weight * 100);
          return (
            <li key={signal.label}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-medium text-slate-800">{signal.label}</p>
                <p className="text-sm font-semibold tabular-nums text-brand-800">{percent}%</p>
              </div>
              <div
                role="presentation"
                className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  className="h-full origin-left animate-bar-grow rounded-full bg-brand-500"
                  style={{
                    width: `${percent}%`,
                    animationDelay: `${150 + index * 160}ms`,
                  }}
                />
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{signal.detail}</p>
            </li>
          );
        })}
      </ul>

      <p className="mt-5 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
        Skip the optional question and its weight is removed instead of counted against you. Every
        recommendation arrives with the reasons it earned — never a bare percentage.
      </p>
    </div>
  );
}
