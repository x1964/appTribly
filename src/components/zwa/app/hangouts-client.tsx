"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "@/lib/zwa/toast";
import {
  Briefcase,
  CalendarDays,
  Check,
  Coffee,
  Gamepad2,
  MapPin,
  Plus,
  Sparkles,
  Trophy,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/zwa/utils";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/zwa/supabase/client";
import {
  createHangout as createHangoutRemote,
  fetchHangouts,
  fetchMyHangoutIds,
  fetchProfile,
  toggleHangoutRsvp as toggleHangoutRsvpRemote,
} from "@/lib/zwa/supabase/queries";
import type { DbHangout } from "@/lib/zwa/supabase/types";

type Hangout = {
  id: string;
  title: string;
  activity: string;
  city: string;
  date: string;
  time: string;
  place: string;
  attendees: number;
  capacity: number;
  tags: string[];
  going: boolean;
};

type Suggestion = {
  title: string;
  activity: string;
  city: string;
  place: string;
  date: string;
  time: string;
  cost: string;
  description: string;
};

const activities = ["الكل", "قهوة", "بادل", "بيزنس", "جيمنج"];

const activityIcons: Record<string, LucideIcon> = {
  قهوة: Coffee,
  بادل: Trophy,
  بيزنس: Briefcase,
  جيمنج: Gamepad2,
};

const initialHangouts: Hangout[] = [
  {
    id: "h1",
    title: "قهوة وصحاب على النيل",
    activity: "قهوة",
    city: "القاهرة",
    date: "الجمعة",
    time: "8:00 م",
    place: "كافيه على الكورنيش",
    attendees: 6,
    capacity: 10,
    tags: ["قهوة", "دردشة"],
    going: false,
  },
  {
    id: "h2",
    title: "بادل جماعي للغدارة",
    activity: "بادل",
    city: "الإسكندرية",
    date: "السبت",
    time: "6:30 م",
    place: "نادي بادل قريب من المنتزه",
    attendees: 8,
    capacity: 12,
    tags: ["بادل", "رياضة"],
    going: false,
  },
  {
    id: "h3",
    title: "نتورك بيزنس خفيف",
    activity: "بيزنس",
    city: "الرياض",
    date: "الأحد",
    time: "7:00 م",
    place: "كافيه هادئ في العليا",
    attendees: 10,
    capacity: 14,
    tags: ["بيزنس", "أفكار"],
    going: false,
  },
  {
    id: "h4",
    title: "سهره جيمنج وتيمات",
    activity: "جيمنج",
    city: "دبي",
    date: "الخميس",
    time: "9:00 م",
    place: "لانج ومقاهي مفتوحة",
    attendees: 5,
    capacity: 8,
    tags: ["جيمنج", "مسابقات"],
    going: false,
  },
  {
    id: "h5",
    title: "مشوار سفر وصور",
    activity: "قهوة",
    city: "القاهرة",
    date: "الاثنين",
    time: "5:30 م",
    place: "كافيه وسط البلد",
    attendees: 4,
    capacity: 8,
    tags: ["سفر", "قهوة"],
    going: false,
  },
];

const suggestionTemplates: Suggestion[] = [
  {
    title: "قهوة ومشاوير جديدة",
    activity: "قهوة",
    city: "القاهرة",
    place: "كافيه هادئ",
    date: "الجمعة",
    time: "7:30 م",
    cost: "≈ 80 ج.م",
    description: "جلسة هادية لأصحاب القهوة والحديث قبل الويكند.",
  },
  {
    title: "بادل جماعي",
    activity: "بادل",
    city: "الإسكندرية",
    place: "نادي بادل",
    date: "السبت",
    time: "6:00 م",
    cost: "≈ 150 ج.م",
    description: "ملعب ومشروب بعد الماتش مع شلة جديدة.",
  },
  {
    title: "لقاء بيزنس",
    activity: "بيزنس",
    city: "الرياض",
    place: "كافيه مفتوح",
    date: "الأحد",
    time: "7:30 م",
    cost: "≈ 120 ج.م",
    description: "نتورك خفيف وأفكار مشاريع في أجواء مريحة.",
  },
  {
    title: "سهره جيمنج",
    activity: "جيمنج",
    city: "دبي",
    place: "لانج ومقاهي",
    date: "الخميس",
    time: "9:00 م",
    cost: "≈ 100 ج.م",
    description: "تيمات صغيرة ولعب منظم مع أصحاب نفس المستوى.",
  },
];

function formatStartsAt(startsAt: string | null) {
  if (!startsAt) return { date: "", time: "" };
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return { date: "", time: "" };
  return {
    date: new Intl.DateTimeFormat("ar-EG", { weekday: "long" }).format(date),
    time: new Intl.DateTimeFormat("ar-EG", {
      hour: "numeric",
      minute: "2-digit",
    }).format(date),
  };
}

function mapDbHangout(row: DbHangout, going: boolean): Hangout {
  const { date, time } = formatStartsAt(row.starts_at);
  return {
    id: row.id,
    title: row.title,
    activity: row.activity,
    city: row.city,
    date,
    time,
    place: row.place,
    attendees: row.attendee_count,
    capacity: row.capacity,
    tags: row.tags ?? [row.activity],
    going,
  };
}

function HangoutCard({
  hangout,
  onToggle,
}: {
  hangout: Hangout;
  onToggle: (id: string) => void;
}) {
  const Icon = activityIcons[hangout.activity] ?? CalendarDays;
  const progress = Math.min(100, Math.round((hangout.attendees / hangout.capacity) * 100));

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#0A120F]/80 p-5 transition-all duration-300 hover:-translate-y-1 hover:border-neon/40">
      <div className="flex items-start justify-between gap-4">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-forest text-neon ring-1 ring-neon/20">
          <Icon className="size-5" />
        </div>
        <span className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-xs font-bold text-muted-ink">
          {hangout.activity}
        </span>
      </div>

      <h3 className="mt-4 text-xl font-bold text-ink">{hangout.title}</h3>
      <p className="mt-2 text-sm leading-6 text-muted-ink">{hangout.tags.join(" • ")}</p>

      <div className="mt-4 space-y-2 text-sm text-muted-ink">
        <p className="flex items-center gap-2">
          <CalendarDays className="size-4 text-neon" />
          {hangout.date} • {hangout.time}
        </p>
        <p className="flex items-center gap-2">
          <MapPin className="size-4 text-neon" />
          {hangout.place} — {hangout.city}
        </p>
        <p className="flex items-center gap-2">
          <Users className="size-4 text-neon" />
          {hangout.attendees > 0
            ? `${hangout.attendees}/${hangout.capacity} داخلين`
            : `لسه محدش داخل • سعة ${hangout.capacity}`}
        </p>
      </div>

      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-neon transition-all"
          style={{ width: `${progress}%` }}
        />
      </div>

      <button
        type="button"
        onClick={() => onToggle(hangout.id)}
        className={cn(
          "mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-bold transition",
          hangout.going
            ? "border border-neon/30 bg-neon/10 text-neon hover:bg-neon/15"
            : "bg-neon text-forest shadow-[0_0_28px_rgba(204,255,0,0.16)] hover:bg-neon/90",
        )}
      >
        {hangout.going ? <Check className="size-4" /> : <Plus className="size-4" />}
        {hangout.going ? "أنت جاي" : "أنا جاي"}
      </button>
    </article>
  );
}

export function HangoutsClient() {
  const supabaseEnabled = isSupabaseConfigured();
  const [hangouts, setHangouts] = useState<Hangout[]>(() =>
    supabaseEnabled ? [] : initialHangouts,
  );
  const [loading, setLoading] = useState(supabaseEnabled);
  const [activityFilter, setActivityFilter] = useState("الكل");
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [lastSuggestionIndex, setLastSuggestionIndex] = useState(-1);
  const [addingSuggestion, setAddingSuggestion] = useState(false);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) return;

    let cancelled = false;

    async function load() {
      try {
        const [rows, myIds] = await Promise.all([
          fetchHangouts(client),
          fetchMyHangoutIds(client).catch(() => null),
        ]);
        if (cancelled) return;

        if (rows && rows.length > 0) {
          const mine = new Set(myIds ?? []);
          setHangouts(rows.map((row) => mapDbHangout(row, mine.has(row.id))));
        }
      } catch (error) {
        console.error("Failed to load hangouts", error);
        toast.error("مش قادر أجيب الخروجات", {
          description: "تأكد إن قاعدة البيانات متوصلة صح.",
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredHangouts = useMemo(
    () =>
      hangouts.filter(
        (hangout) =>
          activityFilter === "الكل" || hangout.activity === activityFilter,
      ),
    [activityFilter, hangouts],
  );

  async function toggleRsvp(id: string) {
    const hangout = hangouts.find((item) => item.id === id);
    if (!hangout) return;

    const client = getSupabaseBrowserClient();
    let going = !hangout.going;

    if (client) {
      try {
        going = await toggleHangoutRsvpRemote(id, client);
      } catch (error) {
        toast.error("مش قادر أسجل حضورك", {
          description:
            error instanceof Error ? error.message : "حاول تاني بعد شوية.",
        });
        return;
      }
    }

    const changed = going !== hangout.going;
    setHangouts((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              going,
              attendees: Math.max(
                0,
                item.attendees + (changed ? (going ? 1 : -1) : 0),
              ),
            }
          : item,
      ),
    );

    toast.success(going ? "تمام، أنت جاي" : "شيلنا اسمك من الحضور", {
      description: going
        ? `هتلاقي تفاصيل ${hangout.title} في صفحة الخروجات.`
        : `${hangout.title} لسه موجودة في القائمة.`,
    });
  }

  async function generateSuggestion() {
    setGenerating(true);

    try {
      let city = "";
      let interests: string[] = [];
      const client = getSupabaseBrowserClient();

      if (client) {
        const profile = await fetchProfile(client).catch(() => null);
        city = profile?.city ?? "";
        interests = profile?.interests ?? [];
      }

      const response = await fetch("/zwa/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city,
          interests,
          activity: activityFilter === "الكل" ? undefined : activityFilter,
        }),
      });

      if (response.ok) {
        const data = (await response.json()) as Suggestion;
        setSuggestion(data);
        setLastSuggestionIndex(-1);
        toast.success("جهز اقتراح جديد", {
          description: "شوف التفاصيل وضيفها لقائمتي لو عجبتك.",
        });
        return;
      }
    } catch {
      // fall back to local templates below
    } finally {
      setGenerating(false);
    }

    let index = Math.floor(Math.random() * suggestionTemplates.length);
    if (index === lastSuggestionIndex && suggestionTemplates.length > 1) {
      index = (index + 1) % suggestionTemplates.length;
    }
    setLastSuggestionIndex(index);
    setSuggestion(suggestionTemplates[index]);
    toast.success("جهز اقتراح جديد", {
      description: "شوف التفاصيل وضيفها لقائمتي لو عجبتك.",
    });
  }

  async function addSuggestion() {
    if (!suggestion) return;

    const client = getSupabaseBrowserClient();

    if (client) {
      setAddingSuggestion(true);
      try {
        const created = await createHangoutRemote(
          {
            title: suggestion.title,
            activity: suggestion.activity,
            city: suggestion.city,
            place: suggestion.place,
            tags: [suggestion.activity, "اقتراح ذكي"],
            costEstimate: suggestion.cost,
          },
          client,
        );
        setHangouts((current) => [mapDbHangout(created, false), ...current]);
        setSuggestion(null);
        toast.success("اتضافت اقتراحك للقائمة", {
          description: "تقدر تضغط أنا جاي لما تجهز.",
        });
      } catch (error) {
        toast.error("مش قادر أضيف الاقتراح", {
          description:
            error instanceof Error ? error.message : "حاول تاني بعد شوية.",
        });
      } finally {
        setAddingSuggestion(false);
      }
      return;
    }

    const newHangout: Hangout = {
      id: `h-${Date.now()}`,
      title: suggestion.title,
      activity: suggestion.activity,
      city: suggestion.city,
      date: suggestion.date,
      time: suggestion.time,
      place: suggestion.place,
      attendees: 3,
      capacity: 8,
      tags: [suggestion.activity, "اقتراح ذكي"],
      going: false,
    };

    setHangouts((current) => [newHangout, ...current]);
    setSuggestion(null);
    toast.success("اتضافت اقتراحك للقائمة", {
      description: "تقدر تضغط أنا جاي لما تجهز.",
    });
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div>
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-neon/20 bg-neon/[0.08] px-3.5 py-1.5 text-xs font-bold text-neon">
          <span className="size-1.5 rounded-full bg-neon" />
          الخروجات
        </p>
        <h1 className="font-display text-4xl font-bold tracking-tight text-ink md:text-5xl">
          خطط خروجة مع شلتك
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-8 text-muted-ink">
          خروجات قهوة وبادل وبيزنس وجيمنج جاهزة، وأنت بس اختار وتأكد حضورك.
        </p>
      </div>

      <div className="mt-8 overflow-hidden rounded-[2rem] border border-neon/20 bg-forest/30 p-6 backdrop-blur md:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <div className="flex items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-neon text-forest shadow-[0_0_28px_rgba(204,255,0,0.18)]">
                <Sparkles className="size-5" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold text-ink">
                  اقترح خروجة بالذكاء الاصطناعي
                </h2>
                <p className="mt-1 text-sm text-muted-ink">
                  المكان والوقت والتكلفة التقريبية حسب مدينتك واهتماماتك.
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={generateSuggestion}
            disabled={generating}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-neon px-5 text-sm font-bold text-forest shadow-[0_0_32px_rgba(204,255,0,0.18)] transition hover:bg-neon/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Sparkles className="size-4" />
            {generating ? "جاري التفكير..." : "ولّد اقتراح"}
          </button>
        </div>

        {suggestion ? (
          <div className="mt-6 rounded-3xl border border-white/10 bg-[#050A08]/80 p-5">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-bold text-neon">اقتراح جاهز</p>
                <h3 className="mt-2 text-xl font-bold text-ink">{suggestion.title}</h3>
                <p className="mt-2 text-sm text-muted-ink">{suggestion.description}</p>
                <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold text-muted-ink">
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5">
                    {suggestion.activity}
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5">
                    {suggestion.city}
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5">
                    {suggestion.date} • {suggestion.time}
                  </span>
                  <span className="rounded-full border border-neon/20 bg-neon/[0.08] px-3 py-1.5 text-neon">
                    {suggestion.cost}
                  </span>
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setSuggestion(null)}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm font-bold text-muted-ink transition hover:bg-white/[0.08] hover:text-ink"
                >
                  <X className="size-4" />
                  تخطي
                </button>
                <button
                  type="button"
                  onClick={addSuggestion}
                  disabled={addingSuggestion}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-neon px-4 text-sm font-bold text-forest transition hover:bg-neon/90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Plus className="size-4" />
                  {addingSuggestion ? "جاري الإضافة..." : "أضفها لقائمتي"}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-ink">الخروجات القادمة</h2>
          <p className="mt-2 text-sm text-muted-ink">
            {filteredHangouts.length} خروجة بعد الفلتر الحالي
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {activities.map((activity) => (
            <button
              key={activity}
              type="button"
              onClick={() => setActivityFilter(activity)}
              className={cn(
                "rounded-full border px-4 py-2 text-sm font-bold transition",
                activityFilter === activity
                  ? "border-neon bg-neon text-forest"
                  : "border-white/10 bg-white/[0.04] text-muted-ink hover:border-neon/30 hover:text-ink",
              )}
            >
              {activity}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-72 animate-pulse rounded-3xl border border-white/10 bg-white/[0.03]"
            />
          ))}
        </div>
      ) : filteredHangouts.length > 0 ? (
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {filteredHangouts.map((hangout) => (
            <HangoutCard key={hangout.id} hangout={hangout} onToggle={toggleRsvp} />
          ))}
        </div>
      ) : (
        <div className="mt-6 rounded-3xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center">
          <CalendarDays className="mx-auto size-8 text-neon" />
          <h3 className="mt-4 text-xl font-bold text-ink">مفيش خروجات دلوقتي</h3>
          <p className="mt-2 text-sm text-muted-ink">
            جرّب فلتر تاني أو اطلب اقتراح بالذكاء الاصطناعي فوق.
          </p>
        </div>
      )}
    </div>
  );
}
