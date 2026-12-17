"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "@/lib/zwa/toast";
import {
  BadgeCheck,
  Check,
  Lock,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/zwa/utils";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/zwa/supabase/client";
import {
  createSquad as createSquadRemote,
  fetchMembershipSquadIds,
  fetchSquads,
  joinSquad as joinSquadRemote,
  joinSquadWithPassword as joinSquadWithPasswordRemote,
} from "@/lib/zwa/supabase/queries";
import type { DbSquad } from "@/lib/zwa/supabase/types";

type Squad = {
  id: string;
  name: string;
  city: string;
  members: number;
  match: number;
  vouch: number;
  tags: string[];
  initials: string[];
  joined: boolean;
  isPrivate: boolean;
};

const cities = ["الكل", "القاهرة", "الإسكندرية", "الرياض", "دبي"];
const interests = ["الكل", "قهوة", "بادل", "بيزنس", "جيمنج", "سفر"];
const circleTagOptions = ["قهوة", "بادل", "بيزنس", "جيمنج", "سفر", "كورة", "فعاليات"];

const initialSquads: Squad[] = [
  {
    id: "s1",
    name: "شلة قهوة وصحاب",
    city: "القاهرة",
    members: 8,
    match: 96,
    vouch: 5,
    tags: ["قهوة", "كورة", "سفر"],
    initials: ["ك", "س", "ي", "م"],
    joined: false,
    isPrivate: false,
  },
  {
    id: "s2",
    name: "شلة بادل الجمعة",
    city: "الإسكندرية",
    members: 6,
    match: 94,
    vouch: 4,
    tags: ["بادل", "رياضة", "قهوة"],
    initials: ["ح", "ن", "ع", "ر"],
    joined: false,
    isPrivate: false,
  },
  {
    id: "s3",
    name: "شبكة بيزنس ومشاريع",
    city: "الرياض",
    members: 12,
    match: 91,
    vouch: 6,
    tags: ["بيزنس", "سفر", "فعاليات"],
    initials: ["س", "م", "ر", "ل"],
    joined: false,
    isPrivate: false,
  },
  {
    id: "s4",
    name: "شلة جيمنج وسهرات",
    city: "دبي",
    members: 7,
    match: 89,
    vouch: 3,
    tags: ["جيمنج", "فعاليات", "قهوة"],
    initials: ["ع", "ي", "ب", "د"],
    joined: false,
    isPrivate: false,
  },
  {
    id: "s5",
    name: "رفيقه سفريات",
    city: "القاهرة",
    members: 5,
    match: 87,
    vouch: 2,
    tags: ["سفر", "قهوة", "فعاليات"],
    initials: ["ل", "د", "ر", "ت"],
    joined: false,
    isPrivate: false,
  },
  {
    id: "s6",
    name: "شلة كورة ونادي",
    city: "الإسكندرية",
    members: 9,
    match: 84,
    vouch: 4,
    tags: ["كورة", "بادل", "رياضة"],
    initials: ["ت", "و", "ز", "ق"],
    joined: false,
    isPrivate: false,
  },
];

function initialsForName(name: string) {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4)
    .map((word) => word.charAt(0));
  return initials.length > 0 ? initials : ["ش"];
}

function mapDbSquad(row: DbSquad, joined: boolean): Squad {
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    members: row.member_count,
    match: row.match_score,
    vouch: row.vouch_count,
    tags: row.tags ?? [],
    initials: initialsForName(row.name),
    joined,
    isPrivate: row.is_private ?? false,
  };
}

function SquadCard({
  squad,
  onJoin,
}: {
  squad: Squad;
  onJoin: (id: string) => void;
}) {
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#0A120F]/80 p-5 transition-all duration-300 hover:-translate-y-1 hover:border-neon/40 hover:bg-[#0C1712]/90">
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background:
            "radial-gradient(320px circle at 50% 0%, rgba(204,255,0,0.08), transparent 70%)",
        }}
        aria-hidden
      />

      <div className="relative flex items-start justify-between gap-4">
        <div className="flex [&>*+*]:-ms-3">
          {squad.initials.map((initial, index) => (
            <span
              key={`${squad.id}-${initial}-${index}`}
              className={cn(
                "flex size-10 items-center justify-center rounded-full border text-sm font-bold",
                index === 0
                  ? "border-neon/40 bg-forest text-neon shadow-[0_0_20px_rgba(204,255,0,0.16)]"
                  : "border-white/15 bg-[#0E1A15] text-muted-ink",
              )}
            >
              {initial}
            </span>
          ))}
        </div>
        <div className="rounded-2xl border border-neon/20 bg-neon/[0.08] px-3 py-2 text-center">
          <p className="font-heading text-xl font-bold text-neon" dir="ltr">
            {squad.match}%
          </p>
          <p className="text-[10px] text-muted-ink">توافق</p>
        </div>
      </div>

      <h3 className="relative mt-4 text-xl font-bold text-ink">
        <Link
          href={`/zwa/squads/${squad.id}`}
          className="transition-colors hover:text-neon"
        >
          {squad.name}
        </Link>
      </h3>
      <p className="relative mt-2 flex items-center gap-2 text-sm text-muted-ink">
        <MapPin className="size-4 text-neon" />
        {squad.city} •{" "}
        {squad.members > 0 ? `${squad.members} أعضاء` : "لسه بتتأسس"}
      </p>

      <div className="relative mt-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-neon/20 bg-neon/[0.08] px-3 py-1 text-xs font-bold text-neon">
          <BadgeCheck className="size-3.5" />
          {squad.vouch > 0 ? `موثّق من ${squad.vouch} أصدقاء` : "شلة جديدة"}
        </span>
        {squad.isPrivate && !squad.joined ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs font-bold text-muted-ink">
            <Lock className="size-3" />
            خاصة
          </span>
        ) : null}
        {squad.tags.map((tag) => (
          <span
            key={tag}
            className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-muted-ink"
          >
            {tag}
          </span>
        ))}
      </div>

      <div className="relative mt-auto pt-5">
        <button
          type="button"
          disabled={squad.joined}
          onClick={() => onJoin(squad.id)}
          className={cn(
            "flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-bold transition",
            squad.joined
              ? "cursor-default bg-forest text-neon ring-1 ring-neon/20"
              : "bg-neon text-forest shadow-[0_0_28px_rgba(204,255,0,0.16)] hover:bg-neon/90",
          )}
        >
          {squad.joined ? (
            <Check className="size-4" />
          ) : squad.isPrivate ? (
            <Lock className="size-4" />
          ) : (
            <Users className="size-4" />
          )}
          {squad.joined
            ? "أنت داخل الشلة"
            : squad.isPrivate
              ? "ادخل بكلمة السر"
              : "انضم للشلة"}
        </button>
      </div>
    </article>
  );
}

export function DiscoverClient() {
  const supabaseEnabled = isSupabaseConfigured();
  const [squads, setSquads] = useState<Squad[]>(() =>
    supabaseEnabled ? [] : initialSquads,
  );
  const [loading, setLoading] = useState(supabaseEnabled);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const [cityFilter, setCityFilter] = useState("الكل");
  const [interestFilter, setInterestFilter] = useState("الكل");
  const [showCreate, setShowCreate] = useState(false);
  const [circleName, setCircleName] = useState("");
  const [circleCity, setCircleCity] = useState("");
  const [circleDescription, setCircleDescription] = useState("");
  const [circleTags, setCircleTags] = useState<string[]>([]);
  const [isPrivateCreate, setIsPrivateCreate] = useState(false);
  const [createPassword, setCreatePassword] = useState("");
  const [passwordSquad, setPasswordSquad] = useState<Squad | null>(null);
  const [squadPassword, setSquadPassword] = useState("");

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) return;

    let cancelled = false;

    async function load() {
      try {
        const [rows, memberIds] = await Promise.all([
          fetchSquads(client),
          fetchMembershipSquadIds(client).catch(() => null),
        ]);
        if (cancelled) return;

        if (rows && rows.length > 0) {
          const joined = new Set(memberIds ?? []);
          setSquads(rows.map((row) => mapDbSquad(row, joined.has(row.id))));
        }
      } catch (error) {
        console.error("Failed to load squads", error);
        toast.error("مش قادر أجيب الدوائر", {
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

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setShowCreate(false);
    }
    if (showCreate) {
      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }
  }, [showCreate]);

  const filteredSquads = useMemo(() => {
    const normalizedQuery = query.trim();
    return squads.filter((squad) => {
      const matchesQuery =
        !normalizedQuery ||
        squad.name.includes(normalizedQuery) ||
        squad.city.includes(normalizedQuery) ||
        squad.tags.some((tag) => tag.includes(normalizedQuery));
      const matchesCity = cityFilter === "الكل" || squad.city === cityFilter;
      const matchesInterest =
        interestFilter === "الكل" || squad.tags.includes(interestFilter);
      return matchesQuery && matchesCity && matchesInterest;
    });
  }, [cityFilter, interestFilter, query, squads]);

  async function joinSquad(id: string) {
    const squad = squads.find((item) => item.id === id);
    if (!squad || squad.joined) {
      if (squad?.joined) {
        toast.info("أنت داخل الشلة بالفعل");
      }
      return;
    }

    if (squad.isPrivate) {
      setPasswordSquad(squad);
      setSquadPassword("");
      return;
    }

    const client = getSupabaseBrowserClient();
    if (client) {
      try {
        await joinSquadRemote(id, client);
      } catch (error) {
        toast.error("مش قادر أنضم للشلة", {
          description:
            error instanceof Error ? error.message : "حاول تاني بعد شوية.",
        });
        return;
      }
    }

    setSquads((current) =>
      current.map((item) => (item.id === id ? { ...item, joined: true } : item)),
    );
    toast.success(`انضممت لـ ${squad.name}`, {
      description: `هتلاقي ${squad.members} أعضاء في ${squad.city}.`,
    });
  }

  async function submitSquadPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!passwordSquad) return;

    const client = getSupabaseBrowserClient();
    if (!client) {
      toast.error("محتاجين Supabase عشان الشللات الخاصة");
      return;
    }

    try {
      await joinSquadWithPasswordRemote(
        passwordSquad.id,
        squadPassword,
        client,
      );
      setSquads((current) =>
        current.map((item) =>
          item.id === passwordSquad.id ? { ...item, joined: true } : item,
        ),
      );
      toast.success(`انضممت لـ ${passwordSquad.name}`, {
        description: "هتلاقي الشات والخروجات مفتوحين دلوقتي.",
      });
      setPasswordSquad(null);
      setSquadPassword("");
    } catch (error) {
      toast.error("مش قادر أدخلك", {
        description:
          error instanceof Error ? error.message : "حاول تاني بعد شوية.",
      });
    }
  }

  function toggleCircleTag(tag: string) {
    setCircleTags((current) =>
      current.includes(tag)
        ? current.filter((item) => item !== tag)
        : [...current, tag],
    );
  }

  function resetCreateForm() {
    setCircleName("");
    setCircleCity("");
    setCircleDescription("");
    setCircleTags([]);
    setIsPrivateCreate(false);
    setCreatePassword("");
  }

  async function handleCreateCircle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (circleName.trim().length < 2) {
      toast.error("اسم الشلة ناقص", {
        description: "اكتب اسم واضح للدايرة.",
      });
      return;
    }
    if (!circleCity) {
      toast.error("اختار مدينة الشلة", {
        description: "محتاجين نعرف فين هتتقابلوا.",
      });
      return;
    }
    if (circleTags.length === 0) {
      toast.error("ضيف اهتمام واحد على الأقل", {
        description: "عشان المطابقة تبقى دقيقة.",
      });
      return;
    }
    if (isPrivateCreate && createPassword.trim().length < 4) {
      toast.error("الباسورد ناقص", {
        description: "كلمة السر لازم تكون 4 حروف على الأقل.",
      });
      return;
    }

    const client = getSupabaseBrowserClient();
    const name = circleName.trim();

    if (client) {
      setCreating(true);
      try {
        const created = await createSquadRemote(
          {
            name,
            city: circleCity,
            tags: circleTags,
            description: circleDescription.trim() || undefined,
            password: isPrivateCreate ? createPassword.trim() : undefined,
          },
          client,
        );
        setSquads((current) => [mapDbSquad(created, true), ...current]);
        toast.success("تم إنشاء شلتك", {
          description: "هتلاقيها فوق في الاقتراحات وابدأ تضيف أصحابك.",
        });
        resetCreateForm();
        setShowCreate(false);
      } catch (error) {
        toast.error("مش قادر أنشئ الشلة", {
          description:
            error instanceof Error ? error.message : "حاول تاني بعد شوية.",
        });
      } finally {
        setCreating(false);
      }
      return;
    }

    const newSquad: Squad = {
      id: `s-${Date.now()}`,
      name,
      city: circleCity,
      members: 1,
      match: 90,
      vouch: 0,
      tags: circleTags,
      initials: initialsForName(name),
      joined: true,
      isPrivate: isPrivateCreate,
    };

    setSquads((current) => [newSquad, ...current]);
    toast.success("تم إنشاء شلتك", {
      description: "هتلاقيها فوق في الاقتراحات وابدأ تضيف أصحابك.",
    });
    resetCreateForm();
    setShowCreate(false);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-neon/20 bg-neon/[0.08] px-3.5 py-1.5 text-xs font-bold text-neon">
            <span className="size-1.5 rounded-full bg-neon" />
            الاستكشاف
          </p>
          <h1 className="font-display text-4xl font-bold tracking-tight text-ink md:text-5xl">
            اكتشف الشلل
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-8 text-muted-ink">
            دوائر قريبة عندها نفس الاهتمامات والأجواء، مع مستوى ثقة واضح قبل ما
            تنضم.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-neon px-5 text-sm font-bold text-forest shadow-[0_0_32px_rgba(204,255,0,0.18)] transition hover:bg-neon/90"
        >
          <Plus className="size-4" />
          إنشاء شلة جديدة
        </button>
      </div>

      <div className="mt-8 rounded-3xl border border-white/10 bg-[#08120E]/80 p-4 backdrop-blur sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute start-4 top-1/2 size-4 -translate-y-1/2 text-muted-ink" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="دوّر على شلة، مدينة، أو اهتمام..."
              className="h-12 w-full rounded-2xl border border-white/10 bg-[#07110D]/80 ps-11 pe-4 text-ink outline-none transition placeholder:text-muted-ink/70 focus:border-neon/50 focus:ring-4 focus:ring-neon/10"
            />
          </label>

          <div className="flex flex-wrap gap-2">
            {cities.map((city) => (
              <button
                key={city}
                type="button"
                onClick={() => setCityFilter(city)}
                className={cn(
                  "rounded-full border px-4 py-2 text-sm font-bold transition",
                  cityFilter === city
                    ? "border-neon bg-neon text-forest"
                    : "border-white/10 bg-white/[0.04] text-muted-ink hover:border-neon/30 hover:text-ink",
                )}
              >
                {city}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-4">
          {interests.map((interest) => (
            <button
              key={interest}
              type="button"
              onClick={() => setInterestFilter(interest)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-xs font-bold transition",
                interestFilter === interest
                  ? "border-neon/50 bg-neon/10 text-neon"
                  : "border-white/10 bg-white/[0.03] text-muted-ink hover:border-neon/25 hover:text-ink",
              )}
            >
              {interest}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-10 flex items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-neon">
            <Sparkles className="size-5" />
            <h2 className="font-display text-2xl font-bold text-ink">
              مقترحات الذكاء الاصطناعي ليك
            </h2>
          </div>
          <p className="mt-2 text-sm text-muted-ink">
            {filteredSquads.length} نتيجة بعد الفلاتر الحالية
          </p>
        </div>
      </div>

      {loading ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="h-64 animate-pulse rounded-3xl border border-white/10 bg-white/[0.03]"
            />
          ))}
        </div>
      ) : filteredSquads.length > 0 ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filteredSquads.map((squad) => (
            <SquadCard key={squad.id} squad={squad} onJoin={joinSquad} />
          ))}
        </div>
      ) : (
        <div className="mt-6 rounded-3xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center">
          <Sparkles className="mx-auto size-8 text-neon" />
          <h3 className="mt-4 text-xl font-bold text-ink">مفيش نتائج دلوقتي</h3>
          <p className="mt-2 text-sm text-muted-ink">
            جرّب تغير المدينة أو الاهتمام أو ابحث بكلمة تانية.
          </p>
        </div>
      )}

      {passwordSquad ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="إغلاق"
            onClick={() => setPasswordSquad(null)}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative w-full max-w-sm rounded-[2rem] border border-white/10 bg-[#08120E] p-6 shadow-2xl shadow-black/50 backdrop-blur-xl"
          >
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-forest text-neon ring-1 ring-neon/20">
                <Lock className="size-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-ink">
                  شلة خاصة
                </h2>
                <p className="mt-0.5 text-xs text-muted-ink">
                  {passwordSquad.name} محمية بكلمة سر
                </p>
              </div>
            </div>

            <form onSubmit={submitSquadPassword} className="mt-5 space-y-4">
              <input
                type="password"
                value={squadPassword}
                onChange={(event) => setSquadPassword(event.target.value)}
                placeholder="كلمة السر"
                dir="ltr"
                autoFocus
                className="h-12 w-full rounded-2xl border border-white/10 bg-[#07110D]/80 px-4 text-start text-ink outline-none transition placeholder:text-muted-ink/70 focus:border-neon/50 focus:ring-4 focus:ring-neon/10"
              />
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setPasswordSquad(null)}
                  className="h-11 flex-1 rounded-full border border-white/10 bg-white/[0.04] text-sm font-bold text-muted-ink transition hover:bg-white/[0.08] hover:text-ink"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={!squadPassword.trim()}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-neon text-sm font-bold text-forest transition hover:bg-neon/90 disabled:opacity-60"
                >
                  <Lock className="size-4" />
                  دخول
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {showCreate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="إغلاق"
            onClick={() => setShowCreate(false)}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-circle-title"
            className="relative w-full max-w-lg rounded-[2rem] border border-white/10 bg-[#08120E] p-6 shadow-2xl shadow-black/50 backdrop-blur-xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-neon">شلة جديدة</p>
                <h2
                  id="create-circle-title"
                  className="mt-2 font-display text-2xl font-bold text-ink"
                >
                  إنشاء شلة جديدة
                </h2>
                <p className="mt-2 text-sm leading-6 text-muted-ink">
                  اختار اسم واضح ومدينة واهتمامات، وباقي الأعضاء هيلاقوك.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="flex size-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-muted-ink transition hover:bg-white/10 hover:text-ink"
                aria-label="إغلاق"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCircle} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="circle-name"
                  className="mb-2 block text-sm font-bold text-ink"
                >
                  اسم الشلة
                </label>
                <input
                  id="circle-name"
                  type="text"
                  value={circleName}
                  onChange={(event) => setCircleName(event.target.value)}
                  placeholder="مثال: شلة قهوة وصحاب"
                  className="h-12 w-full rounded-2xl border border-white/10 bg-[#07110D]/80 px-4 text-ink outline-none transition placeholder:text-muted-ink/70 focus:border-neon/50 focus:ring-4 focus:ring-neon/10"
                />
              </div>

              <div>
                <label
                  htmlFor="circle-city"
                  className="mb-2 block text-sm font-bold text-ink"
                >
                  المدينة
                </label>
                <select
                  id="circle-city"
                  value={circleCity}
                  onChange={(event) => setCircleCity(event.target.value)}
                  className="h-12 w-full appearance-none rounded-2xl border border-white/10 bg-[#07110D]/80 px-4 pe-10 text-ink outline-none transition focus:border-neon/50 focus:ring-4 focus:ring-neon/10"
                >
                  <option value="" disabled>
                    اختار مدينة الشلة
                  </option>
                  {cities.slice(1).map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="circle-description"
                  className="mb-2 block text-sm font-bold text-ink"
                >
                  وصف الشلة <span className="font-normal text-muted-ink">(اختياري)</span>
                </label>
                <textarea
                  id="circle-description"
                  value={circleDescription}
                  onChange={(event) => setCircleDescription(event.target.value)}
                  placeholder="قول للناس الشلة دي بتعمل إيه..."
                  rows={3}
                  className="w-full rounded-2xl border border-white/10 bg-[#07110D]/80 px-4 py-3 text-ink outline-none transition placeholder:text-muted-ink/70 focus:border-neon/50 focus:ring-4 focus:ring-neon/10"
                />
              </div>

              <div>
                <p className="mb-2 text-sm font-bold text-ink">الاهتمامات</p>
                <div className="flex flex-wrap gap-2">
                  {circleTagOptions.map((tag) => {
                    const selected = circleTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleCircleTag(tag)}
                        className={cn(
                          "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold transition-all",
                          selected
                            ? "border-neon bg-neon text-forest"
                            : "border-white/10 bg-white/[0.04] text-muted-ink hover:border-neon/30 hover:text-ink",
                        )}
                      >
                        {selected ? <Check className="size-4" /> : null}
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={isPrivateCreate}
                    onChange={(event) => setIsPrivateCreate(event.target.checked)}
                    className="size-4 rounded border-white/20 bg-white/5 accent-[#CCFF00]"
                  />
                  <span className="text-sm font-bold text-ink">
                    خلّي الشلة خاصة
                  </span>
                </label>
                <p className="mt-1.5 ps-7 text-xs leading-5 text-muted-ink">
                  محدش هيقدر يدخلها غير بكلمة السر اللي هتحطها.
                </p>
                {isPrivateCreate ? (
                  <div className="mt-3">
                    <label
                      htmlFor="circle-password"
                      className="mb-2 block text-sm font-bold text-ink"
                    >
                      كلمة سر الشلة
                    </label>
                    <input
                      id="circle-password"
                      type="text"
                      value={createPassword}
                      onChange={(event) => setCreatePassword(event.target.value)}
                      placeholder="4 حروف على الأقل — ابعتها للأصحاب"
                      dir="ltr"
                      className="h-11 w-full rounded-2xl border border-white/10 bg-[#07110D]/80 px-4 text-start text-ink outline-none transition placeholder:text-muted-ink/70 focus:border-neon/50 focus:ring-4 focus:ring-neon/10"
                    />
                  </div>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={creating}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-neon text-base font-bold text-forest shadow-[0_0_36px_rgba(204,255,0,0.22)] transition hover:bg-neon/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Sparkles className="size-4" />
                {creating ? "جاري النشر..." : "انشر الشلة"}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
