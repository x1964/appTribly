import { Suspense } from "react";
import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { getCommunityInbox } from "@/features/chat/queries";
import { formatRelativeTime } from "@/lib/datetime";
import { TRIBE_CATEGORIES } from "@/lib/constants";
import { pluralize } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * The community-chat inbox.
 *
 * It lists the viewer's own communities that actually have messages, ordered by
 * the newest one, and links straight into that community's chat. There is no
 * direct-message feature behind the rail's Messages label, so this page never
 * pretends there is: every row is a real conversation the database can open.
 */
export default function MessagesPage() {
  return (
    <Suspense fallback={<MessagesFallback />}>
      <MessagesScreen />
    </Suspense>
  );
}

async function MessagesScreen() {
  const viewer = await requireViewer("/messages");
  if (viewer.status === "setup-required") return <SetupNotice area="Messages" />;

  const inbox = await getCommunityInbox();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
          <MessageSquare aria-hidden="true" className="size-6 text-brand-700" />
          Messages
        </h1>
        <p className="mt-1 max-w-2xl text-slate-600">
          Conversations inside the communities you belong to.
        </p>
      </header>

      {inbox.failed ? (
        <Alert tone="error" title="We could not load your messages">
          <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
        </Alert>
      ) : inbox.items.length === 0 ? (
        <EmptyState
          icon={<MessageSquare aria-hidden="true" className="size-6" />}
          title="No community messages yet"
          description={
            <>
              A community&apos;s chat opens here once somebody writes the first message. Join a
              community and say hello.
            </>
          }
          action={<ButtonLink href="/tribes">Browse communities</ButtonLink>}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {inbox.items.map((community) => {
            const category =
              TRIBE_CATEGORIES.find((entry) => entry.value === community.category)?.label ??
              community.category;

            return (
              <li key={community.id}>
                <Link
                  href={`/tribes/${community.slug}/chat`}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 hover:bg-slate-50"
                >
                  <span
                    aria-hidden="true"
                    className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-sm font-semibold text-brand-800 ring-1 ring-brand-100"
                  >
                    {community.name.trim().charAt(0).toUpperCase()}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-slate-900">
                      {community.name}
                    </span>
                    <span className="block truncate text-sm text-slate-500">
                      {category} · {pluralize(community.messageCount, "message")}
                    </span>
                  </span>

                  {community.lastMessageAt ? (
                    <span className="shrink-0 text-xs text-slate-500">
                      {formatRelativeTime(community.lastMessageAt)}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function MessagesFallback() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Skeleton className="h-8 w-40" />
      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((key) => (
          <Skeleton key={key} className="h-20 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
