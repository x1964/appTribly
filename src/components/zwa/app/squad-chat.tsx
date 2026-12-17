"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "@/lib/zwa/toast";
import { ImagePlus, LogIn, MessageCircle, Send, Users } from "lucide-react";
import Link from "next/link";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/zwa/supabase/client";
import {
  fetchSquadMessages,
  getAuthUser,
  sendSquadMessage,
  subscribeSquadMessages,
  uploadSquadImage,
} from "@/lib/zwa/supabase/queries";
import type { DbSquadMessage } from "@/lib/zwa/supabase/types";
import { cn } from "@/lib/zwa/utils";

function formatTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("ar-EG", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatDay(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  if (sameDay) return "النهارده";
  return new Intl.DateTimeFormat("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

export function SquadChat({
  squadId,
  canChat,
  memberCount,
}: {
  squadId: string;
  canChat: boolean;
  memberCount: number;
}) {
  const supabaseEnabled = isSupabaseConfigured();
  const [messages, setMessages] = useState<DbSquadMessage[]>([]);
  const [loading, setLoading] = useState(supabaseEnabled);
  const [myId, setMyId] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    const supabase = client;

    let cancelled = false;

    async function load() {
      try {
        const [rows, user] = await Promise.all([
          fetchSquadMessages(squadId, supabase),
          getAuthUser(supabase).catch(() => null),
        ]);
        if (cancelled) return;
        setMessages(rows ?? []);
        setMyId(user?.id ?? null);
      } catch (error) {
        console.error("Failed to load squad chat", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    const unsubscribe = canChat
      ? subscribeSquadMessages(squadId, (message) => {
          setMessages((current) =>
            current.some((item) => item.id === message.id)
              ? current
              : [...current, message],
          );
        }, client)
      : () => {};

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [canChat, squadId]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = body.trim();
    if (!text || sending || uploading) return;

    const client = getSupabaseBrowserClient();
    if (!client) return;

    setSending(true);
    try {
      const saved = await sendSquadMessage(squadId, text, null, client);
      setMessages((current) =>
        current.some((item) => item.id === saved.id)
          ? current
          : [...current, saved],
      );
      setBody("");
    } catch (error) {
      toast.error("مش قادر أبعت الرسالة", {
        description:
          error instanceof Error ? error.message : "حاول تاني بعد شوية.",
      });
    } finally {
      setSending(false);
    }
  }

  async function handleImageSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("الملف مش صورة", {
        description: "اختار صورة JPG أو PNG أو WebP.",
      });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("الصورة كبيرة", {
        description: "الحجم لازم يكون أقل من 5 ميجا.",
      });
      return;
    }

    const client = getSupabaseBrowserClient();
    if (!client) return;

    setUploading(true);
    try {
      const imageUrl = await uploadSquadImage(squadId, file, client);
      const saved = await sendSquadMessage(
        squadId,
        body.trim(),
        imageUrl,
        client,
      );
      setMessages((current) =>
        current.some((item) => item.id === saved.id)
          ? current
          : [...current, saved],
      );
      setBody("");
      toast.success("اتبعتت الصورة");
    } catch (error) {
      toast.error("مش قادر أرفع الصورة", {
        description:
          error instanceof Error ? error.message : "حاول تاني بعد شوية.",
      });
    } finally {
      setUploading(false);
    }
  }

  if (!isSupabaseConfigured()) {
    return (
      <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center">
        <MessageCircle className="mx-auto size-8 text-neon" />
        <p className="mt-3 text-sm text-muted-ink">
          الشات محتاج قاعدة بيانات Supabase — ضيف مفاتيح `.env.local` الأول.
        </p>
      </div>
    );
  }

  if (!canChat) {
    return (
      <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center">
        <Users className="mx-auto size-8 text-neon" />
        <h3 className="mt-4 text-lg font-bold text-ink">
          الشات للأعضاء بس
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-ink">
          انضم للشلة عشان تشارك مع أصحابك في الشات وتنظيم الخروجات.
        </p>
        <div className="mt-5 flex items-center justify-center gap-3">
          <Link
            href="/zwa/login"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm font-bold text-muted-ink transition hover:text-ink"
          >
            <LogIn className="size-4" />
            تسجيل الدخول
          </Link>
        </div>
      </div>
    );
  }

  let lastDay = "";

  return (
    <div className="flex h-[32rem] flex-col overflow-hidden rounded-[2rem] border border-white/10 bg-[#08120E]/85 backdrop-blur">
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
        <div className="flex size-10 items-center justify-center rounded-2xl bg-forest text-neon ring-1 ring-neon/20">
          <MessageCircle className="size-4" />
        </div>
        <div>
          <h2 className="font-display text-lg font-bold text-ink">
            شات الشلة
          </h2>
          <p className="text-xs text-muted-ink">
            {memberCount > 0 ? `${memberCount} عضو` : "كن أول واحد يتكلم"}
          </p>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex-1 space-y-4 overflow-y-auto px-5 py-5"
      >
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className={cn(
                  "h-12 animate-pulse rounded-2xl bg-white/[0.04]",
                  index % 2 === 0 ? "w-2/3" : "ms-auto w-1/2",
                )}
              />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <MessageCircle className="size-8 text-neon/60" />
            <p className="mt-3 text-sm font-bold text-ink">
              مفيش رسايل لسه
            </p>
            <p className="mt-1 text-xs text-muted-ink">
              ابدأ الكلام — خططوا خروجة أو شاركوا أجواءكم.
            </p>
          </div>
        ) : (
          messages.map((message) => {
            const day = formatDay(message.created_at);
            const showDay = day !== lastDay;
            lastDay = day;
            const mine = myId !== null && message.sender_id === myId;

            return (
              <div key={message.id}>
                {showDay ? (
                  <div className="mb-4 flex items-center gap-3">
                    <span className="h-px flex-1 bg-white/10" />
                    <span className="text-[11px] font-bold text-muted-ink">
                      {day}
                    </span>
                    <span className="h-px flex-1 bg-white/10" />
                  </div>
                ) : null}
                <div
                  className={cn(
                    "flex max-w-[80%] flex-col",
                    mine ? "ms-auto items-end" : "me-auto items-start",
                  )}
                >
                  {!mine ? (
                    <span className="mb-1 px-1 text-[11px] font-bold text-neon">
                      {message.sender_name || "عضو"}
                    </span>
                  ) : null}
                  <div
                    className={cn(
                      "overflow-hidden rounded-2xl text-sm leading-6",
                      message.image_url ? "p-1.5" : "px-4 py-2.5",
                      mine
                        ? "rounded-es-md bg-neon text-forest"
                        : "rounded-ee-md border border-white/10 bg-white/[0.05] text-ink",
                    )}
                  >
                    {message.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={message.image_url}
                        alt="صورة من الشات"
                        className="max-h-72 w-full rounded-xl object-cover"
                        loading="lazy"
                      />
                    ) : null}
                    {message.body ? (
                      <p className={message.image_url ? "px-2.5 pb-1.5 pt-2" : ""}>
                        {message.body}
                      </p>
                    ) : null}
                  </div>
                  <span className="mt-1 px-1 text-[10px] text-muted-ink/70">
                    {formatTime(message.created_at)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-3 border-t border-white/10 p-4"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleImageSelect}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={sending || uploading}
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-muted-ink transition hover:border-neon/30 hover:text-neon disabled:cursor-not-allowed disabled:opacity-50"
          aria-label="إرفاق صورة"
          title="ابعت صورة"
        >
          <ImagePlus className="size-4" />
        </button>
        <input
          type="text"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="اكتب رسالة للشلة..."
          maxLength={2000}
          className="h-11 flex-1 rounded-full border border-white/10 bg-[#07110D]/80 px-4 text-sm text-ink outline-none transition placeholder:text-muted-ink/70 focus:border-neon/50 focus:ring-4 focus:ring-neon/10"
        />
        <button
          type="submit"
          disabled={sending || uploading || !body.trim()}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-neon text-forest transition hover:bg-neon/90 disabled:cursor-not-allowed disabled:opacity-50"
          aria-label="إرسال"
        >
          <Send className="size-4" />
        </button>
      </form>
    </div>
  );
}
