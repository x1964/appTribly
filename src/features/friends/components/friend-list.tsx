import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { FriendControl } from "@/features/friends/components/friend-control";
import type { FriendRow } from "@/features/friends/types";
import { profileLocationOr } from "@/lib/location";
import { profileHref } from "@/lib/username";

/**
 * One list of members, drawn from `v_friend_list`.
 *
 * The same component draws connections, incoming requests and outgoing requests,
 * because they are the same row with a different sentence above it: a member's
 * summary, the state of the relationship, when it was asked or answered, and
 * whichever actions that state allows. `at` is the timestamp the database
 * stored — a request's `created_at`, a connection's `responded_at` — and is
 * labelled with the verb that matches, so "asked 3 days ago" is never printed
 * about an accepted connection.
 *
 * Every row carries its own control, which reads its status back from the
 * database after a mutation and then re-renders the route: accepting a request
 * has to move the member from one list to another, and no local state can do
 * that honestly.
 */
export function FriendList({
  rows,
  verb,
  emptyTitle,
  emptyDescription,
  emptyAction,
}: {
  rows: FriendRow[];
  /** What the timestamp means in this list: "asked" or "connected". */
  verb: string;
  emptyTitle: string;
  emptyDescription: string;
  emptyAction?: ReactNode;
}) {
  if (rows.length === 0) {
    return (
      <Card className="flex flex-col items-start gap-2 p-5">
        <p className="font-medium text-slate-900">{emptyTitle}</p>
        <p className="text-sm text-slate-600">{emptyDescription}</p>
        {emptyAction}
      </Card>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.friendshipId}>
          <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <Avatar name={row.displayName} src={row.avatarUrl} size="md" />

              <div className="flex min-w-0 flex-col gap-0.5">
                <Link
                  href={profileHref(row.username)}
                  className="break-words font-medium text-slate-900 hover:text-brand-800 hover:underline"
                >
                  {row.displayName}
                </Link>
                <p className="truncate text-sm text-slate-500">@{row.username}</p>
                <p className="break-words text-sm text-slate-600">
                  {profileLocationOr(row.country, row.city, "Location not set")}
                </p>
                <p className="text-xs text-slate-500">
                  {verb} <LocalDateTime value={row.at} mode="relative" />
                </p>
              </div>
            </div>

            <div className="sm:shrink-0">
              <FriendControl
                userId={row.memberId}
                displayName={row.displayName}
                isSelf={false}
                status={row.friendshipStatus}
                friendCount={row.friendCount}
                variant="compact"
                refreshAfterChange
              />
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
