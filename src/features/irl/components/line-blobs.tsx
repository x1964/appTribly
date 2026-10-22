import Link from "next/link";
import { blobPosition, blobTone, matchReason } from "@/features/irl/rules";
import type { IrlBlobTone } from "@/features/irl/rules";
import { cn } from "@/lib/utils";
import type { IrlMatch } from "@/types/domain";
import { profileHref } from "@/lib/username";

const TONES: Record<IrlBlobTone, string> = {
  lime: "bg-[#b4ec4d]",
  orange: "bg-[#fb9a4b]",
  violet: "bg-[#bd8bf5]",
  sky: "bg-[#45b8ef]",
};

/**
 * The scattered faces on the waiting screen.
 *
 * Each disc is one real matched member returned by `irl_line_matches()` and
 * links to their profile. Nothing is drawn when nobody matched: the empty state
 * is a single neutral disc and an explanation, never decorative "people" that
 * would look like a queue the database does not have.
 */
export function LineBlobs({ matches, city }: { matches: IrlMatch[]; city: string }) {
  if (matches.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
        <span className="inline-flex size-20 items-center justify-center rounded-full bg-brand-100 text-brand-800 ring-4 ring-white/70">
          <Smiley className="size-10" />
        </span>
        <p className="max-w-xs text-sm leading-relaxed text-slate-500">
          Your place is saved. Anyone who matches your areas will appear here.
        </p>
      </div>
    );
  }

  return (
    <ul className="relative h-full w-full" aria-label="People in your areas">
      {matches.map((match, index) => {
        const position = blobPosition(match.memberId, index);
        const reason = matchReason(city, match.sharedAreas, match.sharedDays);
        const big = index % 3 === 0;
        return (
          <li
            key={match.memberId}
            style={{ top: `${position.top}%`, left: `${position.left}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2"
          >
            <Link
              href={profileHref(match.username)}
              aria-label={`${match.displayName} — ${reason}`}
              title={`${match.displayName} · ${reason}`}
              className={cn(
                "flex items-center justify-center rounded-full text-slate-900/75 shadow-lg ring-2 ring-white/60 transition hover:scale-110 focus-visible:scale-110",
                TONES[blobTone(match.memberId)],
                big ? "size-14 sm:size-16" : "size-11 sm:size-12",
              )}
            >
              <Smiley className={big ? "size-7 sm:size-8" : "size-6"} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Smiley({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M8 9.6c.65-.75 1.45-.75 2.1 0" />
      <path d="M13.9 9.6c.65-.75 1.45-.75 2.1 0" />
      <path d="M8.4 14.2c1 1.15 2.2 1.75 3.6 1.75s2.6-.6 3.6-1.75" />
    </svg>
  );
}
