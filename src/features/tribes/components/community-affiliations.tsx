import Link from "next/link";
import Image from "next/image";
import { Unlink, Users } from "lucide-react";
import { removeCommunityAffiliationAction } from "@/features/tribes/actions";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { tribeCategoryLabel } from "@/lib/labels";
import { pluralize } from "@/lib/utils";
import type { CommunityAffiliation } from "@/types/domain";

/**
 * The Tribes tab: communities this one has chosen to link.
 *
 * Every entry is a real affiliation row pointing at a community the viewer can
 * see; RLS decides which links are readable. Managers can unlink one, and the
 * delete policy re-checks the role.
 */
export function CommunityAffiliations({
  tribeId,
  items,
  canManage,
}: {
  tribeId: string;
  items: CommunityAffiliation[];
  canManage: boolean;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-10 text-center">
        <p className="text-sm font-medium text-slate-700">No linked tribes yet</p>
        <p className="mt-1 text-sm text-slate-500">
          {canManage
            ? "Link a related community below to help members find it."
            : "This community has not linked any other communities yet."}
        </p>
      </div>
    );
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <li
          key={item.affiliatedTribeId}
          className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4"
        >
          <div className="flex items-start gap-3">
            <div className="relative size-12 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
              {item.avatarUrl ? (
                <Image
                  src={item.avatarUrl}
                  alt={`Picture for ${item.name}`}
                  fill
                  unoptimized
                  sizes="48px"
                  className="object-cover"
                />
              ) : (
                <span className="flex h-full items-center justify-center text-sm font-semibold text-slate-500">
                  {item.name.slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/tribes/${item.slug}`}
                  className="truncate text-sm font-semibold text-slate-900 hover:text-brand-800"
                >
                  {item.name}
                </Link>
                <Badge tone="neutral">{tribeCategoryLabel(item.category)}</Badge>
              </p>
              {item.shortDescription ? (
                <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                  {item.shortDescription}
                </p>
              ) : null}
              <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                <Users aria-hidden="true" className="size-3.5" />
                {pluralize(item.memberCount, "member")}
              </p>
            </div>
          </div>

          {canManage ? (
            <form action={removeCommunityAffiliationAction} className="self-start">
              <input type="hidden" name="tribeId" value={tribeId} />
              <input type="hidden" name="affiliateId" value={item.affiliatedTribeId} />
              <SubmitButton variant="ghost" size="sm" pendingLabel="Unlinking…">
                <Unlink aria-hidden="true" className="size-4" />
                Unlink
              </SubmitButton>
            </form>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
