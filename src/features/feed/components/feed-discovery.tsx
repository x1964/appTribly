import Link from "next/link";
import { Compass, Users } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { pluralize } from "@/lib/utils";
import type { ProfileSummary } from "@/types/domain";

/**
 * The compact community discovery strip at the top of the feed.
 *
 * It is deliberately one line tall: the reference puts discovery *above* the
 * feed without letting it dominate, and a reader who only wants to read should
 * not have to scroll past a dashboard first.
 *
 * The count and the faces are real. `total` is the number of members the viewer
 * can actually reach in discovery (the database counted it, and the view already
 * excludes themself and anyone they blocked); the faces are the first few
 * results of the same query, ordered by the shared-skills rule the discovery
 * page documents. Nothing here is an "online now" or "waiting" figure — the
 * product has no presence data, so it does not show one.
 */
export function FeedDiscovery({
  total,
  members,
}: {
  total: number;
  members: ProfileSummary[];
}) {
  const faces = members.slice(0, 4);

  return (
    <Card className="flex flex-wrap items-center gap-3 rounded-2xl p-3">
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100"
      >
        <Compass className="size-4" />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-900">Members to meet</p>
        <p className="truncate text-xs text-slate-500">
          {total > 0
            ? `${total} ${pluralize(total, "member")} listed in discovery, ordered by what you share.`
            : "Nobody is listed in discovery yet — be the first to appear."}
        </p>
      </div>

      {faces.length > 0 ? (
        <ul className="hidden items-center -space-x-2 sm:flex" aria-hidden="true">
          {faces.map((member) => (
            <li key={member.id}>
              <Avatar
                name={member.displayName}
                src={member.avatarUrl}
                size="sm"
                className="size-8 ring-2 ring-white"
              />
            </li>
          ))}
        </ul>
      ) : null}

      {total > 0 ? (
        <ButtonLink href="/discover" size="sm" variant="outline" className="shrink-0">
          <Users aria-hidden="true" className="size-4" />
          Discover
        </ButtonLink>
      ) : (
        <Link
          href="/settings/profile"
          className="shrink-0 text-sm font-medium text-brand-800 underline"
        >
          Check your visibility
        </Link>
      )}
    </Card>
  );
}
