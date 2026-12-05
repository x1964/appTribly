import Link from "next/link";
import { Plus, Users } from "lucide-react";
import { CommunityAvatar } from "@/components/shared/community-avatar";
import { BarSectionHeading } from "@/components/shared/bar-section-heading";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import type { TribeSummary } from "@/types/domain";

/**
 * The member's own communities, drawn as the first band of Connections.
 *
 * Every disc is a real active membership from `v_tribe_listing`. The disc is the
 * community's uploaded logo when it has one (0044); without it the shared
 * `CommunityAvatar` draws the deterministic gradient and the initial, so the
 * band keeps one identity per community without borrowing artwork.
 */
export function ConnectionsCommunities({
  items,
  total,
  failed,
  unreadTribeIds,
}: {
  items: TribeSummary[];
  total: number;
  failed: boolean;
  /** Community ids with posts newer than the member's last visit (0075). */
  unreadTribeIds?: ReadonlySet<string>;
}) {
  if (failed) {
    return (
      <section aria-labelledby="your-communities-heading" className="flex flex-col gap-4">
        <BarSectionHeading
          id="your-communities-heading"
          title="Your Communities"
          action={
            <ButtonLink href="/tribes/new" variant="outline" size="sm">
              <Plus aria-hidden="true" className="size-4" />
              Create
            </ButtonLink>
          }
        />
        <Alert tone="error" title="We could not load your communities">
          <p>Refresh the page to try again. The communities you belong to are unchanged.</p>
        </Alert>
      </section>
    );
  }

  return (
    <section aria-labelledby="your-communities-heading" className="flex flex-col gap-4">
      <BarSectionHeading
        id="your-communities-heading"
        title="Your Communities"
        count={total}
        action={
          <ButtonLink href="/tribes/new" variant="outline" size="sm">
            <Plus aria-hidden="true" className="size-4" />
            Create
          </ButtonLink>
        }
      />

      {items.length === 0 ? (
        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-slate-300 bg-white/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500">
              <Users aria-hidden="true" className="size-5" />
            </span>
            <div>
              <p className="text-sm font-medium text-slate-900">No communities yet</p>
              <p className="mt-0.5 text-sm text-slate-600">
                Join a community around something you care about, and it will appear here.
              </p>
            </div>
          </div>
          <ButtonLink href="/tribes" variant="outline" size="sm" className="shrink-0">
            Find a community
          </ButtonLink>
        </div>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          <ul className="flex min-w-max items-start gap-5">
            {items.map((community) => (
              <li key={community.id} className="w-20">
                <Link
                  href={`/tribes/${community.slug}`}
                  className="group flex flex-col items-center gap-2 text-center"
                >
                  <span className="relative inline-flex">
                    <CommunityAvatar
                      name={community.name}
                      slug={community.slug}
                      src={community.avatarUrl}
                      size="lg"
                      className="size-16 ring-2 ring-white transition-transform group-hover:scale-105"
                    />
                    {unreadTribeIds?.has(community.id) ? (
                      <span className="absolute top-0.5 right-0.5 size-3 rounded-full bg-red-500 ring-2 ring-white" />
                    ) : null}
                  </span>
                  <span className="line-clamp-2 max-w-full break-words text-xs font-medium leading-tight text-slate-700 group-hover:text-slate-950">
                    {community.name}
                  </span>
                </Link>
              </li>
            ))}

            {total > items.length ? (
              <li className="w-20">
                <Link
                  href="/tribes?membership=joined"
                  className="group flex flex-col items-center gap-2 text-center"
                >
                  <span className="flex size-16 items-center justify-center rounded-full border border-dashed border-slate-300 bg-white text-lg font-semibold text-slate-500 transition-colors group-hover:border-slate-400 group-hover:text-slate-700">
                    +{total - items.length}
                  </span>
                  <span className="text-xs font-medium text-slate-600 group-hover:text-slate-900">
                    See all
                  </span>
                </Link>
              </li>
            ) : null}
          </ul>
        </div>
      )}
    </section>
  );
}
