"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  CalendarDays,
  Check,
  LogIn,
  MapPin,
  Pencil,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { toast } from "@/lib/zwa/toast";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/zwa/supabase/client";
import {
  fetchHangouts,
  fetchMembershipSquadIds,
  fetchMyHangoutIds,
  fetchProfile,
  fetchSquads,
  updateProfile,
} from "@/lib/zwa/supabase/queries";
import type { DbHangout, DbProfile, DbSquad } from "@/lib/zwa/supabase/types";
import { cn } from "@/lib/zwa/utils";

type Circle = {
  id: string;
  name: string;
  city: string;
  members: number;
  tags: string[];
};

type Upcoming = {
  id: string;
  title: string;
  date: string;
  place: string;
};

const profileCities = ["القاهرة", "الإسكندرية", "الرياض", "دبي"];
const profileInterests = ["قهوة", "بادل", "بيزنس", "جيمنج", "سفر"];

const demoProfile: DbProfile = {
  id: "demo",
  full_name: "أحمد محمد",
  city: "القاهرة",
  interests: ["قهوة", "بادل", "بيزنس", "سفر"],
  contact: "demo@3zwa.app",
  created_at: new Date().toISOString(),
};

const demoCircles: Circle[] = [
  {
    id: "s1",
    name: "شلة قهوة وصحاب",
    city: "القاهرة",
    members: 8,
    tags: ["قهوة", "كورة"],
  },
  {
    id: "s3",
    name: "شبكة بيزنس ومشاريع",
    city: "الرياض",
    members: 12,
    tags: ["بيزنس", "فعاليات"],
  },
  {
    id: "s5",
    name: "رفيقه سفريات",
    city: "القاهرة",
    members: 5,
    tags: ["سفر", "قهوة"],
  },
];

const demoUpcoming: Upcoming[] = [
  {
    id: "h1",
    title: "قهوة وصحاب على النيل",
    date: "الجمعة • 8:00 م",
    place: "كافيه على الكورنيش",
  },
  {
    id: "h2",
    title: "بادل جماعي للغدارة",
    date: "السبت • 6:30 م",
    place: "نادي بادل قريب من المنتزه",
  },
];

function formatHangoutDate(row: DbHangout) {
  if (!row.starts_at) return "قريباً";
  const date = new Date(row.starts_at);
  if (Number.isNaN(date.getTime())) return "قريباً";
  const day = new Intl.DateTimeFormat("ar-EG", { weekday: "long" }).format(date);
  const time = new Intl.DateTimeFormat("ar-EG", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
  return `${day} • ${time}`;
}

function mapCircle(row: DbSquad): Circle {
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    members: row.member_count,
    tags: row.tags ?? [],
  };
}

export function ProfileClient() {
  const supabaseEnabled = isSupabaseConfigured();
  const [loading, setLoading] = useState(supabaseEnabled);
  const [authed, setAuthed] = useState(false);
  const [profile, setProfile] = useState<DbProfile | null>(() =>
    supabaseEnabled ? null : demoProfile,
  );
  const [circles, setCircles] = useState<Circle[]>(() =>
    supabaseEnabled ? [] : demoCircles,
  );
  const [upcoming, setUpcoming] = useState<Upcoming[]>(() =>
    supabaseEnabled ? [] : demoUpcoming,
  );
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editInterests, setEditInterests] = useState<string[]>([]);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) return;

    let cancelled = false;

    async function load() {
      try {
        const me = await fetchProfile(client);
        if (cancelled) return;

        if (!me) {
          setAuthed(false);
          setProfile(null);
          setCircles([]);
          setUpcoming([]);
          return;
        }

        setAuthed(true);
        setProfile(me);

        const [squads, memberIds, hangouts, myHangoutIds] = await Promise.all([
          fetchSquads(client),
          fetchMembershipSquadIds(client),
          fetchHangouts(client),
          fetchMyHangoutIds(client),
        ]);
        if (cancelled) return;

        const joined = new Set(memberIds ?? []);
        setCircles(
          (squads ?? [])
            .filter((row) => joined.has(row.id))
            .map(mapCircle),
        );

        const mine = new Set(myHangoutIds ?? []);
        setUpcoming(
          (hangouts ?? [])
            .filter((row) => mine.has(row.id))
            .map((row) => ({
              id: row.id,
              title: row.title,
              date: formatHangoutDate(row),
              place: row.place,
            })),
        );
      } catch (error) {
        console.error("Failed to load profile", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  function startEditing() {
    setEditName(currentProfile.full_name || "");
    setEditCity(currentProfile.city || "");
    setEditInterests(currentProfile.interests ?? []);
    setEditing(true);
  }

  function toggleEditInterest(interest: string) {
    setEditInterests((current) =>
      current.includes(interest)
        ? current.filter((item) => item !== interest)
        : [...current, interest],
    );
  }

  async function saveProfile() {
    const client = getSupabaseBrowserClient();
    if (!client) return;

    if (editName.trim().length < 3) {
      toast.error("الاسم ناقص", { description: "اكتب اسمك بالكامل." });
      return;
    }
    if (!editCity) {
      toast.error("اختار مدينتك");
      return;
    }

    setSavingProfile(true);
    try {
      await updateProfile(
        {
          fullName: editName.trim(),
          city: editCity,
          interests: editInterests,
        },
        client,
      );
      setProfile((current) =>
        current
          ? {
              ...current,
              full_name: editName.trim(),
              city: editCity,
              interests: editInterests,
            }
          : current,
      );
      setEditing(false);
      toast.success("تم تحديث ملفك", {
        description: "البيانات الجديدة هتظهر في مطابقتك مع الشلل.",
      });
    } catch (error) {
      toast.error("مش قادر أحدّث ملفك", {
        description:
          error instanceof Error ? error.message : "حاول تاني بعد شوية.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="h-80 animate-pulse rounded-[2rem] border border-white/10 bg-white/[0.03]" />
          <div className="space-y-6">
            <div className="h-56 animate-pulse rounded-[2rem] border border-white/10 bg-white/[0.03]" />
            <div className="h-56 animate-pulse rounded-[2rem] border border-white/10 bg-white/[0.03]" />
          </div>
        </div>
      </div>
    );
  }

  if (supabaseEnabled && (!authed || !profile)) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <div className="mx-auto max-w-lg rounded-[2rem] border border-white/10 bg-[#08120E]/85 p-8 text-center backdrop-blur">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-forest text-neon ring-1 ring-neon/20">
            <LogIn className="size-6" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-ink">
            سجّل دخولك الأول
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-ink">
            محتاجين نعرف مين إنت عشان نعرض ملفك ودوائرك وخروجاتك.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/zwa/login"
              className="inline-flex h-11 items-center justify-center rounded-full bg-neon px-5 text-sm font-bold text-forest transition hover:bg-neon/90"
            >
              تسجيل الدخول
            </Link>
            <Link
              href="/zwa/register"
              className="inline-flex h-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] px-5 text-sm font-bold text-ink transition hover:bg-white/[0.08]"
            >
              إنشاء حساب
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const currentProfile = profile ?? demoProfile;
  const displayName = currentProfile.full_name || "عضو 3zwa";
  const initials = displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("");
  const memberSince = currentProfile.created_at
    ? new Intl.DateTimeFormat("ar-EG", { month: "long", year: "numeric" }).format(
        new Date(currentProfile.created_at),
      )
    : "";
  const interests = currentProfile.interests ?? [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-[2rem] border border-white/10 bg-[#08120E]/85 p-6 backdrop-blur md:p-8">
          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            <span className="flex size-20 items-center justify-center rounded-[1.75rem] bg-forest text-3xl font-black text-neon ring-1 ring-neon/20">
              {initials || "ع"}
            </span>
            <div>
              <p className="text-xs font-bold text-neon">ملفك</p>
              <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-ink">
                {displayName}
              </h1>
              <p className="mt-1 text-sm text-muted-ink">
                عضو من {memberSince}
                {currentProfile.city ? ` • ${currentProfile.city}` : ""}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <p className="text-xs text-muted-ink">دوائر منضم</p>
              <p className="mt-2 font-heading text-2xl font-bold text-neon" dir="ltr">
                {circles.length}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <p className="text-xs text-muted-ink">خروجات قادمة</p>
              <p className="mt-2 font-heading text-2xl font-bold text-neon" dir="ltr">
                {upcoming.length}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <p className="text-xs text-muted-ink">اهتمامات</p>
              <p className="mt-2 font-heading text-2xl font-bold text-neon" dir="ltr">
                {interests.length}
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-neon/20 bg-neon/[0.08] p-4">
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-forest text-neon ring-1 ring-neon/20">
                <ShieldCheck className="size-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-ink">
                  {circles.length > 0
                    ? `عضو في ${circles.length} ${circles.length === 1 ? "شلة" : "شلات"}`
                    : "ضيف جديد"}
                </p>
                <p className="mt-1 text-xs text-muted-ink">
                  {circles.length > 0
                    ? "دوائرك بتظهر بثقة أعلى للناس."
                    : "انضم لشلة عشان نوثّق حسابك."}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/zwa/discover"
              className="inline-flex h-11 items-center justify-center rounded-full bg-neon px-5 text-sm font-bold text-forest transition hover:bg-neon/90"
            >
              استكشف شلل جديدة
            </Link>
            <Link
              href="/zwa/hangouts"
              className="inline-flex h-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] px-5 text-sm font-bold text-ink transition hover:bg-white/[0.08]"
            >
              شوف الخروجات
            </Link>
            {supabaseEnabled ? (
              <button
                type="button"
                onClick={() => (editing ? setEditing(false) : startEditing())}
                className={cn(
                  "inline-flex h-11 items-center justify-center gap-2 rounded-full border px-5 text-sm font-bold transition",
                  editing
                    ? "border-neon/40 bg-neon/10 text-neon"
                    : "border-white/10 bg-white/[0.04] text-muted-ink hover:border-neon/30 hover:text-ink",
                )}
              >
                {editing ? <X className="size-4" /> : <Pencil className="size-4" />}
                {editing ? "إلغاء" : "عدّل ملفك"}
              </button>
            ) : null}
          </div>

          {editing ? (
            <div className="mt-6 space-y-4 rounded-2xl border border-neon/20 bg-neon/[0.04] p-4">
              <div>
                <label className="mb-2 block text-sm font-bold text-ink">
                  الاسم بالكامل
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  className="h-11 w-full rounded-2xl border border-white/10 bg-[#07110D]/80 px-4 text-ink outline-none transition focus:border-neon/50 focus:ring-4 focus:ring-neon/10"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-bold text-ink">
                  المدينة
                </label>
                <select
                  value={editCity}
                  onChange={(event) => setEditCity(event.target.value)}
                  className="h-11 w-full appearance-none rounded-2xl border border-white/10 bg-[#07110D]/80 px-4 text-ink outline-none transition focus:border-neon/50"
                >
                  <option value="" disabled>
                    اختار مدينتك
                  </option>
                  {profileCities.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <p className="mb-2 text-sm font-bold text-ink">الاهتمامات</p>
                <div className="flex flex-wrap gap-2">
                  {profileInterests.map((interest) => {
                    const selected = editInterests.includes(interest);
                    return (
                      <button
                        key={interest}
                        type="button"
                        onClick={() => toggleEditInterest(interest)}
                        className={cn(
                          "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all",
                          selected
                            ? "border-neon bg-neon text-forest"
                            : "border-white/10 bg-white/[0.04] text-muted-ink hover:border-neon/30 hover:text-ink",
                        )}
                      >
                        {selected ? <Check className="size-3.5" /> : null}
                        {interest}
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={saveProfile}
                disabled={savingProfile}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-neon text-sm font-bold text-forest transition hover:bg-neon/90 disabled:opacity-60"
              >
                {savingProfile ? "جاري الحفظ..." : "حفظ التعديلات"}
              </button>
            </div>
          ) : null}
        </div>

        <div className="space-y-6">
          <div className="rounded-[2rem] border border-white/10 bg-[#08120E]/85 p-6 backdrop-blur md:p-7">
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-forest text-neon ring-1 ring-neon/20">
                <Sparkles className="size-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-ink">
                  الاهتمامات
                </h2>
                <p className="mt-1 text-sm text-muted-ink">
                  دي اللي بنستخدمها عشان نطابقك مع الشلل.
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {interests.length > 0 ? (
                interests.map((interest) => (
                  <span
                    key={interest}
                    className="rounded-full border border-neon/20 bg-neon/[0.08] px-4 py-2 text-sm font-bold text-neon"
                  >
                    {interest}
                  </span>
                ))
              ) : (
                <p className="text-sm text-muted-ink">
                  لسه محددتش اهتمامات — عدّلها من صفحة التسجيل.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-[2rem] border border-white/10 bg-[#08120E]/85 p-6 backdrop-blur md:p-7">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex size-11 items-center justify-center rounded-2xl bg-forest text-neon ring-1 ring-neon/20">
                  <Users className="size-5" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-ink">
                    الدوائر اللي فيها
                  </h2>
                  <p className="mt-1 text-sm text-muted-ink">
                    شلاتك الحالية على 3zwa.
                  </p>
                </div>
              </div>
              <BadgeCheck className="size-5 text-neon" />
            </div>

            <div className="mt-5 space-y-3">
              {circles.length > 0 ? (
                circles.map((circle) => (
                  <div
                    key={circle.id}
                    className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <h3 className="font-bold text-ink">{circle.name}</h3>
                      <p className="mt-1 flex items-center gap-2 text-sm text-muted-ink">
                        <MapPin className="size-4 text-neon" />
                        {circle.city} • {circle.members} أعضاء
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {circle.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-muted-ink"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                    <Link
                      href={`/zwa/squads/${circle.id}`}
                      className="inline-flex h-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm font-bold text-ink transition hover:border-neon/30 hover:text-neon"
                    >
                      فتح الشلة
                    </Link>
                  </div>
                ))
              ) : (
                <p className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] p-6 text-center text-sm text-muted-ink">
                  لسه مش عضو في أي شلة — اكتشف شلل قريبة منك.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-[2rem] border border-white/10 bg-[#08120E]/85 p-6 backdrop-blur md:p-7">
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-forest text-neon ring-1 ring-neon/20">
                <CalendarDays className="size-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-ink">
                  الخروجات الجاية
                </h2>
                <p className="mt-1 text-sm text-muted-ink">
                  اللي إنت مسجل فيها حالياً.
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              {upcoming.length > 0 ? (
                upcoming.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-white/10 bg-white/[0.04] p-4"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-bold text-ink">{item.title}</h3>
                        <p className="mt-1 text-sm text-muted-ink">{item.place}</p>
                      </div>
                      <span className="rounded-full bg-neon/10 px-3 py-1 text-xs font-bold text-neon">
                        جاي
                      </span>
                    </div>
                    <p className="mt-3 flex items-center gap-2 text-sm text-muted-ink">
                      <CalendarDays className="size-4 text-neon" />
                      {item.date}
                    </p>
                  </div>
                ))
              ) : (
                <p className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] p-6 text-center text-sm text-muted-ink">
                  مفيش خروجات مسجل فيها — شوف الخطط الجاية.
                </p>
              )}
            </div>

            <Link
              href="/zwa/hangouts"
              className="mt-5 inline-flex h-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm font-bold text-ink transition hover:border-neon/30 hover:text-neon"
            >
              كل الخروجات
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
