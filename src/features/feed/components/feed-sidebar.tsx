import Link from "next/link";
import { CalendarClock, Hash, Lightbulb, Users } from "lucide-react";
import { feedQueryString } from "@/features/feed/filters";
import { getFeedTopics } from "@/features/feed/queries";
import { searchSessions } from "@/features/sessions/queries";
import { searchTribes } from "@/features/tribes/queries";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { cn } from "@/lib/utils";
import type { FeedFilters } from "@/types/domain";

/**
 * The right-hand rail.
 *
 * Every module is real state for this member: the tribes they belong to, the
 * topics that actually appear in the posts they can see (counted in the
 * database), and the sessions that actually have a start time in the future. A
 * module with nothing to say either says something useful about the empty state
 * or is not rendered at all — there is no placeholder "trending" list.
 */
export async function FeedSidebar({
  filters,
  tagLabels,
}: {
  filters: FeedFilters;
  tagLabels: Map<string, string>;
}) {
  const [tribes, topics, sessions] = await Promise.all([
    searchTribes({
      q: null,
      category: null,
      tags: [],
      membership: "joined",
      sort: "name",
      page: 1,
    }),
    getFeedTopics(6),
    searchSessions({ q: null, format: null, tags: [], when: "upcoming", page: 1 }),
  ]);

  const myTribes = tribes.items.slice(0, 5);
  const upcoming = sessions.items.slice(0, 3);

  return (
    <aside aria-label="Feed context" className="flex flex-col gap-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <SidebarIcon icon={<Users className="size-3.5" />} />
            Your tribes
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {myTribes.length === 0 ? (
            <p className="text-slate-600">
              You have not joined a tribe yet.{" "}
              <Link href="/tribes" className="font-medium text-brand-800 underline">
                Find one
              </Link>{" "}
              and its posts will show up in For You.
            </p>
          ) : (
            <ul className="flex flex-col">
              {myTribes.map((tribe) => (
                <li
                  key={tribe.id}
                  className="flex items-center justify-between gap-2 border-t border-slate-100 py-2 first:border-t-0 first:pt-0 last:pb-0"
                >
                  <Link
                    href={`/tribes/${tribe.slug}`}
                    className="truncate font-medium text-slate-800 hover:text-brand-800"
                  >
                    {tribe.name}
                  </Link>
                  <span className="shrink-0 text-xs tabular-nums text-slate-500">
                    {tribe.memberCount} {tribe.memberCount === 1 ? "member" : "members"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {topics.length > 0 ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <SidebarIcon icon={<Hash className="size-3.5" />} />
              Topics in the feed
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-slate-500">
              Counted from the posts you can see — not a ranking.
            </p>
            <ul className="mt-2.5 flex flex-wrap gap-1.5">
              {topics.map((topic) => {
                const active = filters.tag === topic.slug;
                return (
                  <li key={topic.slug}>
                    <Link
                      href={`/feed${feedQueryString(filters, { tag: active ? null : topic.slug, page: 1 })}`}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition-colors",
                        active
                          ? "bg-brand-600 text-white ring-brand-600 hover:bg-brand-700"
                          : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50 hover:text-slate-900 hover:ring-slate-300",
                      )}
                    >
                      {tagLabels.get(topic.slug) ?? topic.slug}
                      <span className="tabular-nums opacity-70">{topic.postCount}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <SidebarIcon icon={<CalendarClock className="size-3.5" />} />
            Upcoming sessions
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {upcoming.length === 0 ? (
            <p className="text-slate-600">
              Nothing scheduled yet.{" "}
              <Link href="/sessions/new" className="font-medium text-brand-800 underline">
                Host a session
              </Link>
              .
            </p>
          ) : (
            <ul className="flex flex-col">
              {upcoming.map((session) => (
                <li
                  key={session.id}
                  className="border-t border-slate-100 py-2.5 first:border-t-0 first:pt-0 last:pb-0"
                >
                  <Link
                    href={`/sessions/${session.id}`}
                    className="font-medium text-slate-800 hover:text-brand-800"
                  >
                    {session.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-slate-500">
                    <LocalDateTime value={session.startsAt} /> ·{" "}
                    {session.availablePlaces > 0
                      ? `${session.availablePlaces} places left`
                      : "Full"}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {upcoming.length > 0 ? (
            <Link
              href="/sessions"
              className="mt-3 inline-block text-xs font-medium text-brand-800 underline"
            >
              All sessions
            </Link>
          ) : null}
        </CardContent>
      </Card>

      <Card className="bg-slate-50">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <span
              aria-hidden="true"
              className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white text-slate-600 ring-1 ring-slate-200"
            >
              <Lightbulb className="size-3.5" />
            </span>
            Keep the feed useful
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-slate-600">
          <ul className="flex list-disc flex-col gap-1 pl-4">
            <li>
              <Badge tone="brand">For You</Badge> is built from the skills on your{" "}
              <Link href="/settings/profile" className="font-medium text-brand-800 underline">
                profile
              </Link>{" "}
              and the tribes you belong to.
            </li>
            <li>Seeing something wrong? Use the menu on any post to report it.</li>
          </ul>
        </CardContent>
      </Card>
    </aside>
  );
}

/** The small tinted square that identifies each rail module. */
function SidebarIcon({ icon }: { icon: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-brand-100"
    >
      {icon}
    </span>
  );
}
