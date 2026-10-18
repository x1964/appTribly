"use client";

import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Send, Wifi, WifiOff } from "lucide-react";
import {
  deleteTribeMessageAction,
  loadOlderTribeMessagesAction,
  sendTribeMessageAction,
} from "@/features/chat/actions";
import { LoadOlderButton, MessageList } from "@/features/chat/components/message-list";
import {
  mergeMessages,
  pendingMessage,
  toTribeMessage,
  type RealtimeMessageRow,
} from "@/features/chat/rules";
import { TRIBE_MESSAGE_LENGTH } from "@/lib/constants";
import { getSupabaseRealtimeClient } from "@/lib/supabase/browser";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import type { ChatAuthor, TribeChatSlice, TribeMessage } from "@/types/domain";

/**
 * The tribe chat.
 *
 * The source of truth is the database: this component renders the page the
 * server sent and then *adds* to it — the local echo of a message being sent,
 * and the messages Realtime pushes in. The two are reconciled by `client_id`
 * (see `mergeMessages`), which is what stops a message from appearing twice, or
 * from being dropped when the sender's own event arrives after the server
 * render.
 *
 * Sending always goes through a Server Action. This component never writes to
 * Supabase directly: the browser client exists only to subscribe.
 */

type Connection = "connecting" | "live" | "offline";

const SCROLL_STICKY_THRESHOLD = 120;

export function TribeChat({
  tribeId,
  tribeSlug,
  viewer,
  authors,
  initialSlice,
  viewerRole,
  canModerate,
}: {
  tribeId: string;
  tribeSlug: string;
  viewer: ChatAuthor;
  authors: ChatAuthor[];
  initialSlice: TribeChatSlice;
  viewerRole: string | null;
  canModerate: boolean;
}) {
  const router = useRouter();
  // What the browser knows and the server render does not: the optimistic echo of
  // a message being sent, the rows Realtime pushed in, and the history pages
  // loaded in this session. The server render stays a *prop* and is merged in
  // during render, so there is no effect copying props into state and no window
  // where a fresh server page is ignored.
  const [extras, setExtras] = useState<TribeMessage[]>([]);
  const [older, setOlder] = useState<TribeMessage[]>([]);
  const [removedIds, setRemovedIds] = useState<ReadonlySet<string>>(() => new Set());
  // `null` until the member pages back: until then the server decides.
  const [olderHasMore, setOlderHasMore] = useState<boolean | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [loadingOlder, startLoadingOlder] = useTransition();
  // Bumping this rebuilds the channel, which is the manual retry.
  const [retryToken, setRetryToken] = useState(0);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickToBottom = useRef(true);
  const anchor = useRef<{ scrollHeight: number; scrollTop: number } | null>(null);

  const authorsById = useMemo(
    () => new Map(authors.map((author) => [author.userId, author])),
    [authors],
  );

  /**
   * The conversation, from the three sources that feed it.
   *
   * `mergeMessages` is applied in order of authority: history loaded below, then
   * the server render, then the browser's own extras. A stored row therefore
   * always beats the optimistic echo of the same send, and a local deletion is
   * applied last so a page that still contains the deleted message does not bring
   * it back.
   */
  const messages = useMemo(() => {
    const merged = mergeMessages(mergeMessages(older, initialSlice.messages), extras);
    return removedIds.size === 0
      ? merged
      : merged.filter((message) => !removedIds.has(message.id));
  }, [older, initialSlice.messages, extras, removedIds]);

  const hasMore = olderHasMore ?? initialSlice.hasMore;

  // Live inserts. Realtime filters by the member's own JWT, so this receives
  // exactly the rows the SELECT policy would have returned.
  useEffect(() => {
    const supabase = getSupabaseRealtimeClient();
    if (!supabase) {
      // No browser client at all (the project is not configured for it). The
      // composer still works, so this is a degradation rather than an error —
      // reported after the first paint instead of inside the effect, which React
      // treats as a cascading render.
      const timer = window.setTimeout(() => setConnection("offline"), 0);
      return () => window.clearTimeout(timer);
    }

    const channel = supabase
      .channel(`tribe-messages:${tribeId}:${retryToken}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "tribe_messages",
          filter: `tribe_id=eq.${tribeId}`,
        },
        (payload) => {
          const row = payload.new as unknown as RealtimeMessageRow;
          setExtras((current) => [
            ...mergeMessages(current, [toTribeMessage(row, authorsById, viewer.userId)]),
          ]);
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") setConnection("live");
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConnection("offline");
        } else setConnection("connecting");
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [tribeId, retryToken, authorsById, viewer.userId]);

  // Coming back from a sleeping laptop: rebuild the channel and refill the gap
  // the socket missed.
  useEffect(() => {
    function handleOnline() {
      setRetryToken((token) => token + 1);
      router.refresh();
    }
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [router]);

  // Keep the viewport where the member left it: at the newest message, unless
  // they scrolled up, or anchored on the message they were reading.
  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;

    const pinned = anchor.current;
    if (pinned) {
      anchor.current = null;
      node.scrollTop = pinned.scrollTop + (node.scrollHeight - pinned.scrollHeight);
      return;
    }

    if (stickToBottom.current) node.scrollTop = node.scrollHeight;
  }, [messages]);

  function handleScroll() {
    const node = scrollRef.current;
    if (!node) return;
    stickToBottom.current =
      node.scrollHeight - node.scrollTop - node.clientHeight < SCROLL_STICKY_THRESHOLD;
  }

  /** Returns true when the composer should clear its draft. */
  async function send(body: string): Promise<boolean> {
    const trimmed = body.trim();
    if (!trimmed) return false;

    setError(null);

    // The optimistic echo is keyed on the same idempotency key the server
    // stores, so the stored row replaces it instead of joining it.
    const clientId = globalThis.crypto?.randomUUID?.();
    if (clientId) {
      setExtras((current) => [
        ...mergeMessages(current, [pendingMessage({ clientId, tribeId, author: viewer, body: trimmed })]),
      ]);
      stickToBottom.current = true;
    }

    setSending(true);
    const result = await sendTribeMessageAction({
      tribeId,
      slug: tribeSlug,
      body: trimmed,
      clientId,
    });
    setSending(false);

    if (result.status === "error") {
      if (clientId) {
        setExtras((current) => current.filter((message) => message.clientId !== clientId));
      }
      setError(result.message);
      return false;
    }

    return true;
  }

  async function remove(message: TribeMessage) {
    setError(null);
    setDeletingId(message.id);
    const result = await deleteTribeMessageAction({
      tribeId,
      slug: tribeSlug,
      messageId: message.id,
    });
    setDeletingId(null);

    if (result.status === "error") {
      setError(result.message);
      return;
    }

    setRemovedIds((current) => new Set(current).add(message.id));
  }

  function loadOlder() {
    const oldest = messages[0];
    const node = scrollRef.current;
    if (!oldest || !node) return;

    const pinned = { scrollHeight: node.scrollHeight, scrollTop: node.scrollTop };

    startLoadingOlder(async () => {
      const result = await loadOlderTribeMessagesAction({
        tribeId,
        createdAt: oldest.createdAt,
        id: oldest.id,
      });

      if (result.status === "error") {
        setError(result.message);
        return;
      }

      anchor.current = pinned;
      setOlder((current) => mergeMessages(current, result.slice.messages));
      setOlderHasMore(result.slice.hasMore);
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2 sm:px-5">
        <p className="text-xs text-slate-500">
          Messages are stored in Tribly and readable by the members of this tribe.
        </p>
        <ConnectionStatus
          connection={connection}
          onRetry={() => {
            setRetryToken((token) => token + 1);
            router.refresh();
          }}
        />
      </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        {hasMore ? <LoadOlderButton loading={loadingOlder} onClick={loadOlder} /> : null}
        <MessageList
          messages={messages}
          viewerRole={viewerRole}
          canModerate={canModerate}
          deletingId={deletingId}
          onDelete={remove}
        />
      </div>

      <div className="border-t border-slate-200 bg-white px-4 py-3 sm:px-5">
        {error ? (
          <Alert tone="error" className="mb-3">
            {error}
          </Alert>
        ) : null}
        <Composer sending={sending} onSend={send} />
      </div>
    </div>
  );
}

function ConnectionStatus({
  connection,
  onRetry,
}: {
  connection: Connection;
  onRetry: () => void;
}) {
  if (connection === "live") {
    return (
      <span className="flex items-center gap-1.5 text-xs font-medium text-brand-700">
        <Wifi aria-hidden="true" className="size-3.5" />
        Live
      </span>
    );
  }

  if (connection === "connecting") {
    return <span className="text-xs text-slate-500">Connecting…</span>;
  }

  return (
    <span className="flex items-center gap-2 text-xs text-amber-700">
      <WifiOff aria-hidden="true" className="size-3.5" />
      Live updates unavailable — messages still send.
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        <RefreshCw aria-hidden="true" className="size-3.5" />
        Retry
      </Button>
    </span>
  );
}

function Composer({
  sending,
  onSend,
}: {
  sending: boolean;
  onSend: (body: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState("");
  const fieldId = useId();
  const hintId = useId();

  const remaining = TRIBE_MESSAGE_LENGTH.max - draft.length;
  const tooLong = draft.length > TRIBE_MESSAGE_LENGTH.max;
  const canSend = draft.trim().length > 0 && !tooLong && !sending;

  async function submit() {
    if (!canSend) return;
    if (await onSend(draft)) setDraft("");
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-2"
    >
      <label htmlFor={fieldId} className="sr-only">
        Write a message
      </label>
      <textarea
        id={fieldId}
        name="body"
        rows={2}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          // Enter sends; Shift+Enter is a new line. A textarea does not submit
          // on Enter by itself, so the shortcut lives here.
          if (event.key !== "Enter" || event.shiftKey) return;
          event.preventDefault();
          void submit();
        }}
        aria-describedby={hintId}
        aria-invalid={tooLong}
        placeholder="Write a message…"
        className={cn(controlClass, "resize-none")}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id={hintId} className="text-xs text-slate-500">
          Enter sends · Shift+Enter makes a new line
        </p>

        <div className="flex items-center gap-3">
          <span
            className={cn("text-xs tabular-nums", tooLong ? "text-red-600" : "text-slate-400")}
            aria-live="polite"
          >
            {remaining}
          </span>
          <Button type="submit" disabled={!canSend}>
            <Send aria-hidden="true" className="size-4" />
            {sending ? "Sending…" : "Send"}
          </Button>
        </div>
      </div>
    </form>
  );
}
