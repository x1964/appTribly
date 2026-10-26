import { Check, Sparkles, UserRound, Users } from "lucide-react";
import { interestEmoji, interestLabel } from "@/lib/labels";

/**
 * The hero's one visual: how a suggestion is actually made.
 *
 * It is a diagram of the mechanism, not a screenshot of somebody's account. The
 * only content in it comes from the real interest catalogue (`lib/labels` reads
 * the same list the database check constraint mirrors), and the sentence under
 * the chips is the same wording `sharedInterestExplanation()` produces on a
 * discovery card for two shared interests. No member, count or testimonial is
 * invented here: an example is labelled as an example.
 *
 * The motion is the explanation. A dashed line flows between the two people
 * while the shared chips settle in, then the badge in the middle states why the
 * pair exists at all. The reduced-motion block in `globals.css` switches every
 * animation off, and the finished state is what remains — nothing is hidden
 * behind an effect.
 */

const SHARED = ["photography", "hiking"] as const;
const YOURS_EXTRA = ["cooking", "reading"] as const;
const THEIRS_EXTRA = ["chess", "running"] as const;

function Person({ label, tone }: { label: string; tone: "you" | "them" }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <span
        className={
          tone === "you"
            ? "grid size-11 place-items-center rounded-full bg-brand-500 text-brand-950 ring-4 ring-brand-100"
            : "grid size-11 place-items-center rounded-full bg-slate-100 text-slate-600 ring-4 ring-slate-50"
        }
      >
        <UserRound aria-hidden="true" className="size-5" />
      </span>
      <span className="text-xs font-medium text-slate-600">{label}</span>
    </div>
  );
}

function InterestChip({ value, shared }: { value: string; shared: boolean }) {
  return (
    <li
      className={
        shared
          ? "inline-flex items-center gap-1.5 rounded-full border border-brand-300 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-900"
          : "inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600"
      }
    >
      {shared ? (
        <Check aria-hidden="true" className="size-3 text-brand-700" />
      ) : (
        <span aria-hidden="true">{interestEmoji(value)}</span>
      )}
      {interestLabel(value)}
    </li>
  );
}

export function MatchPanel() {
  return (
    <figure className="relative isolate">
      <div
        aria-hidden="true"
        className="absolute -inset-6 -z-10 animate-glow rounded-[2.5rem] bg-[radial-gradient(28rem_18rem_at_70%_0%,rgba(0,201,80,0.18),transparent)] blur-2xl"
      />

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-5 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Why you are seeing this person
          </p>
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-500/15 px-2 py-0.5 text-[11px] font-semibold text-brand-900">
            <Sparkles aria-hidden="true" className="size-3" />
            Explained
          </span>
        </div>

        <div className="px-5 py-6">
          <div className="flex items-center gap-2">
            <Person label="You" tone="you" />
            <div className="relative flex-1">
              <div aria-hidden="true" className="dash-line" />
              <span
                aria-hidden="true"
                className="absolute inset-0 grid place-items-center"
              >
                <span className="grid size-7 animate-float-slow place-items-center rounded-full border border-brand-200 bg-white text-brand-700 shadow-sm">
                  <Users aria-hidden="true" className="size-3.5" />
                </span>
              </span>
            </div>
            <Person label="They" tone="them" />
          </div>

          <p className="mt-6 animate-fade-up text-base font-semibold leading-snug text-slate-900 [animation-delay:120ms]">
            You both enjoy {interestLabel(SHARED[0])} and {interestLabel(SHARED[1])}.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            The discovery card names the shared interests themselves instead of a hidden score.
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Your interests
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {SHARED.map((value) => (
                  <InterestChip key={value} value={value} shared />
                ))}
                {YOURS_EXTRA.map((value) => (
                  <InterestChip key={value} value={value} shared={false} />
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Their interests
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {SHARED.map((value) => (
                  <InterestChip key={value} value={value} shared />
                ))}
                {THEIRS_EXTRA.map((value) => (
                  <InterestChip key={value} value={value} shared={false} />
                ))}
              </ul>
            </div>
          </div>

          <ul className="mt-5 flex flex-col gap-1.5 text-xs text-slate-600">
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-500" />
              Ranked by how many interests you share — not by followers or engagement.
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-500" />
              Only members who chose to appear in discovery are listed at all.
            </li>
          </ul>
        </div>
      </div>

      <figcaption className="mt-3 text-center text-xs text-slate-500">
        An example discovery card, built from the product&apos;s own interest catalogue.
      </figcaption>
    </figure>
  );
}
