import Link from "next/link";
import { Sparkles, Users } from "lucide-react";
import { tribeCoverTone } from "@/features/feed/rules";
import { ButtonLink } from "@/components/ui/button";
import { tribeCategoryLabel } from "@/lib/labels";
import { excerpt, pluralize } from "@/lib/utils";
import type { TribeSummary } from "@/types/domain";

/**
 * A community suggestion woven between two posts.
 *
 * Everything on it is a real field of the tribe row: its name, its category, its
 * stored member count. There is no cover photograph because tribes have none; the
 * band is a deterministic gradient, pure decoration, and it is labelled as
 * decorative.
 *
 * The label sits above the cover so a reader can never mistake a suggestion for
 * a post: it is marked as a recommendation before it is read, not after.
 */
export function TribeRecommendationCard({ tribe }: { tribe: TribeSummary }) {
  return (
    <article
      aria-label={`Suggested community: ${tribe.name}`}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
    >
      <p className="flex items-center gap-1.5 border-b border-slate-100 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        <Sparkles aria-hidden="true" className="size-3.5 text-brand-700" />
        Suggested community
        <span className="ms-auto font-medium normal-case tracking-normal text-slate-400">
          Not a post
        </span>
      </p>

      <div
        aria-hidden="true"
        className={`h-24 w-full bg-gradient-to-br ${tribeCoverTone(tribe.slug)}`}
      />

      <div className="px-4 pb-4">
        <div className="-mt-7 flex items-end justify-between gap-3">
          <span
            aria-hidden="true"
            className={`flex size-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${tribeCoverTone(
              tribe.slug,
            )} text-lg font-bold text-white ring-4 ring-white`}
          >
            {tribe.name.slice(0, 1).toUpperCase()}
          </span>

          <ButtonLink href={`/tribes/${tribe.slug}`} size="sm" variant="outline">
            Explore
          </ButtonLink>
        </div>

        <h3 className="mt-2 text-base font-semibold text-slate-900">
          <Link href={`/tribes/${tribe.slug}`} className="hover:text-brand-800">
            {tribe.name}
          </Link>
        </h3>
        <p className="text-xs text-slate-500">{tribeCategoryLabel(tribe.category)}</p>

        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {excerpt(tribe.description, 160)}
        </p>

        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <Users aria-hidden="true" className="size-3.5" />
            {tribe.memberCount} {pluralize(tribe.memberCount, "member")}
          </span>
        </p>
      </div>
    </article>
  );
}
