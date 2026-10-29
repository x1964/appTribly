import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Sparkles, Users } from "lucide-react";
import { CommunityAvatar } from "@/components/shared/community-avatar";
import { communityMatchesInterests } from "@/features/tribes/rules";
import { Badge } from "@/components/ui/badge";
import { tribeCoverTone } from "@/lib/community-artwork";
import { tribeCategoryLabel } from "@/lib/labels";
import { excerpt, pluralize } from "@/lib/utils";
import type { TribeSummary } from "@/types/domain";

/**
 * The Discover shelf on Connections.
 *
 * The cards are public communities the viewer has not joined, ordered by the
 * categories their own interests resolve to and then by real size. Each card
 * names its category and the reason for a "For you" label is the same set the
 * ordering used, so the badge is explainable.
 *
 * A community's uploaded cover and logo are used when the owner added them
 * (0044). When they did not, the band is the deterministic gradient and the tile
 * is the community's initial: visual identity made from real fields, never a
 * borrowed image.
 */
export function ConnectionsDiscover({
  communities,
  categories,
}: {
  communities: TribeSummary[];
  categories: string[];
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
          className="group inline-flex size-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-xs transition-[color,border-color,transform] hover:-translate-x-0.5 hover:border-slate-300 hover:text-slate-900"
        >
          <ArrowRight
            aria-hidden="true"
            className="size-4 transition-transform duration-200 group-hover:-translate-x-0.5 motion-reduce:group-hover:translate-x-0"
          />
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
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-4 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-4">
          {communities.map((community) => {
            const forYou = communityMatchesInterests(community.category, categories);

            return (
              <Link
                key={community.id}
                href={`/tribes/${community.slug}`}
                className="group flex snap-start flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="relative h-24 w-full overflow-hidden bg-slate-100">
                  {community.coverUrl ? (
                    <Image
                      src={community.coverUrl}
                      alt=""
                      fill
                      unoptimized
                      sizes="(min-width: 1280px) 18rem, (min-width: 640px) 45vw, 100vw"
                      className="object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className={`h-full w-full bg-gradient-to-br ${tribeCoverTone(
                        community.slug,
                      )}`}
                    >
                      <span className="absolute -end-6 -top-8 size-24 rounded-full bg-white/15" />
                      <span className="absolute -bottom-8 start-10 size-20 rounded-full bg-white/10" />
                      <span className="absolute end-4 bottom-3 text-4xl font-black leading-none text-white/80">
                        {community.name.slice(0, 1).toUpperCase()}
                      </span>
                    </div>
                  )}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-slate-950/25 to-transparent"
                  />
                  {forYou ? (
                    <span className="absolute start-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-[10px] font-semibold text-brand-900 shadow-sm">
                      <Sparkles aria-hidden="true" className="size-3" />
                      For you
                    </span>
                  ) : null}
                </div>

                <div className="relative flex flex-1 flex-col px-4 pb-4">
                  <CommunityAvatar
                    name={community.name}
                    slug={community.slug}
                    src={community.avatarUrl}
                    size="md"
                    shape="tile"
                    className="-mt-6 size-12 ring-4 ring-white"
                  />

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
