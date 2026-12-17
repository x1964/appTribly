"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { toast } from "@/lib/zwa/toast";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  CalendarPlus,
  Check,
  KeyRound,
  Lock,
  MapPin,
  MessageCircle,
  Plus,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/zwa/utils";
import { SquadChat } from "@/components/zwa/app/squad-chat";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/zwa/supabase/client";
import {
  createHangout,
  fetchMembershipSquadIds,
  fetchMyHangoutIds,
  fetchSquadById,
  fetchSquadHangouts,
  fetchSquadMembers,
  getAuthUser,
  joinSquad,
  joinSquadWithPassword,
  leaveSquad,
  setSquadPassword,
  toggleHangoutRsvp,
} from "@/lib/zwa/supabase/queries";
import type {
  DbHangout,
  DbSquad,
  DbSquadMemberDirectory,
} from "@/lib/zwa/supabase/types";

function initialsForName(name: string) {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4)
    .map((word) => word.charAt(0));
  return initials.length > 0 ? initials : ["ش"];
}

function formatStartsAt(startsAt: string | null) {
  if (!startsAt) return "قريباً";
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return "قريباً";
  const day = new Intl.DateTimeFormat("ar-EG", { weekday: "long" }).format(date);
  const time = new Intl.DateTimeFormat("ar-EG", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
  return `${day} • ${time}`;
}

type SquadHangout = {
  id: string;
  title: string;
  activity: string;
  place: string;
  when: string;
  attendees: number;
  capacity: number;
  cost: string;
  going: boolean;
};

function mapHangout(row: DbHangout, going: boolean): SquadHangout {
  return {
    id: row.id,
    title: row.title,
    activity: row.activity,
    place: row.place,
    when: formatStartsAt(row.starts_at),
    attendees: row.attendee_count,
    capacity: row.capacity,
    cost: row.cost_estimate,
    going,
  };
}

export function SquadDetailClient({ squadId }: { squadId: string }) {
  const supabaseEnabled = isSupabaseConfigured();
  const [loading, setLoading] = useState(supabaseEnabled);
  const [notFound, setNotFound] = useState(!supabaseEnabled);
  const [squad, setSquad] = useState<DbSquad | null>(null);
  const [joined, setJoined] = useState(false);
  const [hangouts, setHangouts] = useState<SquadHangout[]>([]);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"chat" | "hangouts" | "members">("chat");
  const [members, setMembers] = useState<DbSquadMemberDirectory[]>([]);
  const [myId, setMyId] = useState<string | null>(null);
  const [showHangoutForm, setShowHangoutForm] = useState(false);
  const [hangoutTitle, setHangoutTitle] = useState("");
  const [hangoutActivity, setHangoutActivity] = useState("قهوة");
  const [hangoutPlace, setHangoutPlace] = useState("");
  const [hangoutDate, setHangoutDate] = useState("");
  const [hangoutCost, setHangoutCost] = useState("");
  const [creatingHangout, setCreatingHangout] = useState(false);
  const [joinPassword, setJoinPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [showPasswordManager, setShowPasswordManager] = useState(false);
  const [newSquadPassword, setNewSquadPassword] = useState("");

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    const supabase = client;

    let cancelled = false;

    async function load() {
      try {
        const [squadRow, memberIds, squadHangouts, myIds, memberRows, user] =
          await Promise.all([
            fetchSquadById(squadId, supabase),
            fetchMembershipSquadIds(supabase).catch(() => null),
            fetchSquadHangouts(squadId, supabase),
            fetchMyHangoutIds(supabase).catch(() => null),
            fetchSquadMembers(squadId, supabase).catch(() => null),
            getAuthUser(supabase).catch(() => null),
          ]);

        if (cancelled) return;

        if (!squadRow) {
          setNotFound(true);
          return;
        }

        const isMember = (memberIds ?? []).includes(squadRow.id);
        const mine = new Set(myIds ?? []);

        setSquad(squadRow);
        setJoined(isMember);
        setMyId(user?.id ?? null);
        setMembers(memberRows ?? []);
        setHangouts(
          (squadHangouts ?? []).map((row) => mapHangout(row, mine.has(row.id))),
        );
      } catch (error) {
        console.error("Failed to load squad", error);
        toast.error("مش قادر أفتح الشلة", {
          description: "حاول تاني بعد شوية.",
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [squadId]);

  async function handleJoinToggle() {
    const client = getSupabaseBrowserClient();
    if (!client || !squad) return;

    setBusy(true);
    try {
      if (joined) {
        await leaveSquad(squad.id, client);
        setJoined(false);
        setSquad((current) =>
          current
            ? { ...current, member_count: Math.max(0, current.member_count - 1) }
            : current,
        );
        toast.success(`خرجت من ${squad.name}`);
      } else {
        await joinSquad(squad.id, client);
        setJoined(true);
        setSquad((current) =>
          current
            ? { ...current, member_count: current.member_count + 1 }
            : current,
        );
        toast.success(`انضممت لـ ${squad.name}`, {
          description: "هتلاقي خروجات الشلة هنا أول بأول.",
        });
      }
    } catch (error) {
      toast.error(joined ? "مش قادر أطلعك" : "مش قادر أنضمك", {
        description:
          error instanceof Error ? error.message : "حاول تاني بعد شوية.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRsvp(hangoutId: string) {
    const client = getSupabaseBrowserClient();
    if (!client) return;

    const target = hangouts.find((item) => item.id === hangoutId);
    if (!target) return;

    try {
      const going = await toggleHangoutRsvp(hangoutId, client);
      setHangouts((current) =>
        current.map((item) =>
          item.id === hangoutId
            ? {
                ...item,
                going,
                attendees:
                  item.attendees + (going === item.going ? 0 : going ? 1 : -1),
              }
            : item,
        ),
      );
      toast.success(going ? "تمام، أنت جاي" : "شيلنا اسمك من الحضور");
    } catch (error) {
      toast.error("مش قادر أسجل حضورك", {
        description:
          error instanceof Error ? error.message : "حاول تاني بعد شوية.",
      });
    }
  }

  async function handleCreateHangout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const client = getSupabaseBrowserClient();
    if (!client || !squad) return;

    const title = hangoutTitle.trim();
    if (title.length < 3) {
      toast.error("اسم الخروجة ناقص", {
        description: "اكتب عنوان واضح للخروجة.",
      });
      return;
    }

    setCreatingHangout(true);
    try {
      const created = await createHangout(
        {
          title,
          activity: hangoutActivity,
          city: squad.city,
          place: hangoutPlace.trim(),
          costEstimate: hangoutCost.trim(),
          squadId: squad.id,
          startsAt: hangoutDate ? new Date(hangoutDate).toISOString() : null,
        },
        client,
      );

      setHangouts((current) => [mapHangout(created, false), ...current]);
      setShowHangoutForm(false);
      setHangoutTitle("");
      setHangoutPlace("");
      setHangoutDate("");
      setHangoutCost("");
      toast.success("اتنشرت خروجة الشلة", {
        description: "الأعضاء هيلاقوها في تاب الخروجات.",
      });
    } catch (error) {
      toast.error("مش قادر أنشر الخروجة", {
        description:
          error instanceof Error ? error.message : "حاول تاني بعد شوية.",
      });
    } finally {
      setCreatingHangout(false);
    }
  }

  async function handlePasswordJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const client = getSupabaseBrowserClient();
    if (!client || !squad) return;

    setPasswordBusy(true);
    try {
      await joinSquadWithPassword(squad.id, joinPassword, client);
      setJoined(true);
      setJoinPassword("");
      const memberRows = await fetchSquadMembers(squad.id, client).catch(
        () => null,
      );
      if (memberRows) setMembers(memberRows);
      toast.success(`انضممت لـ ${squad.name}`, {
        description: "الشات والخروجات والأعضاء مفتوحين دلوقتي.",
      });
    } catch (error) {
      toast.error("مش قادر أدخلك", {
        description:
          error instanceof Error ? error.message : "حاول تاني بعد شوية.",
      });
    } finally {
      setPasswordBusy(false);
    }
  }

  async function handleSetPassword(removePassword: boolean) {
    const client = getSupabaseBrowserClient();
    if (!client || !squad) return;

    const password = removePassword ? null : newSquadPassword.trim();
    if (!removePassword && (!password || password.length < 4)) {
      toast.error("الباسورد ناقص", {
        description: "كلمة السر لازم تكون 4 حروف على الأقل.",
      });
      return;
    }

    setPasswordBusy(true);
    try {
      await setSquadPassword(squad.id, password, client);
      setSquad((current) =>
        current ? { ...current, is_private: !removePassword } : current,
      );
      setShowPasswordManager(false);
      setNewSquadPassword("");
      toast.success(
        removePassword ? "الشلة بقت عامة" : "تم حفظ باسورد الشلة",
        {
          description: removePassword
            ? "أي حد يقدر ينضم دلوقتي."
            : "ابعت الباسورد للأصحاب اللي عايزهم يدخلوا.",
        },
      );
    } catch (error) {
      toast.error("مش قادر أغيّر الباسورد", {
        description:
          error instanceof Error ? error.message : "حاول تاني بعد شوية.",
      });
    } finally {
      setPasswordBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-72 animate-pulse rounded-[2rem] border border-white/10 bg-white/[0.03]" />
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {Array.from({ length: 2 }).map((_, index) => (
            <div
              key={index}
              className="h-56 animate-pulse rounded-3xl border border-white/10 bg-white/[0.03]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (notFound || !squad) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-center">
        <Sparkles className="mx-auto size-10 text-neon" />
        <h1 className="mt-4 font-display text-2xl font-bold text-ink">
          الشلة مش موجودة
        </h1>
        <p className="mt-2 text-sm text-muted-ink">
          يمكن اتشالت أو اللينك قديم — ارجع للاستكشاف وجرب تاني.
        </p>
        <Link
          href="/zwa/discover"
          className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-neon px-5 text-sm font-bold text-forest transition hover:bg-neon/90"
        >
          <ArrowRight className="size-4" />
          استكشف الشلل
        </Link>
      </div>
    );
  }

  const initials = initialsForName(squad.name);
  const tags = squad.tags ?? [];
  const isOwner =
    myId !== null &&
    (squad.created_by === myId ||
      members.some(
        (member) => member.user_id === myId && member.role === "owner",
      ));

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/zwa/discover"
        className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-muted-ink transition hover:text-ink"
      >
        <ArrowRight className="size-4" />
        رجوع للاستكشاف
      </Link>

      <div className="overflow-hidden rounded-[2rem] border border-white/10 bg-[#08120E]/85 p-6 backdrop-blur md:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-5">
            <div className="flex [&>*+*]:-ms-3">
              {initials.map((initial, index) => (
                <span
                  key={`${squad.id}-${initial}-${index}`}
                  className={cn(
                    "flex size-12 items-center justify-center rounded-full border text-base font-bold",
                    index === 0
                      ? "border-neon/40 bg-forest text-neon shadow-[0_0_20px_rgba(204,255,0,0.16)]"
                      : "border-white/15 bg-[#0E1A15] text-muted-ink",
                  )}
                >
                  {initial}
                </span>
              ))}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-3xl font-bold tracking-tight text-ink md:text-4xl">
                  {squad.name}
                </h1>
                <span className="rounded-2xl border border-neon/20 bg-neon/[0.08] px-3 py-1.5 font-heading text-lg font-bold text-neon" dir="ltr">
                  {squad.match_score}%
                </span>
              </div>
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-ink">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4 text-neon" />
                  {squad.city}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="size-4 text-neon" />
                  {squad.member_count > 0
                    ? `${squad.member_count} أعضاء`
                    : "لسه بتتأسس"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BadgeCheck className="size-4 text-neon" />
                  {squad.vouch_count > 0
                    ? `موثّق من ${squad.vouch_count}`
                    : "شلة جديدة"}
                </span>
              </p>
              {squad.description ? (
                <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-ink">
                  {squad.description}
                </p>
              ) : null}
              {tags.length > 0 ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-muted-ink"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={handleJoinToggle}
            disabled={busy || !isSupabaseConfigured()}
            className={cn(
              "inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60",
              joined
                ? "border border-neon/30 bg-neon/10 text-neon hover:bg-neon/15"
                : "bg-neon text-forest shadow-[0_0_28px_rgba(204,255,0,0.16)] hover:bg-neon/90",
            )}
          >
            {joined ? <Check className="size-4" /> : <Plus className="size-4" />}
            {joined ? "أنت داخل الشلة" : "انضم للشلة"}
          </button>
          {isOwner ? (
            <button
              type="button"
              onClick={() => setShowPasswordManager((current) => !current)}
              className={cn(
                "inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full border px-5 text-sm font-bold transition",
                squad.is_private
                  ? "border-neon/40 bg-neon/10 text-neon"
                  : "border-white/10 bg-white/[0.04] text-muted-ink hover:border-neon/30 hover:text-ink",
              )}
            >
              <KeyRound className="size-4" />
              {squad.is_private ? "باسورد الشلة" : "خلّيها خاصة"}
            </button>
          ) : null}
        </div>
      </div>

      {isOwner && showPasswordManager ? (
        <div className="mt-5 rounded-3xl border border-neon/20 bg-forest/30 p-5 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-2xl bg-forest text-neon ring-1 ring-neon/20">
              <Lock className="size-4" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-ink">
                خصوصية الشلة
              </h3>
              <p className="text-xs text-muted-ink">
                {squad.is_private
                  ? "الشلة محمية حالياً — غيّر الباسورد أو خليها عامة."
                  : "فعّل الباسورد عشان محدش يدخل غير اللي معاه الكلمة."}
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={newSquadPassword}
              onChange={(event) => setNewSquadPassword(event.target.value)}
              placeholder={
                squad.is_private ? "باسورد جديدة" : "باسورد الشلة (4+ حروف)"
              }
              dir="ltr"
              className="h-11 flex-1 rounded-2xl border border-white/10 bg-[#07110D]/80 px-4 text-start text-ink outline-none transition placeholder:text-muted-ink/70 focus:border-neon/50 focus:ring-4 focus:ring-neon/10"
            />
            <button
              type="button"
              onClick={() => handleSetPassword(false)}
              disabled={passwordBusy}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-neon px-5 text-sm font-bold text-forest transition hover:bg-neon/90 disabled:opacity-60"
            >
              <KeyRound className="size-4" />
              {squad.is_private ? "تغيير" : "تفعيل"}
            </button>
            {squad.is_private ? (
              <button
                type="button"
                onClick={() => handleSetPassword(true)}
                disabled={passwordBusy}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-5 text-sm font-bold text-muted-ink transition hover:bg-white/[0.08] hover:text-ink disabled:opacity-60"
              >
                خليها عامة
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {squad.is_private && !joined ? (
        <div className="mt-10 rounded-[2rem] border border-neon/20 bg-forest/30 p-8 text-center backdrop-blur">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-forest text-neon ring-1 ring-neon/20">
            <Lock className="size-6" />
          </div>
          <h2 className="mt-4 font-display text-2xl font-bold text-ink">
            الشلة دي خاصة
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-ink">
            {squad.name} محمية بكلمة سر — اطلبها من صاحب الشلة وادخل عشان تشوف
            الشات والخروجات والأعضاء.
          </p>
          <form
            onSubmit={handlePasswordJoin}
            className="mx-auto mt-6 flex max-w-sm flex-col gap-3 sm:flex-row"
          >
            <input
              type="password"
              value={joinPassword}
              onChange={(event) => setJoinPassword(event.target.value)}
              placeholder="كلمة السر"
              dir="ltr"
              className="h-11 flex-1 rounded-full border border-white/10 bg-[#07110D]/80 px-4 text-start text-ink outline-none transition placeholder:text-muted-ink/70 focus:border-neon/50 focus:ring-4 focus:ring-neon/10"
            />
            <button
              type="submit"
              disabled={passwordBusy || !joinPassword.trim()}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-neon px-5 text-sm font-bold text-forest transition hover:bg-neon/90 disabled:opacity-60"
            >
              <Lock className="size-4" />
              {passwordBusy ? "جاري الدخول..." : "دخول"}
            </button>
          </form>
        </div>
      ) : (
      <div className="mt-10">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("chat")}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-bold transition",
              tab === "chat"
                ? "border-neon bg-neon text-forest"
                : "border-white/10 bg-white/[0.04] text-muted-ink hover:border-neon/30 hover:text-ink",
            )}
          >
            <MessageCircle className="size-4" />
            الشات
          </button>
          <button
            type="button"
            onClick={() => setTab("hangouts")}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-bold transition",
              tab === "hangouts"
                ? "border-neon bg-neon text-forest"
                : "border-white/10 bg-white/[0.04] text-muted-ink hover:border-neon/30 hover:text-ink",
            )}
          >
            <CalendarDays className="size-4" />
            الخروجات
            {hangouts.length > 0 ? ` (${hangouts.length})` : ""}
          </button>
          <button
            type="button"
            onClick={() => setTab("members")}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-bold transition",
              tab === "members"
                ? "border-neon bg-neon text-forest"
                : "border-white/10 bg-white/[0.04] text-muted-ink hover:border-neon/30 hover:text-ink",
            )}
          >
            <Users className="size-4" />
            الأعضاء
            {members.length > 0 ? ` (${members.length})` : ""}
          </button>
        </div>

        {tab === "chat" ? (
          <div className="mt-5">
            <SquadChat
              squadId={squad.id}
              canChat={joined}
              memberCount={squad.member_count}
            />
          </div>
        ) : tab === "hangouts" ? (
          <div className="mt-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex size-11 items-center justify-center rounded-2xl bg-forest text-neon ring-1 ring-neon/20">
                  <CalendarDays className="size-5" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-ink">
                    خروجات الشلة
                  </h2>
                  <p className="mt-1 text-sm text-muted-ink">
                    {hangouts.length > 0
                      ? `${hangouts.length} خروجة جاية من ${squad.name}`
                      : "لسه مفيش خروجات — انشر أول خروجة للشلة."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHangoutForm((current) => !current)}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-neon px-4 text-sm font-bold text-forest transition hover:bg-neon/90"
              >
                {showHangoutForm ? (
                  <X className="size-4" />
                ) : (
                  <CalendarPlus className="size-4" />
                )}
                {showHangoutForm ? "إلغاء" : "اعمل خروجة"}
              </button>
            </div>

            {showHangoutForm ? (
              <form
                onSubmit={handleCreateHangout}
                className="mt-5 rounded-3xl border border-neon/20 bg-forest/30 p-5 backdrop-blur"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-sm font-bold text-ink">
                      عنوان الخروجة
                    </label>
                    <input
                      type="text"
                      value={hangoutTitle}
                      onChange={(event) => setHangoutTitle(event.target.value)}
                      placeholder="مثال: بادل الجمعة الجاية"
                      className="h-11 w-full rounded-2xl border border-white/10 bg-[#07110D]/80 px-4 text-ink outline-none transition placeholder:text-muted-ink/70 focus:border-neon/50 focus:ring-4 focus:ring-neon/10"
                    />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-bold text-ink">
                      النشاط
                    </label>
                    <select
                      value={hangoutActivity}
                      onChange={(event) => setHangoutActivity(event.target.value)}
                      className="h-11 w-full appearance-none rounded-2xl border border-white/10 bg-[#07110D]/80 px-4 text-ink outline-none transition focus:border-neon/50"
                    >
                      {["قهوة", "بادل", "بيزنس", "جيمنج", "سفر", "فعاليات"].map(
                        (item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-bold text-ink">
                      التاريخ والوقت
                    </label>
                    <input
                      type="datetime-local"
                      value={hangoutDate}
                      onChange={(event) => setHangoutDate(event.target.value)}
                      className="h-11 w-full rounded-2xl border border-white/10 bg-[#07110D]/80 px-4 text-ink outline-none transition focus:border-neon/50"
                    />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-bold text-ink">
                      المكان
                    </label>
                    <input
                      type="text"
                      value={hangoutPlace}
                      onChange={(event) => setHangoutPlace(event.target.value)}
                      placeholder="مثال: نادي بادل المعادي"
                      className="h-11 w-full rounded-2xl border border-white/10 bg-[#07110D]/80 px-4 text-ink outline-none transition placeholder:text-muted-ink/70 focus:border-neon/50 focus:ring-4 focus:ring-neon/10"
                    />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-bold text-ink">
                      التكلفة التقريبية
                    </label>
                    <input
                      type="text"
                      value={hangoutCost}
                      onChange={(event) => setHangoutCost(event.target.value)}
                      placeholder="مثال: ≈ 100 ج.م"
                      className="h-11 w-full rounded-2xl border border-white/10 bg-[#07110D]/80 px-4 text-ink outline-none transition placeholder:text-muted-ink/70 focus:border-neon/50 focus:ring-4 focus:ring-neon/10"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={creatingHangout}
                  className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-neon text-sm font-bold text-forest transition hover:bg-neon/90 disabled:opacity-60"
                >
                  <CalendarPlus className="size-4" />
                  {creatingHangout ? "جاري النشر..." : "انشر الخروجة"}
                </button>
              </form>
            ) : null}

            {hangouts.length > 0 ? (
          <div className="mt-5 grid gap-5 md:grid-cols-2">
            {hangouts.map((hangout) => {
              const progress = Math.min(
                100,
                Math.round((hangout.attendees / hangout.capacity) * 100),
              );
              return (
                <article
                  key={hangout.id}
                  className="flex h-full flex-col rounded-3xl border border-white/10 bg-[#0A120F]/80 p-5 transition hover:border-neon/40"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-xs font-bold text-muted-ink">
                      {hangout.activity}
                    </span>
                    {hangout.cost ? (
                      <span className="rounded-full border border-neon/20 bg-neon/[0.08] px-3 py-1 text-xs font-bold text-neon">
                        {hangout.cost}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-ink">
                    {hangout.title}
                  </h3>
                  <p className="mt-2 flex items-center gap-2 text-sm text-muted-ink">
                    <CalendarDays className="size-4 text-neon" />
                    {hangout.when}
                  </p>
                  <p className="mt-1.5 flex items-center gap-2 text-sm text-muted-ink">
                    <MapPin className="size-4 text-neon" />
                    {hangout.place || "المكان يتحدد قريب"}
                  </p>
                  <p className="mt-1.5 flex items-center gap-2 text-sm text-muted-ink">
                    <Users className="size-4 text-neon" />
                    {hangout.attendees > 0
                      ? `${hangout.attendees}/${hangout.capacity} داخلين`
                      : `لسه محدش داخل • سعة ${hangout.capacity}`}
                  </p>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-neon transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRsvp(hangout.id)}
                    className={cn(
                      "mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-full text-sm font-bold transition",
                      hangout.going
                        ? "border border-neon/30 bg-neon/10 text-neon hover:bg-neon/15"
                        : "bg-neon text-forest hover:bg-neon/90",
                    )}
                  >
                    {hangout.going ? (
                      <Check className="size-4" />
                    ) : (
                      <Plus className="size-4" />
                    )}
                    {hangout.going ? "أنت جاي" : "أنا جاي"}
                  </button>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt-5 rounded-3xl border border-dashed border-white/15 bg-white/[0.03] p-8 text-center">
            <CalendarDays className="mx-auto size-8 text-neon" />
            <p className="mt-3 text-sm text-muted-ink">
              أول خروجة تتعمل للشلة هتظهر هنا.
            </p>
            <Link
              href="/zwa/hangouts"
              className="mt-4 inline-flex h-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm font-bold text-ink transition hover:border-neon/30 hover:text-neon"
            >
              اقترح خروجة بالـ AI
            </Link>
          </div>
            )}
          </div>
        ) : (
          <div className="mt-5">
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-forest text-neon ring-1 ring-neon/20">
                <Users className="size-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-ink">
                  أعضاء الشلة
                </h2>
                <p className="mt-1 text-sm text-muted-ink">
                  {members.length > 0
                    ? `${members.length} عضو داخل ${squad.name}`
                    : joined
                      ? "كن أول واحد يظهر هنا."
                      : "الأعضاء هيظهروا هنا — انضم عشان تشوفهم."}
                </p>
              </div>
            </div>

            {members.length > 0 ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {members.map((member) => {
                  const isMe = myId !== null && member.user_id === myId;
                  const initials =
                    member.full_name
                      .trim()
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((word) => word.charAt(0))
                      .join("") || "ع";
                  return (
                    <div
                      key={member.user_id}
                      className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4"
                    >
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-forest text-sm font-black text-neon ring-1 ring-neon/20">
                        {initials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-ink">
                          {member.full_name || "عضو"}
                          {isMe ? (
                            <span className="ms-2 rounded-full bg-neon/10 px-2 py-0.5 text-[10px] font-bold text-neon">
                              أنت
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-ink">
                          {member.city ? (
                            <>
                              <MapPin className="size-3 text-neon" />
                              {member.city}
                            </>
                          ) : (
                            "عضو في الشلة"
                          )}
                        </p>
                      </div>
                      {member.role === "owner" ? (
                        <BadgeCheck className="size-4 shrink-0 text-neon" />
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        )}
      </div>
      )}
    </div>
  );
}
