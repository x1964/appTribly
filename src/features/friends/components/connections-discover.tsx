import Link from "next/link";
import { ArrowRight, Sparkles, Users } from "lucide-react";
import { tribeCoverTone } from "@/features/feed/rules";
import { communityMatchesInterests } from "@/features/tribes/rules";
import { Badge } from "@/components/ui/badge";
import { tribeCategoryLabel } from "@/lib/labels";
import { excerpt, pluralize } from "@/lib/utils";
import type { TribeSummary } from "@/types/domain";

const MAX_VISIBLE_TAGS = 4;

/**
 * The Discover shelf on Connections.
 *
 * The cards are public communities the viewer has not joined, ordered by the
 * categories their own interests resolve to and then by real size. Each card
 * names its category and the reason for a "For you" label is the same set the
 * ordering used, so the badge is explainable.
 *
 * There is no cover photograph because communities have no artwork. The band is
 * a deterministic gradient and the tile is the community's first letter: visual
 * identity made from real fields, never a borrowed image.
 */
export function ConnectionsDiscover({
  communities,
  categories,
  tagLabels,
}: {
  communities: TribeSummary[];
  categories: string[];
  tagLabels?: Map<string, string>;
}) {
  return (
    <section aria-labelledby="discover-communities-heading" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2
          id="discover-communities-heading"
          className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500"
        >
          Discover communities
        </h2>
        <Link
          href="/tribes"
          aria-label="Browse every community"
          className="inline-flex size-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-xs transition-colors hover:border-slate-300 hover:text-slate-900"
        >
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>

      {communities.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white/60 p-4 text-sm text-slate-600">
          There are no public communities left to discover right now.{" "}
          <Link href="/tribes/new" className="font-medium text-brand-800 underline">
            Start one
          </Link>{" "}
          around something you care about.
        </p>
      ) : (
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-4">
          {communities.map((community) => {
            const forYou = communityMatchesInterests(community.category, categories);
            const visibleTags = community.tags.slice(0, MAX_VISIBLE_TAGS);
            const hiddenTags = community.tags.length - visibleTags.length;

            return (
              <Link
                key={community.id}
                href={`/tribes/${community.slug}`}
                className="group flex snap-start flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-md"
              >
                <div
                  aria-hidden="true"
                  className={`relative h-24 w-full overflow-hidden bg-gradient-to-br ${tribeCoverTone(
                    community.slug,
                  )}`}
                >
                  <span className="absolute -end-6 -top-8 size-24 rounded-full bg-white/15" />
                  <span className="absolute -bottom-8 start-10 size-20 rounded-full bg-white/10" />
                  <span className="absolute end-4 bottom-3 text-4xl font-black leading-none text-white/80">
                    {community.name.slice(0, 1).toUpperCase()}
                  </span>
                  {forYou ? (
                    <span className="absolute start-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-[10px] font-semibold text-brand-900 shadow-sm">
                      <Sparkles aria-hidden="true" className="size-3" />
                      For you
                    </span>
                  ) : null}
                </div>

                <div className="relative flex flex-1 flex-col px-4 pb-4">
                  <span
                    aria-hidden="true"
                    className={`-mt-6 flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br ${tribeCoverTone(
                      community.slug,
                    )} text-lg font-bold text-white ring-4 ring-white`}
                  >
                    {community.name.slice(0, 1).toUpperCase()}
                  </span>

                  <h3 className="mt-2 line-clamp-1 text-base font-semibold text-slate-900 group-hover:text-brand-900">
                    {community.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {tribeCategoryLabel(community.category)}
                  </p>
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">
                    {excerpt(community.description, 110)}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Badge tone="brand">{tribeCategoryLabel(community.category)}</Badge>
                    {visibleTags.map((tag) => (
                      <Badge key={tag} tone="neutral">
                        {tagLabels?.get(tag) ?? tag}
                      </Badge>
                    ))}
                    {hiddenTags > 0 ? <Badge tone="neutral">+{hiddenTags}</Badge> : null}
                  </div>

                  <p className="mt-auto flex items-center gap-1 pt-3 text-xs text-slate-500">
                    <Users aria-hidden="true" className="size-3.5" />
                    {community.memberCount} {pluralize(community.memberCount, "member")}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
