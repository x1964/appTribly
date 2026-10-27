"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowUp,
  Bot,
  BotOff,
  Clock,
  Leaf as LeafIcon,
  MessageSquarePlus,
  Plus,
} from "lucide-react";
import { askLeafAction } from "@/features/leaf/actions";
import { LeafCardList } from "@/features/leaf/components/leaf-cards";
import {
  LEAF_PROMPT_LENGTH,
  LEAF_SUGGESTIONS,
} from "@/features/leaf/rules";
import type {
  LeafChatMessage,
  LeafConversation,
  LeafConversationSummary,
} from "@/features/leaf/types";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import { cn } from "@/lib/utils";

const SEND_FAILED =
  "Leaf could not reach Tribly. Check your connection and ask again.";

const TIME_FORMAT = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

function messageTime(iso: string): string {
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) ? `${TIME_FORMAT.format(date)} UTC` : "";
}

/**
 * The Leaf conversation surface.
 *
 * Server-rendered history is the prop; the browser only *adds* to it. Every
 * question goes through the Server Action, so the caller is re-derived from the
 * session and the two-row turn is written by the database function. The
 * composer disables itself while a question is in flight, which is the
 * duplicate-send guard the member can see; the database rate limit is the one
 * that actually holds under a second tab.
 */
export function LeafChat({
  viewerName,
  viewerCity,
  aiConfigured,
  initialConversation,
  recents,
  historyUnavailable,
  historyFailed,
}: {
  viewerName: string;
  viewerCity: string | null;
  aiConfigured: boolean;
  initialConversation: LeafConversation | null;
  recents: readonly LeafConversationSummary[];
  historyUnavailable: boolean;
  historyFailed: boolean;
}) {
  const [messages, setMessages] = useState<LeafChatMessage[]>(
    () => initialConversation?.messages ?? [],
  );
  const [conversationId, setConversationId] = useState<string | null>(
    initialConversation?.id ?? null,
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [persistenceNotice, setPersistenceNotice] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const sendingRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const hasMessages = messages.length > 0;

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, sending]);

  async function send(raw: string): Promise<boolean> {
    const prompt = raw.trim();
    if (sendingRef.current) return false;

    if (prompt.length < LEAF_PROMPT_LENGTH.min) {
      setError("Write a question with at least 2 characters.");
      return false;
    }
    if (prompt.length > LEAF_PROMPT_LENGTH.max) {
      setError("Keep the question under 500 characters.");
      return false;
    }

    sendingRef.current = true;
    setSending(true);
    setError(null);
    setPersistenceNotice(null);
    setAiNotice(null);

    const suffix = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`;
    const optimisticId = `local-user-${suffix}`;

    setMessages((current) => [
      ...current,
      {
        id: optimisticId,
        role: "user",
        body: prompt,
        cards: [],
        intent: null,
        createdAt: new Date().toISOString(),
      },
    ]);

    try {
      const result = await askLeafAction({ prompt, conversationId });

      if (result.status === "error") {
        setMessages((current) => current.filter((message) => message.id !== optimisticId));
        setError(result.message);
        return false;
      }

      setConversationId(result.conversationId);
      setMessages((current) => [
        ...current,
        {
          id: `local-assistant-${suffix}`,
          role: "assistant",
          body: result.reply.body,
          cards: result.reply.cards,
          intent: result.reply.intent,
          createdAt: new Date().toISOString(),
        },
      ]);
      setPersistenceNotice(result.persistenceNotice);
      setAiNotice(result.reply.aiNotice);
      return true;
    } catch {
      setMessages((current) => current.filter((message) => message.id !== optimisticId));
      setError(SEND_FAILED);
      return false;
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  function startNewChat() {
    if (sendingRef.current) return;
    setMessages([]);
    setConversationId(null);
    setError(null);
    setPersistenceNotice(null);
    setAiNotice(null);
    // The URL is a pointer, not the conversation's source of truth while the
    // member is typing. Clearing it means a refresh opens a fresh chat, which
    // is what "New chat" promised.
    window.history.replaceState(null, "", "/leaf");
  }

  return (
    <div className="flex min-h-0 flex-1 gap-5">
      <aside className="hidden w-64 shrink-0 flex-col gap-3 lg:flex">
        <Button type="button" variant="outline" className="justify-start" onClick={startNewChat}>
          <Plus aria-hidden="true" className="size-4" />
          New chat
        </Button>

        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <h2 className="flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Clock aria-hidden="true" className="size-3.5" />
            Recent chats
          </h2>

          {historyUnavailable ? (
            <p className="mt-2 px-1 text-xs leading-relaxed text-slate-500">
              History is not saving yet. Apply{" "}
              <code className="font-mono text-[11px]">0047_leaf_assistant.sql</code> to this
              deployment.
            </p>
          ) : historyFailed ? (
            <p className="mt-2 px-1 text-xs leading-relaxed text-slate-500">
              Your recent chats could not be read. Refresh to try again.
            </p>
          ) : recents.length === 0 ? (
            <p className="mt-2 px-1 text-xs leading-relaxed text-slate-500">
              No saved chats yet. Your next question starts one.
            </p>
          ) : (
            <ul className="mt-2 flex flex-col gap-0.5">
              {recents.map((conversation) => (
                <li key={conversation.id}>
                  <Link
                    href={`/leaf?c=${conversation.id}`}
                    aria-current={conversation.id === conversationId ? "true" : undefined}
                    className={cn(
                      "block truncate rounded-lg px-2 py-2 text-sm transition-colors",
                      conversation.id === conversationId
                        ? "bg-brand-50 font-medium text-brand-900"
                        : "text-slate-700 hover:bg-slate-50 hover:text-slate-900",
                    )}
                  >
                    {conversation.title}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="mt-auto px-1 text-[11px] leading-relaxed text-slate-500">
          {aiConfigured
            ? "Leaf reads your own Tribly data. The configured AI model only rewords that answer; it cannot add facts or links."
            : "Leaf answers directly from Tribly's database. No AI model is connected in this deployment, so nothing is invented."}
        </p>
      </aside>

      <section className="flex h-[calc(100dvh-var(--shell-topbar-height)-var(--shell-bottom-nav-height)-var(--shell-safe-bottom)-5.5rem)] min-h-[28rem] w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs md:h-[calc(100dvh-var(--shell-topbar-height)-5.5rem)]">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-800">
            <LeafIcon aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">Leaf</h2>
            <p className="truncate text-xs text-slate-500">
              {hasMessages
                ? `Talking with ${viewerName}`
                : "People, communities and meetups from Tribly"}
            </p>
          </div>

          <div className="ms-auto flex items-center gap-2">
            <span
              className={cn(
                "hidden items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium ring-1 sm:flex",
                aiConfigured
                  ? "bg-brand-50 text-brand-800 ring-brand-200"
                  : "bg-slate-100 text-slate-600 ring-slate-200",
              )}
            >
              {aiConfigured ? (
                <Bot aria-hidden="true" className="size-3.5" />
              ) : (
                <BotOff aria-hidden="true" className="size-3.5" />
              )}
              {aiConfigured ? "AI wording on" : "Database answers"}
            </span>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="lg:hidden"
              onClick={startNewChat}
            >
              <MessageSquarePlus aria-hidden="true" className="size-4" />
              New
            </Button>
          </div>
        </header>

        <div
          ref={scrollRef}
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
          aria-label="Conversation with Leaf"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5"
        >
          {!hasMessages ? (
            <LeafWelcome
              viewerName={viewerName}
              viewerCity={viewerCity}
              sending={sending}
              onAsk={(prompt) => {
                void send(prompt);
              }}
            />
          ) : (
            <ol className="flex flex-col gap-5">
              {messages.map((message) => (
                <li key={message.id}>
                  <LeafMessage message={message} />
                </li>
              ))}
              {sending ? (
                <li aria-label="Leaf is reading Tribly">
                  <div className="flex items-start gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-800">
                      <LeafIcon aria-hidden="true" className="size-4" />
                    </span>
                    <span className="flex items-center gap-2 rounded-2xl rounded-tl-sm bg-slate-50 px-3.5 py-3 text-sm text-slate-500 ring-1 ring-slate-200">
                      <TriblySpinner size="sm" />
                      Reading Tribly…
                    </span>
                  </div>
                </li>
              ) : null}
            </ol>
          )}
        </div>

        <div className="shrink-0 border-t border-slate-200 bg-white px-3 py-3 sm:px-4">
          {error ? (
            <Alert tone="error" className="mb-2">
              {error}
            </Alert>
          ) : null}
          {persistenceNotice ? (
            <Alert tone="warning" className="mb-2">
              {persistenceNotice}
            </Alert>
          ) : null}
          {aiNotice ? (
            <Alert tone="info" className="mb-2">
              {aiNotice}
            </Alert>
          ) : null}

          <LeafComposer sending={sending} onSend={send} />
        </div>
      </section>
    </div>
  );
}

function LeafMessage({ message }: { message: LeafChatMessage }) {
  const assistant = message.role === "assistant";

  if (!assistant) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-brand-500 px-4 py-2.5 text-brand-950">
          <p className="whitespace-pre-line text-sm leading-relaxed">{message.body}</p>
          <p className="mt-1 text-right text-[10px] font-medium text-brand-900/70">
            {messageTime(message.createdAt)}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-800">
        <LeafIcon aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0 max-w-[92%]">
        <div className="rounded-2xl rounded-tl-sm bg-slate-50 px-4 py-3 ring-1 ring-slate-200">
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-800">
            {message.body}
          </p>
          <LeafCardList cards={message.cards} />
        </div>
        <p className="mt-1 ps-1 text-[10px] text-slate-400">{messageTime(message.createdAt)}</p>
      </div>
    </div>
  );
}

function LeafWelcome({
  viewerName,
  viewerCity,
  sending,
  onAsk,
}: {
  viewerName: string;
  viewerCity: string | null;
  sending: boolean;
  onAsk: (prompt: string) => void;
}) {
  return (
    <div className="flex flex-col items-center gap-5 py-8 text-center sm:py-12">
      <span className="flex size-16 items-center justify-center rounded-2xl bg-brand-100 text-brand-800">
        <LeafIcon aria-hidden="true" className="size-8" />
      </span>

      <div className="max-w-xl">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Hey, I&apos;m Leaf 🌱
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Hi {viewerName}. I read the real people, communities and meetups in Tribly and answer
          from what your account is already allowed to see.
          {viewerCity
            ? ` I will use ${viewerCity} from your profile unless you name another city.`
            : " Add a city to your profile, or name one in your question, and I can narrow meetups to it."}
        </p>
      </div>

      <div className="grid w-full max-w-2xl gap-2 sm:grid-cols-2">
        {LEAF_SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            disabled={sending}
            onClick={() => onAsk(suggestion)}
            className="group flex min-h-12 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-left text-sm text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50/40 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>{suggestion}</span>
            <ArrowUp
              aria-hidden="true"
              className="size-4 shrink-0 rotate-45 text-slate-400 transition-colors group-hover:text-brand-700"
            />
          </button>
        ))}
      </div>

      <p className="max-w-xl text-[11px] leading-relaxed text-slate-400">
        Leaf answers from the database, not from a scripted demo. If there is no match, it says
        so and points you at the real page.
      </p>
    </div>
  );
}

function LeafComposer({
  sending,
  onSend,
}: {
  sending: boolean;
  onSend: (body: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState("");
  const fieldId = useId();
  const hintId = useId();
  const countId = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const submittingRef = useRef(false);

  const remaining = LEAF_PROMPT_LENGTH.max - draft.length;
  const tooLong = draft.length > LEAF_PROMPT_LENGTH.max;
  const canSend = draft.trim().length >= LEAF_PROMPT_LENGTH.min && !tooLong && !sending;

  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 140)}px`;
  }, [draft]);

  async function submit() {
    if (!canSend || submittingRef.current) return;
    submittingRef.current = true;
    try {
      if (await onSend(draft)) setDraft("");
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-1.5"
      aria-label="Ask Leaf"
    >
      <label htmlFor={fieldId} className="sr-only">
        Ask Leaf a question
      </label>

      <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1.5 transition-colors focus-within:border-brand-300 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-500/15">
        <textarea
          ref={textareaRef}
          id={fieldId}
          name="prompt"
          rows={1}
          value={draft}
          maxLength={LEAF_PROMPT_LENGTH.max + 20}
          disabled={sending}
          aria-describedby={`${hintId} ${countId}`}
          aria-invalid={tooLong}
          placeholder="Ask about people, communities or meetups…"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            // Never submit an Enter that is part of an IME composition.
            if (event.nativeEvent.isComposing) return;
            if (event.key !== "Enter" || event.shiftKey) return;
            event.preventDefault();
            void submit();
          }}
          className="min-h-11 max-h-36 flex-1 resize-none bg-transparent px-2 py-2.5 text-base leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
        />

        <Button
          type="submit"
          size="md"
          disabled={!canSend}
          aria-label={sending ? "Leaf is answering" : "Ask Leaf"}
          title={sending ? "Leaf is answering…" : "Ask Leaf"}
          className="size-11 shrink-0 rounded-full p-0"
        >
          {sending ? (
            <TriblySpinner size="sm" />
          ) : (
            <ArrowUp aria-hidden="true" className="size-4" />
          )}
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p id={hintId} className="text-[11px] text-slate-400">
          Enter sends · Shift+Enter makes a new line
        </p>
        <span
          id={countId}
          className={cn(
            "text-[11px] tabular-nums",
            tooLong ? "font-medium text-red-600" : "text-slate-400",
          )}
          aria-live="polite"
        >
          {tooLong
            ? `${draft.length}/${LEAF_PROMPT_LENGTH.max} — too long`
            : `${remaining} left`}
        </span>
      </div>
    </form>
  );
}
