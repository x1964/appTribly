"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  BadgeCheck,
  CalendarDays,
  Home,
  LogOut,
  LogIn,
  Sparkles,
  UserRound,
} from "lucide-react";
import { BrandLogo } from "@/components/zwa/brand-logo";
import { getSupabaseBrowserClient } from "@/lib/zwa/supabase/client";
import { fetchProfile, getAuthUser } from "@/lib/zwa/supabase/queries";
import { cn } from "@/lib/zwa/utils";

const navItems = [
  { href: "/zwa", label: "الرئيسية", icon: Home },
  { href: "/zwa/discover", label: "اكتشف الشلل", icon: Sparkles },
  { href: "/zwa/hangouts", label: "الخروجات", icon: CalendarDays },
  { href: "/zwa/profile", label: "ملفي", icon: UserRound },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [userName, setUserName] = useState<string | null>(null);
  const [userInitials, setUserInitials] = useState("ع");
  const [isAuthed, setIsAuthed] = useState(false);

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    const supabase = client;

    let cancelled = false;

    async function loadUser() {
      try {
        const user = await getAuthUser(supabase);
        if (!user || cancelled) {
          if (!cancelled) setIsAuthed(false);
          return;
        }

        const profile = await fetchProfile(supabase).catch(() => null);
        const name =
          profile?.full_name || user.email || user.phone || "عضو 3zwa";
        if (cancelled) return;

        setIsAuthed(true);
        setUserName(name);
        setUserInitials(
          name
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((word) => word.charAt(0))
            .join("") || "ع",
        );
      } catch {
        if (!cancelled) setIsAuthed(false);
      }
    }

    loadUser();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    const client = getSupabaseBrowserClient();
    if (client) await client.auth.signOut();
    setIsAuthed(false);
    setUserName(null);
    router.push("/zwa");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-canvas">
      <div className="flex min-h-screen">
        <aside className="hidden w-72 shrink-0 flex-col border-s border-white/10 bg-[#07110D]/70 p-5 backdrop-blur-xl lg:flex">
          <Link href="/zwa/discover" className="flex items-center" aria-label="3zwa">
            <BrandLogo imageClassName="h-9 md:h-9" />
          </Link>

          <nav className="mt-8 flex flex-col gap-1" aria-label="تنقل التطبيق">
            {navItems.map((item) => {
              const active =
                item.href === "/zwa" ? pathname === "/zwa" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-bold transition-colors",
                    active
                      ? "bg-neon/10 text-neon ring-1 ring-neon/20"
                      : "text-muted-ink hover:bg-white/5 hover:text-ink",
                  )}
                >
                  <item.icon className="size-5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-forest text-lg font-black text-neon ring-1 ring-neon/20">
                {isAuthed ? userInitials : "ز"}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">
                  {isAuthed ? (userName ?? "عضو 3zwa") : "زائر"}
                </p>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-ink">
                  {isAuthed ? (
                    <>
                      <BadgeCheck className="size-3.5 text-neon" />
                      حسابك متوثّق
                    </>
                  ) : (
                    "سجّل دخولك عشان تشارك"
                  )}
                </p>
              </div>
            </div>
            {isAuthed ? (
              <button
                type="button"
                onClick={handleLogout}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs font-bold text-muted-ink transition-colors hover:bg-white/10 hover:text-ink"
              >
                <LogOut className="size-3.5" />
                تسجيل الخروج
              </button>
            ) : (
              <Link
                href="/zwa/login"
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs font-bold text-muted-ink transition-colors hover:bg-white/10 hover:text-ink"
              >
                <LogIn className="size-3.5" />
                تسجيل الدخول
              </Link>
            )}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 border-b border-white/10 bg-[#050807]/85 backdrop-blur-xl lg:hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <Link href="/zwa/discover" aria-label="3zwa">
                <BrandLogo imageClassName="h-8 md:h-8" />
              </Link>
              <nav
                className="flex items-center gap-1 overflow-x-auto"
                aria-label="تنقل التطبيق"
              >
                {navItems.map((item) => {
                  const active =
                    item.href === "/zwa"
                      ? pathname === "/zwa"
                      : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-xs font-bold transition-colors",
                        active
                          ? "bg-neon/10 text-neon"
                          : "text-muted-ink hover:bg-white/5 hover:text-ink",
                      )}
                    >
                      <item.icon className="size-4" />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>
          </header>

          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </div>
    </div>
  );
}
