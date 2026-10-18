import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { pluralize } from "@/lib/utils";
import type { ProfileSummary } from "@/types/domain";

/**
 * The community discovery strip above the feed.
 *
 * One row, and the row *is* the link. The design reference draws this module as
 * a leader glyph, a title, a supporting line and a trailing arrow — an
 * invitation to step into discovery, not a call to action competing with the
 * composer directly below it. So there is no button here: the whole strip is one
 * target, which is both a bigger thing to click and the reason it can stay this
 * quiet.
 *
 * The glyph is drawn bare, without the tinted tile other surfaces use, because
 * that tile makes a module read as a feature card; here it is a signpost above
 * the posts. The supporting line is brand-coloured for the same reason the
 * reference colours it: it is the one line that says what discovery will do for
 * this reader, and it should not look like a de-emphasised footnote.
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
  const hasMembers = total > 0;

  return (
    <Card className="rounded-2xl transition-colors hover:border-slate-300">
      <Link
        href={hasMembers ? "/discover" : "/settings/profile"}
        className="group flex items-center gap-3 p-3 sm:p-4"
      >
        <Compass aria-hidden="true" className="size-4 shrink-0 text-brand-700" />

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">Members to meet</p>
          <p className="mt-0.5 text-xs text-brand-700">
            {hasMembers
              ? `${total} ${pluralize(total, "member")} listed in discovery, ordered by what you share.`
              : "Nobody is listed in discovery yet. Check your profile visibility to appear."}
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
                  className="ring-2 ring-white"
                />
              </li>
            ))}
          </ul>
        ) : null}

        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors group-hover:bg-brand-50 group-hover:text-brand-800"
        >
          <ArrowRight className="size-4" />
        </span>
      </Link>
    </Card>
  );
}
