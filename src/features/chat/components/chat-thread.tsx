"use client";

import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowRight, Loader2, RefreshCw, Send, Wifi, WifiOff } from "lucide-react";
import {
  CircleMessageList,
  type CircleReaction,
} from "@/features/chat/components/circle-message-list";
import { LoadOlderButton, MessageList } from "@/features/chat/components/message-list";
import {
  mergeMessages,
  messageKey,
  pendingChatMessage,
  type ChatLoadResult,
  type MessageSendResult,
} from "@/features/chat/rules";
import { TRIBE_MESSAGE_LENGTH } from "@/lib/constants";
import { PRODUCT_ERRORS } from "@/lib/notices";
import { getSupabaseRealtimeClient } from "@/lib/supabase/browser";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ChatAuthor, ChatMessage, ChatSlice } from "@/types/domain";

/**
 * The one live conversation surface.
 *
 * Community chats and direct messages differ in their table, their Server
 * Actions and their permission rules — not in how a message is drawn, sent,
 * scrolled or deleted. Keeping that behaviour here means a fix to the composer
 * or the optimistic echo reaches both, and the two wrappers below only choose
 * the transport.
 *
 * The source of truth is still the database: this component renders the page the
 * server sent and then *adds* to it — the local echo of a message being sent,
 * and the messages Realtime pushes in. The two are reconciled by `client_id`
 * (see `mergeMessages`), which is what stops a message from appearing twice, or
 * from being dropped when the sender's own event arrives after the server
 * render.
 *
 * Every write goes through a Server Action; the browser Supabase client exists
 * only to subscribe.
 */

type Connection = "connecting" | "live" | "offline";

const SCROLL_STICKY_THRESHOLD = 120;

const CONVERSATION_LOAD_FAILED =
  PRODUCT_ERRORS["conversation-load-failed"]?.message ??
  "We could not load this conversation. Refresh the page to try again.";
const MESSAGE_SEND_FAILED =
  PRODUCT_ERRORS["message-send-failed"]?.message ??
  "We could not reach Tribly. Check your connection and try again.";
const MESSAGE_DELETE_FAILED =
  PRODUCT_ERRORS["message-delete-failed"]?.message ??
  "We could not delete that message. Check your connection and try again.";
const OLDER_MESSAGES_FAILED =
  PRODUCT_ERRORS["messages-load-failed"]?.message ??
  "We could not load earlier messages. Check your connection and try again.";

export type ChatThreadTransport = {
  send: (input: { body: string; clientId?: string }) => Promise<MessageSendResult>;
  remove: (messageId: string) => Promise<MessageSendResult>;
  loadOlder: (cursor: { createdAt: string; id: string }) => Promise<ChatLoadResult>;
};

export type ChatThreadRealtime = {
  channelName: string;
  table: "tribe_messages" | "direct_messages" | "circle_messages";
  filterColumn: string;
  /** Turns the stored Realtime row into the shared message shape. */
  mapRow: (row: unknown) => ChatMessage;
  /**
   * Also listen for updates to `direct_conversations`, which carry the other
   * member's read receipt. A community has no such row to watch.
   */
  watchReadReceipts?: boolean;
};

export function ChatThread({
  conversationId,
  viewer,
  initialSlice,
  viewerRole,
  canModerate,
  variant = "page",
  layout = "thread",
  transport,
  realtime,
  onRead,
  canSend = true,
  disabledReason,
  onToggleReaction,
}: {
  conversationId: string;
  viewer: ChatAuthor;
  initialSlice: ChatSlice;
  viewerRole: string | null;
  canModerate: boolean;
  /**
   * `panel` is the split-pane Messages workspace: no explanatory strip, and the
   * connection state appears only when it needs the member's attention.
   */
  variant?: "page" | "panel";
  /**
   * `room` is the circle chat: every message is drawn the same way, with the
   * author on the left and a heart underneath, and the composer is a single-line
   * field with a square send button. `thread` is the community and direct
   * conversation, whose bubbles alternate sides.
   */
  layout?: "thread" | "room";
  transport: ChatThreadTransport;
  realtime: ChatThreadRealtime;
  /** Called when the open conversation has been seen. Direct messages only. */
  onRead?: () => void | Promise<unknown>;
  /** False after a friendship ends or a block: history stays readable. */
  canSend?: boolean;
  disabledReason?: string | null;
  /**
   * Circle chat only: heart a message, or take the heart back. The requested
   * end state is applied optimistically and reverted if the database refuses.
   */
  onToggleReaction?: (message: ChatMessage, reacted: boolean) => Promise<MessageSendResult>;
}) {
  const router = useRouter();
  // What the browser knows and the server render does not: the optimistic echo of
  // a message being sent, the rows Realtime pushed in, and the history pages
  // loaded in this session. The server render stays a *prop* and is merged in
  // during render, so there is no effect copying props into state and no window
  // where a fresh server page is ignored.
  const [extras, setExtras] = useState<ChatMessage[]>([]);
  const [older, setOlder] = useState<ChatMessage[]>([]);
  const [removedIds, setRemovedIds] = useState<ReadonlySet<string>>(() => new Set());
  // `null` until the member pages back: until then the server decides.
  const [olderHasMore, setOlderHasMore] = useState<boolean | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [loadingOlder, startLoadingOlder] = useTransition();
  // Optimistic heart state for the room layout, keyed by message id. Empty until
  // the member presses one; the database's own count is the base case.
  const [reactions, setReactions] = useState<Record<string, CircleReaction>>({});
  const [reactingId, setReactingId] = useState<string | null>(null);
  // Bumping this rebuilds the channel, which is the manual retry.
  const [retryToken, setRetryToken] = useState(0);
  const [newMessagesBelow, setNewMessagesBelow] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickToBottom = useRef(true);
  const anchor = useRef<{ scrollHeight: number; scrollTop: number } | null>(null);
  const lastMessageKey = useRef<string | null>(null);
  const lastSeenKey = useRef<string | null>(null);
  const onReadRef = useRef(onRead);

  useEffect(() => {
    onReadRef.current = onRead;
  }, [onRead]);

  const messages = useMemo(() => {
    const merged = mergeMessages(mergeMessages(older, initialSlice.messages), extras);
    return removedIds.size === 0
      ? merged
      : merged.filter((message) => !removedIds.has(message.id));
  }, [older, initialSlice.messages, extras, removedIds]);

  const hasMore = olderHasMore ?? initialSlice.hasMore;
  const {
    channelName,
    table: realtimeTable,
    filterColumn,
    mapRow,
    watchReadReceipts,
  } = realtime;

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
      .channel(`${channelName}:${conversationId}:${retryToken}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: realtimeTable,
          filter: `${filterColumn}=eq.${conversationId}`,
        },
        (payload) => {
          setExtras((current) => [
            ...mergeMessages(current, [mapRow(payload.new)]),
          ]);
        },
      );

    if (watchReadReceipts) {
      channel.on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "direct_conversations",
          filter: `id=eq.${conversationId}`,
        },
        () => router.refresh(),
      );
    }

    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") setConnection("live");
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        setConnection("offline");
      } else setConnection("connecting");
    });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [
    conversationId,
    retryToken,
    channelName,
    realtimeTable,
    filterColumn,
    mapRow,
    watchReadReceipts,
    router,
  ]);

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

  // A message that arrives while the member is reading older history must not
  // yank the viewport. Keep their place and offer a deliberate way back down.
  // Prepended history does not change the last message, so it never triggers
  // this indicator.
  useEffect(() => {
    const last = messages[messages.length - 1];
    const key = last ? messageKey(last) : null;
    const previous = lastMessageKey.current;
    lastMessageKey.current = key;

    if (!previous || !key || key === previous) return;
    if (!stickToBottom.current) setNewMessagesBelow(true);
  }, [messages]);

  // Mark the conversation seen when it is actually open and visible. The last
  // key guard keeps this from writing on every render; a new message is a new
  // key, so it writes once per arrival.
  useEffect(() => {
    if (!onReadRef.current) return;
    const last = messages[messages.length - 1];
    if (!last) return;

    const key = messageKey(last);
    if (lastSeenKey.current === key) return;
    lastSeenKey.current = key;

    if (document.visibilityState === "visible") void onReadRef.current();
  }, [messages]);

  function handleScroll() {
    const node = scrollRef.current;
    if (!node) return;
    const nearBottom =
      node.scrollHeight - node.scrollTop - node.clientHeight < SCROLL_STICKY_THRESHOLD;
    stickToBottom.current = nearBottom;
    if (nearBottom) setNewMessagesBelow(false);
  }

  function scrollToLatest() {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
    stickToBottom.current = true;
    setNewMessagesBelow(false);
  }

  /** Returns true when the composer should clear its draft. */
  async function send(body: string): Promise<boolean> {
    const trimmed = body.trim();
    if (!trimmed || !canSend || sendingRef.current) return false;

    sendingRef.current = true;
    setError(null);

    // The optimistic echo is keyed on the same idempotency key the server
    // stores, so the stored row replaces it instead of joining it.
    const clientId = globalThis.crypto?.randomUUID?.();
    if (clientId) {
      setExtras((current) => [
        ...mergeMessages(current, [
          pendingChatMessage({ clientId, author: viewer, body: trimmed }),
        ]),
      ]);
      stickToBottom.current = true;
    }

    setSending(true);

    try {
      const result = await transport.send({ body: trimmed, clientId });

      if (result.status === "error") {
        if (clientId) {
          setExtras((current) => current.filter((message) => message.clientId !== clientId));
        }
        setError(result.message);
        return false;
      }

      return true;
    } catch {
      // A network failure is not a stored message. Drop the echo, keep the
      // draft (the composer only clears on success) and say what happened.
      if (clientId) {
        setExtras((current) => current.filter((message) => message.clientId !== clientId));
      }
      setError(MESSAGE_SEND_FAILED);
      return false;
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  async function remove(message: ChatMessage) {
    setError(null);
    setDeletingId(message.id);

    try {
      const result = await transport.remove(message.id);

      if (result.status === "error") {
        setError(result.message);
        return;
      }

      setRemovedIds((current) => new Set(current).add(message.id));
    } catch {
      setError(MESSAGE_DELETE_FAILED);
    } finally {
      setDeletingId(null);
    }
  }

  /**
   * The heart, applied the way a reaction should be: the requested end state is
   * shown immediately, and a refusal from the database puts the count back and
   * says why. The server value is never guessed from the optimistic one.
   */
  async function react(message: ChatMessage) {
    if (!onToggleReaction || reactingId) return;

    const current = reactions[message.id] ?? {
      count: message.reactionCount ?? 0,
      mine: message.reactedByMe ?? false,
    };
    const next: CircleReaction = {
      mine: !current.mine,
      count: current.mine ? Math.max(0, current.count - 1) : current.count + 1,
    };

    setError(null);
    setReactingId(message.id);
    setReactions((map) => ({ ...map, [message.id]: next }));

    try {
      const result = await onToggleReaction(message, next.mine);

      if (result.status === "error") {
        setReactions((map) => ({ ...map, [message.id]: current }));
        setError(result.message);
      }
    } catch {
      setReactions((map) => ({ ...map, [message.id]: current }));
      setError(MESSAGE_SEND_FAILED);
    } finally {
      setReactingId(null);
    }
  }

  function loadOlder() {
    const oldest = messages[0];
    const node = scrollRef.current;
    if (!oldest || !node) return;

    const pinned = { scrollHeight: node.scrollHeight, scrollTop: node.scrollTop };

    startLoadingOlder(async () => {
      try {
        const result = await transport.loadOlder({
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
      } catch {
        setError(OLDER_MESSAGES_FAILED);
      }
    });
  }

  const showConnectionStrip =
    (variant === "page" && layout === "thread") || connection === "offline";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {showConnectionStrip ? (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2 sm:px-5",
            variant === "panel" && "bg-slate-50/80 py-1.5",
          )}
        >
          {variant === "page" ? (
            <p className="text-xs text-slate-500">
              Messages are stored in Tribly. Only the people in this conversation can read them.
            </p>
          ) : (
            <span className="sr-only">Conversation connection status</span>
          )}
          <ConnectionStatus
            connection={connection}
            compact={variant === "panel"}
            onRetry={() => {
              setRetryToken((token) => token + 1);
              router.refresh();
            }}
          />
        </div>
      ) : null}

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="h-full overflow-y-auto overscroll-contain"
        >
          {hasMore ? <LoadOlderButton loading={loadingOlder} onClick={loadOlder} /> : null}

          {initialSlice.failed && messages.length === 0 ? (
            <div className="p-4 sm:p-5">
              <Alert tone="error" title="This conversation could not load">
                {CONVERSATION_LOAD_FAILED}
              </Alert>
            </div>
          ) : layout === "room" ? (
            <CircleMessageList
              messages={messages}
              viewerRole={viewerRole}
              canModerate={canModerate}
              deletingId={deletingId}
              onDelete={remove}
              onReact={react}
              reactingId={reactingId}
              reactions={reactions}
            />
          ) : (
            <MessageList
              messages={messages}
              viewerRole={viewerRole}
              canModerate={canModerate}
              deletingId={deletingId}
              onDelete={remove}
            />
          )}
        </div>

        {newMessagesBelow ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-4">
            <Button
              type="button"
              size="sm"
              onClick={scrollToLatest}
              className="pointer-events-auto rounded-full shadow-md"
            >
              <ArrowDown aria-hidden="true" className="size-4" />
              New messages
            </Button>
          </div>
        ) : null}
      </div>

      <div
        className={cn(
          "border-t border-slate-200 bg-white",
          layout === "room" ? "px-3 py-3 sm:px-4" : "px-3 py-3 sm:px-5",
        )}
      >
        {!canSend && disabledReason ? (
          <Alert tone="warning" className="mb-3">
            {disabledReason}
          </Alert>
        ) : null}
        {error ? (
          <Alert tone="error" className="mb-3">
            {error}
          </Alert>
        ) : null}
        <Composer
          sending={sending}
          onSend={send}
          disabled={!canSend}
          disabledReason={disabledReason}
          room={layout === "room"}
        />
      </div>
    </div>
  );
}

function ConnectionStatus({
  connection,
  compact,
  onRetry,
}: {
  connection: Connection;
  compact: boolean;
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
    return (
      <span className="flex items-center gap-1.5 text-xs text-slate-500">
        <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
        Connecting…
      </span>
    );
  }

  return (
    <span className="flex items-center gap-2 text-xs text-amber-700">
      <WifiOff aria-hidden="true" className="size-3.5" />
      {compact ? "Live updates unavailable." : "Live updates unavailable — messages still send."}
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
  disabled,
  disabledReason,
  room = false,
}: {
  sending: boolean;
  onSend: (body: string) => Promise<boolean>;
  disabled: boolean;
  disabledReason?: string | null;
  /** The circle chat's single-line field with a square send button. */
  room?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const fieldId = useId();
  const hintId = useId();
  const countId = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const submittingRef = useRef(false);

  const remaining = TRIBE_MESSAGE_LENGTH.max - draft.length;
  const tooLong = draft.length > TRIBE_MESSAGE_LENGTH.max;
  const canSend = !disabled && draft.trim().length > 0 && !tooLong && !sending;

  // Grow with the message, up to a point, then scroll inside the field. A
  // two-row textarea was taller than the reference for one-line messages.
  useEffect(() => {
    if (room) return;
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 160)}px`;
  }, [draft, room]);

  async function submit() {
    if (!canSend || submittingRef.current) return;
    submittingRef.current = true;
    try {
      if (await onSend(draft)) setDraft("");
    } finally {
      submittingRef.current = false;
    }
  }

  const placeholder = disabled
    ? (disabledReason ?? "Messaging is unavailable in this conversation.")
    : room
      ? "Type a message…"
      : "Write a message…";

  if (room) {
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        className="flex items-center gap-2"
        aria-label="Message composer"
      >
        <label htmlFor={fieldId} className="sr-only">
          Write a message
        </label>
        <input
          id={fieldId}
          name="body"
          type="text"
          value={draft}
          dir="auto"
          enterKeyHint="send"
          maxLength={TRIBE_MESSAGE_LENGTH.max}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(event) => setDraft(event.target.value)}
          className="min-h-11 w-full min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-brand-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/15 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
        />
        <Button
          type="submit"
          size="md"
          disabled={!canSend}
          aria-label={sending ? "Sending message" : "Send message"}
          title={sending ? "Sending…" : "Send message"}
          className="size-11 shrink-0 rounded-xl p-0"
        >
          {sending ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <ArrowRight aria-hidden="true" className="size-4" />
          )}
        </Button>
      </form>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-1.5"
      aria-label="Message composer"
    >
      <label htmlFor={fieldId} className="sr-only">
        Write a message
      </label>

      <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1.5 transition-colors focus-within:border-brand-300 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-500/15">
        <textarea
          ref={textareaRef}
          id={fieldId}
          name="body"
          rows={1}
          value={draft}
          dir="auto"
          enterKeyHint="send"
          disabled={disabled}
          aria-describedby={`${hintId} ${countId}`}
          aria-invalid={tooLong}
          placeholder={
            disabled
              ? (disabledReason ?? "Messaging is unavailable in this conversation.")
              : "Write a message…"
          }
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            // Never submit an Enter that is part of an IME composition (for
            // example while typing Arabic or Japanese).
            if (event.nativeEvent.isComposing) return;
            // Enter sends; Shift+Enter is a new line. A textarea does not submit
            // on Enter by itself, so the shortcut lives here.
            if (event.key !== "Enter" || event.shiftKey) return;
            event.preventDefault();
            void submit();
          }}
          className="min-h-11 max-h-40 flex-1 resize-none bg-transparent px-2 py-2.5 text-base leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
        />

        <Button
          type="submit"
          size="md"
          disabled={!canSend}
          aria-label={sending ? "Sending message" : "Send message"}
          title={sending ? "Sending…" : "Send message"}
          className="size-11 shrink-0 rounded-full p-0"
        >
          {sending ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <Send aria-hidden="true" className="size-4" />
          )}
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p id={hintId} className="text-[11px] text-slate-400">
          {disabled ? "Sending is disabled in this conversation." : "Enter sends · Shift+Enter makes a new line"}
        </p>
        <span
          id={countId}
          className={cn(
            "text-[11px] tabular-nums",
            tooLong ? "font-medium text-red-600" : "text-slate-400",
          )}
          aria-live="polite"
        >
          {tooLong ? `${draft.length}/${TRIBE_MESSAGE_LENGTH.max} — too long` : remaining}
        </span>
      </div>
    </form>
  );
}
