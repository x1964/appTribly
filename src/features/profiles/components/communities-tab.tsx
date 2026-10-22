import Link from "next/link";
import { Building2 } from "lucide-react";
import { ProfileSection } from "@/components/shared/profile-section";
import { ButtonLink } from "@/components/ui/button";
import type { TribeSummary } from "@/types/domain";

/**
 * The communities a member belongs to, as a section of their profile.
 *
 * The list is the member's real memberships as the database returns them: RLS on
 * `tribe_memberships` exposes the active memberships of public communities to
 * other members, and everything else only to the member themselves. Nothing here
 * is inferred from a post or a shared interest.
 */
export function CommunitiesTab({
  items,
  failed,
  isSelf,
  truncated,
}: {
  items: TribeSummary[];
  failed: boolean;
  isSelf: boolean;
  /** True when the read stopped at its cap, so the count is a floor, not a total. */
  truncated: boolean;
}) {
  if (failed) {
    return (
      <div className="px-4 py-6 sm:px-6">
        <p className="text-sm text-slate-500">
          We could not load these communities. Refresh the page to try again.
        </p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="px-4 py-8 sm:px-6">
        <div className="flex flex-col items-start gap-3">
          <h2 className="text-sm font-semibold text-slate-900">
            {isSelf ? "You have not joined a community yet" : "No public communities yet"}
          </h2>
          <p className="max-w-prose text-sm leading-relaxed text-slate-500">
            {isSelf
              ? "Communities you join appear here, beside the posts you write in them."
              : "Communities this member has joined will show up here. Private communities stay private."}
          </p>
          {isSelf ? (
            <ButtonLink href="/tribes" variant="outline" size="sm">
              Browse communities
            </ButtonLink>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <ProfileSection
      title="Communities"
      count={items.length}
      icon={<Building2 />}
    >
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((tribe) => (
          <li key={tribe.id}>
            <Link
              href={`/tribes/${tribe.slug}`}
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 transition-colors hover:border-brand-300 hover:bg-brand-50/40"
            >
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700"
              >
                <Building2 className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-900">
                  {tribe.name}
                </span>
                <span className="block truncate text-xs text-slate-500">@{tribe.slug}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {truncated ? (
        <p className="mt-3 text-xs text-slate-500">
          Showing the first {items.length} communities.
        </p>
      ) : null}
    </ProfileSection>
  );
}
