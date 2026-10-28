import Link from "next/link";
import { CONNECTIONS_HREF, type FriendTab } from "@/features/friends/rules";
import { cn } from "@/lib/utils";

/**
 * The two list views behind Connections.
 *
 * The dashboard is the default at /connections; these tabs open the complete
 * connections list and the requests waiting on an answer. Rendered as links in
 * the same shape as a community's second navigation level (an underlined row)
 * because that is what this is: one capability with three URLs. Every tab
 * survives a refresh, can be linked from a notification, and works without
 * JavaScript.
 *
 * The tabs carry the counts the database actually returned, so a member with
 * nothing to answer can see that there is nothing to answer without opening the
 * tab — and a zero is a real zero, read from the same query the tab draws.
 */
export function FriendTabs({
  active,
  friendCount,
  requestCount,
}: {
  active: Exclude<FriendTab, "overview">;
  friendCount: number;
  requestCount: number;
}) {
  const tabs: ReadonlyArray<{
    id: Exclude<FriendTab, "overview">;
    label: string;
    count: number;
    title: string;
  }> = [
    {
      id: "friends",
      label: "Connections",
      count: friendCount,
      title: "The members who accepted you, and who you accepted.",
    },
    {
      id: "requests",
      label: "Requests",
      count: requestCount,
      title: "Requests waiting for your answer, and yours waiting on somebody else.",
    },
  ];

  return (
    <nav aria-label="Connections sections" className="-mx-4 overflow-x-auto overscroll-x-contain px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max items-center gap-1 border-b border-slate-200">
        {tabs.map((tab) => {
          const isActive = tab.id === active;
          return (
            <li key={tab.id}>
              <Link
                href={`${CONNECTIONS_HREF}?tab=${tab.id}`}
                aria-current={isActive ? "page" : undefined}
                title={tab.title}
                className={cn(
                  "-mb-px inline-flex items-center gap-2 rounded-t-md border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "border-brand-600 text-brand-800"
                    : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900",
                )}
              >
                {tab.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-xs tabular-nums",
                    isActive ? "bg-brand-50 text-brand-800" : "bg-slate-100 text-slate-600",
                  )}
                >
                  {tab.count}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
