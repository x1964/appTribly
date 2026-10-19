import Link from "next/link";
import { BellOff } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Alert } from "@/components/ui/alert";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { PANEL_SCROLL, PANEL_SURFACE, TOPBAR_PANEL } from "@/components/ui/panel";
import { notificationAction, notificationOverflow, notificationPath } from "@/features/notifications/rules";
import { cn } from "@/lib/utils";
import type { NotificationItem } from "@/types/domain";

/**
 * The bell's dropdown.
 *
 * A disclosure, like the account menu: a titled list of links plus the two
 * states it can be in before it has anything to show — "not read yet" and "could
 * not be read". It is presentational; the bell owns the state and the fetching.
 *
 * `items === null` means the inbox has not been read yet, which is the only
 * reason a skeleton is drawn: an empty list is a real answer and gets the empty
 * state instead. Nothing here counts, filters or hides anything — the list is
 * what the database returned, and the footer line says so when the panel is
 * showing less than the member has.
 *
 * Placement comes from `@/components/ui/panel`: on a phone the panel spans the
 * viewport's gutters under the top bar instead of hanging off a trigger that has
 * no room for it. The panel is a column — the title and the "showing 20 of N"
 * line stay put, and only the rows scroll, with the scroll contained so reaching
 * the bottom of the list cannot drag the page behind it.
 */
export function NotificationPanel({
  id,
  items,
  total,
  error,
  onSelect,
}: {
  id: string;
  /** null until the first read finishes. */
  items: NotificationItem[] | null;
  total: number;
  error: string | null;
  onSelect: () => void;
}) {
  const overflow = items ? notificationOverflow(total, items.length) : null;

  return (
    <div
      id={id}
      aria-label="Notifications"
      className={cn(PANEL_SURFACE, TOPBAR_PANEL, "p-1.5 sm:w-[22rem]")}
    >
      <p className="px-2.5 pb-2 pt-1.5 text-sm font-semibold text-slate-900">Notifications</p>

      {error ? (
        <div className="p-1.5">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      {!error && items === null ? (
        <div aria-hidden="true" className="flex flex-col gap-2 p-2">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ) : null}

      {!error && items && items.length === 0 ? (
        <EmptyState
          icon={<BellOff className="size-6" />}
          title="Nothing yet"
          description="Likes, comments, new followers, friend requests and tribe invitations land here."
          className="rounded-md border-0 bg-transparent px-4 py-8"
        />
      ) : null}

      {!error && items && items.length > 0 ? (
        <>
          <ul className={PANEL_SCROLL}>
            {items.map((item) => (
              <li key={item.id}>
                <NotificationRow item={item} onSelect={onSelect} />
              </li>
            ))}
          </ul>

          {overflow ? (
            <p className="border-t border-slate-100 px-2.5 py-2 text-xs text-slate-500">{overflow}</p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/**
 * One notification: who, what, when, and whether it is new.
 *
 * A notification with nowhere to go is drawn as plain text rather than as a link
 * that would lead to the same page the member is already on — the rules decide
 * that, not this component.
 */
function NotificationRow({ item, onSelect }: { item: NotificationItem; onSelect: () => void }) {
  const href = notificationPath(item);
  const unread = item.readAt === null;

  const className = cn(
    "flex items-start gap-3 rounded-md px-2.5 py-2.5",
    href && "hover:bg-slate-100",
  );

  const content = (
    <>
      <Avatar name={item.actorDisplayName} src={item.actorAvatarUrl} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-snug break-words text-slate-600">
          <span className="font-medium text-slate-900">{item.actorDisplayName}</span>{" "}
          {notificationAction(item)}
        </span>
        <LocalDateTime
          value={item.createdAt}
          mode="relative"
          className="mt-0.5 block text-xs text-slate-500"
        />
      </span>
      {unread ? (
        <>
          <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-600" />
          <span className="sr-only">Unread</span>
        </>
      ) : null}
    </>
  );

  return href ? (
    <Link href={href} className={className} onClick={onSelect}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}
