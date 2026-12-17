import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import type { Locale } from "@/lib/i18n";
import { messages } from "@/lib/i18n/messages";
import { profileHref } from "@/lib/username";
import { cn } from "@/lib/utils";
import type { ProfileSummary, TribeSummary } from "@/types/domain";

/**
 * The actionable half of a smart empty state.
 *
 * An empty feed, an empty events list or an empty discovery result is a
 * cold-start moment, not a dead end: this block offers the people already into
 * the same things (real rows from `v_profile_discovery`, which already excludes
 * private profiles and blocked pairs) and public communities worth joining.
 * Both lists are props — the page decides what "relevant" means for its own
 * filter — so this component never queries and never invents a member.
 *
 * Renders nothing when both lists are empty: an empty-state box with nothing
 * inside it would be the same blank screen with extra steps.
 */
export function EmptyStateSuggestions({
  members = [],
  communities = [],
  locale = "en",
  className,
}: {
  members?: ProfileSummary[];
  communities?: TribeSummary[];
  locale?: Locale;
  className?: string;
}) {
  const copy = messages[locale].emptySuggestions;
  if (members.length === 0 && communities.length === 0) return null;

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {members.length > 0 ? (
        <section aria-label={copy.membersTitle}>
          <h3 className="text-sm font-semibold text-slate-900">{copy.membersTitle}</h3>
          <ul className="mt-2 flex flex-col gap-1">
            {members.map((member) => (
              <li key={member.id}>
                <Link
                  href={profileHref(member.username)}
                  className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-white"
                >
                  <Avatar name={member.displayName} src={member.avatarUrl} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">
                      {member.displayName}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      @{member.username}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/discover"
            className="mt-1 inline-flex min-h-11 items-center px-2 text-sm font-medium text-brand-800 underline-offset-2 hover:underline"
          >
            {copy.browseDiscovery}
          </Link>
        </section>
      ) : null}

      {communities.length > 0 ? (
        <section aria-label={copy.communitiesTitle}>
          <h3 className="text-sm font-semibold text-slate-900">{copy.communitiesTitle}</h3>
          <ul className="mt-2 flex flex-col gap-1">
            {communities.map((community) => (
              <li key={community.id}>
                <Link
                  href={`/tribes/${community.slug}`}
                  className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-white"
                >
                  <Avatar name={community.name} src={community.avatarUrl} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">
                      {community.name}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {community.category} · {community.memberCount}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/tribes"
            className="mt-1 inline-flex min-h-11 items-center px-2 text-sm font-medium text-brand-800 underline-offset-2 hover:underline"
          >
            {copy.browseCommunities}
          </Link>
        </section>
      ) : null}
    </div>
  );
}
