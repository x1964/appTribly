import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, Leaf as LeafIcon } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { isLeafAiConfigured } from "@/features/leaf/ai";
import { LeafChat } from "@/features/leaf/components/leaf-chat";
import { getLeafConversation, listLeafConversations } from "@/features/leaf/queries";
import { isLeafConversationId } from "@/features/leaf/rules";
import { firstParam } from "@/lib/notices";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import { EmptyState, Skeleton } from "@/components/ui/feedback";

type SearchParams = Promise<{ c?: string | string[] }>;

/**
 * `/leaf` — the assistant.
 *
 * The page reads the viewer, the requested conversation and the recent-chat
 * list on the server. Leaf answers through `askLeafAction`, but the history it
 * opens here is ordinary RLS reads: a `?c=` pointing at somebody else's
 * conversation resolves to "not found", exactly as a deleted one does.
 *
 * A database without 0047 still renders the assistant. The page says history is
 * not saving yet instead of hiding the feature or pretending the turn was kept.
 */
export default function LeafPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<LeafFallback />}>
      <LeafScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function LeafScreen({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireViewer("/leaf");
  if (viewer.status === "setup-required") return <SetupNotice area="Leaf" />;

  const params = await searchParams;
  const requested = firstParam(params.c);
  const conversationId = isLeafConversationId(requested) ? requested : null;

  const [recents, history] = await Promise.all([
    listLeafConversations(),
    conversationId
      ? getLeafConversation(conversationId)
      : Promise.resolve({ conversation: null, unavailable: false, failed: false }),
  ]);

  const historyUnavailable = recents.unavailable || history.unavailable;
  const historyFailed = recents.failed || history.failed;
  const invalidLink = requested !== null && conversationId === null;
  const missingConversation =
    conversationId !== null &&
    !historyUnavailable &&
    !historyFailed &&
    history.conversation === null;

  const viewerName =
    viewer.profile?.display_name ?? viewer.profile?.username ?? "there";

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col px-3 py-3 sm:px-6 sm:py-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Link
          href="/feed"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back
        </Link>
        <span aria-hidden="true" className="text-slate-300">
          /
        </span>
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <LeafIcon aria-hidden="true" className="size-4 text-brand-700" />
          Leaf
        </span>
      </div>

      {historyUnavailable ? (
        <Alert tone="warning" className="mb-3">
          Questions are answered from Tribly&apos;s real data, but the conversation is not saved
          yet. Apply{" "}
          <code className="rounded bg-amber-100/60 px-1 py-0.5 font-mono text-[11px]">
            0047_leaf_assistant.sql
          </code>{" "}
          to enable history.
        </Alert>
      ) : null}

      {historyFailed ? (
        <Alert tone="error" className="mb-3" title="History could not load">
          New questions still work. Refresh the page to try the saved chats again.
        </Alert>
      ) : null}

      {invalidLink ? (
        <Alert tone="warning" className="mb-3">
          That conversation link is not valid, so Leaf opened a new chat.
        </Alert>
      ) : null}

      {missingConversation ? (
        <Alert tone="info" className="mb-3">
          That conversation is no longer available, so Leaf opened a new chat.
        </Alert>
      ) : null}

      <LeafChat
        viewerName={viewerName}
        viewerCity={viewer.profile?.city ?? null}
        aiConfigured={isLeafAiConfigured()}
        initialConversation={history.conversation}
        recents={recents.items}
        historyUnavailable={historyUnavailable}
        historyFailed={historyFailed}
      />
    </div>
  );
}

function LeafFallback() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col px-3 py-3 sm:px-6 sm:py-4">
      <div className="mb-2 flex items-center gap-2">
        <Skeleton className="h-9 w-20 rounded-lg" />
        <Skeleton className="h-4 w-12" />
      </div>
      <div className="flex gap-5">
        <div className="hidden w-64 shrink-0 flex-col gap-3 lg:flex">
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
        <div className="flex h-[calc(100dvh-var(--shell-topbar-height)-var(--shell-bottom-nav-height)-var(--shell-safe-bottom)-5.5rem)] min-h-[28rem] w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white md:h-[calc(100dvh-var(--shell-topbar-height)-5.5rem)]">
          <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
            <Skeleton className="size-10 rounded-xl" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-3.5 w-12" />
              <Skeleton className="h-3 w-44" />
            </div>
          </div>
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyState
              className="border-0 bg-transparent"
              title="Opening Leaf"
              description="Reading your saved chats and the data your account can see."
            />
          </div>
          <div className="border-t border-slate-200 p-3">
            <Skeleton className="h-14 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
