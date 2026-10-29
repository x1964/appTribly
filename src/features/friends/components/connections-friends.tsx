import Link from "next/link";
import { Compass, Inbox, UserRoundPlus } from "lucide-react";
import {
  CONNECTIONS_HREF,
  FRIEND_REQUESTS_HREF,
  friendCountSummary,
} from "@/features/friends/rules";
import { Avatar } from "@/components/ui/avatar";
import { Alert } from "@/components/ui/alert";
import { BarSectionHeading } from "@/components/shared/bar-section-heading";
import { ButtonLink } from "@/components/ui/button";
import type { FriendOverviewResult } from "@/features/friends/types";
import { profileHref } from "@/lib/username";

const FRIEND_ROW_LIMIT = 10;

/**
 * "Your connections", as the Connections dashboard draws it.
 *
 * The avatars are accepted connections from the same `v_friend_list` the full
 * list reads. The row is a preview with an explicit "See all", never the whole
 * list pretending to be complete. A missing 0011 is named rather than drawn as
 * "no connections".
 */
export function ConnectionsFriends({ result }: { result: FriendOverviewResult }) {
  if (result.status === "error") {
    return (
      <section aria-labelledby="your-connections-heading" className="flex flex-col gap-4">
        <BarSectionHeading id="your-connections-heading" title="Your connections" />
        {result.needsMigration ? (
          <Alert tone="warning" title="Connections need a database update">
            <p>
              This project has not had{" "}
              <code>supabase/migrations/0011_friendship.sql</code> applied yet, so there is no
              connection to read. Apply the migration and reload this page.
            </p>
          </Alert>
        ) : (
          <Alert tone="error" title="We could not load your connections">
            <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
          </Alert>
        )}
      </section>
    );
  }

  const { overview } = result;
  const friends = overview.friends.items.slice(0, FRIEND_ROW_LIMIT);
  const incoming = overview.incoming.total;

  return (
    <section aria-labelledby="your-connections-heading" className="flex flex-col gap-4">
      <BarSectionHeading
        id="your-connections-heading"
        title="Your connections"
        count={overview.friends.total}
        action={
          <>
            <ButtonLink href={`${CONNECTIONS_HREF}?tab=friends`} variant="outline" size="sm">
              See all
            </ButtonLink>
            <ButtonLink href="/discover" variant="outline" size="sm">
              <Compass aria-hidden="true" className="size-4" />
              Discover
            </ButtonLink>
            <ButtonLink
              href={FRIEND_REQUESTS_HREF}
              variant="outline"
              size="sm"
              aria-label={`Connection requests, ${incoming} waiting`}
            >
              <Inbox aria-hidden="true" className="size-4" />
              Requests
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                {incoming}
              </span>
            </ButtonLink>
          </>
        }
      />

      {friends.length === 0 ? (
        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-slate-300 bg-white/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-slate-900">No connections yet</p>
            <p className="mt-0.5 text-sm text-slate-600">{friendCountSummary(0)}. Find somebody who shares what you are working on.</p>
          </div>
          <ButtonLink href="/discover" size="sm" className="shrink-0">
            <UserRoundPlus aria-hidden="true" className="size-4" />
            Find members
          </ButtonLink>
        </div>
      ) : (
        <div className="-mx-4 overflow-x-auto overscroll-x-contain px-4 pb-2 sm:mx-0 sm:px-0">
          <ul className="flex min-w-max items-start gap-4">
            {friends.map((friend) => (
              <li key={friend.memberId} className="w-16 shrink-0">
                <Link
                  href={profileHref(friend.username)}
                  className="group flex flex-col items-center gap-2 text-center"
                >
                  <Avatar
                    name={friend.displayName}
                    src={friend.avatarUrl}
                    size="lg"
                    className="mx-auto size-14 ring-2 ring-white shadow-sm transition-[transform,box-shadow] duration-300 ease-out group-hover:scale-105 group-hover:shadow-md motion-reduce:group-hover:scale-100"
                  />
                  <span className="line-clamp-2 w-16 break-words text-[11px] font-medium leading-tight text-slate-700 group-hover:text-slate-950">
                    {friend.displayName}
                  </span>
                </Link>
              </li>
            ))}

            {overview.friends.total > friends.length ? (
              <li className="w-16 shrink-0">
                <Link
                  href={`${CONNECTIONS_HREF}?tab=friends`}
                  className="group flex flex-col items-center gap-2 text-center"
                >
                  <span className="flex size-14 items-center justify-center rounded-full border border-dashed border-slate-300 bg-white text-lg font-semibold text-slate-500 transition-[color,border-color,transform] group-hover:scale-105 group-hover:border-slate-400 group-hover:text-slate-700 motion-reduce:group-hover:scale-100">
                    +{overview.friends.total - friends.length}
                  </span>
                  <span className="text-[11px] font-medium text-slate-600 group-hover:text-slate-900">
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
