import Link from "next/link";
import { Sparkles, Users } from "lucide-react";
import { tribeCoverTone } from "@/features/feed/rules";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { tribeCategoryLabel } from "@/lib/labels";
import { excerpt, pluralize } from "@/lib/utils";
import type { TribeRecommendation } from "@/features/feed/rules";

const MAX_VISIBLE_TAGS = 4;

/**
 * A community suggestion woven between two posts.
 *
 * Everything on it is a real field of the tribe row: its name, its category, its
 * own tag list, its stored member count, and the tags it shares with the
 * viewer's profile — which is what the "matches your skills" line is allowed to
 * say. There is no cover photograph because tribes have none; the band is a
 * deterministic gradient, pure decoration, and it is labelled as decorative.
 *
 * The label sits above the cover so a reader can never mistake a suggestion for
 * a post: it is marked as a recommendation before it is read, not after.
 */
export function TribeRecommendationCard({
  recommendation,
  tagLabels,
}: {
  recommendation: TribeRecommendation;
  /** Catalogue slug → human name, so tags read "Next.js" rather than "nextjs". */
  tagLabels?: Map<string, string>;
}) {
  const { tribe, matchedTags } = recommendation;
  const visibleTags = tribe.tags.slice(0, MAX_VISIBLE_TAGS);
  const hiddenTagCount = tribe.tags.length - visibleTags.length;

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

        {visibleTags.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {visibleTags.map((tag) => (
              <li key={tag}>
                <Badge tone={matchedTags.includes(tag) ? "brand" : "neutral"}>
                  {tagLabels?.get(tag) ?? tag}
                </Badge>
              </li>
            ))}
            {hiddenTagCount > 0 ? (
              <li>
                <Badge tone="neutral">+{hiddenTagCount}</Badge>
              </li>
            ) : null}
          </ul>
        ) : null}

        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <Users aria-hidden="true" className="size-3.5" />
            {tribe.memberCount} {pluralize(tribe.memberCount, "member")}
          </span>
          {matchedTags.length > 0 ? (
            <span className="font-medium text-brand-800">
              {matchedTags.length} {pluralize(matchedTags.length, "skill")} you already list
            </span>
          ) : null}
        </p>
      </div>
    </article>
  );
}
