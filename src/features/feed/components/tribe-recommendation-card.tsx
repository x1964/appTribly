import Image from "next/image";
import Link from "next/link";
import { Sparkles, Users } from "lucide-react";
import { CommunityAvatar } from "@/components/shared/community-avatar";
import { tribeCoverTone } from "@/lib/community-artwork";
import { ButtonLink } from "@/components/ui/button";
import { tribeCategoryLabel } from "@/lib/labels";
import { excerpt, pluralize } from "@/lib/utils";
import type { TribeSummary } from "@/types/domain";

/**
 * A community suggestion woven between two posts.
 *
 * Everything on it is a real field of the tribe row: its uploaded cover and
 * avatar when the owner added them (0044), otherwise the deterministic gradient
 * and initial that stand in for artwork that does not exist. The member count is
 * the stored one.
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
      <p className="flex items-center gap-1.5 border-b border-slate-100 px-3.5 py-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase sm:px-4">
        <Sparkles aria-hidden="true" className="size-3.5 text-brand-700" />
        Suggested community
        <span className="ms-auto shrink-0 font-medium tracking-normal text-slate-400 normal-case">
          Not a post
        </span>
      </p>

      <div className="relative h-20 w-full overflow-hidden bg-slate-100 sm:h-24">
        {tribe.coverUrl ? (
          <Image
            src={tribe.coverUrl}
            alt=""
            fill
            unoptimized
            sizes="(min-width: 640px) 40rem, 100vw"
            className="object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className={`h-full w-full bg-gradient-to-br ${tribeCoverTone(tribe.slug)}`}
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-slate-950/25 to-transparent"
        />
      </div>

      <div className="px-3.5 pb-3.5 sm:px-4 sm:pb-4">
        <div className="-mt-7 flex items-end justify-between gap-3">
          <CommunityAvatar
            name={tribe.name}
            slug={tribe.slug}
            src={tribe.avatarUrl}
            size="lg"
            className="size-14 border-4 border-white ring-1 ring-slate-900/5"
          />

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
