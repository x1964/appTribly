import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, Bell, BellOff, History, Plus, SlidersHorizontal } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { getCheckIn, getCheckIns, getReminderSettings } from "@/features/check-ins/queries";
import { CheckInCard } from "@/features/check-ins/components/check-in-card";
import { CheckInComposer } from "@/features/check-ins/components/check-in-composer";
import { ReminderSettings } from "@/features/check-ins/components/reminder-settings";
import { SetupNotice } from "@/components/shared/setup-notice";
import { EmptyState } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { parsePage } from "@/lib/utils";

type SearchParams = Promise<{ page?: string; tab?: string; edit?: string }>;

export default function CheckInsPage({ searchParams }: { searchParams: SearchParams }) {
  return <Suspense fallback={<div className="min-h-screen bg-[#f8f6f1] p-8"><div className="h-24 animate-pulse rounded-3xl bg-white/70" /></div>}><CheckInsScreen searchParams={searchParams} /></Suspense>;
}

async function CheckInsScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const viewer = await requireViewer("/check-ins");
  if (viewer.status === "setup-required") return <SetupNotice area="Check-ins" />;
  const page = parsePage(params.page);
  const favoritesOnly = params.tab === "favorites";
  const [result, settings, editing] = await Promise.all([
    getCheckIns({ page, favoritesOnly }),
    getReminderSettings(),
    params.edit ? getCheckIn(params.edit) : Promise.resolve(null),
  ]);
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const reminderEnabled = settings?.enabled ?? false;
  const tabQuery = favoritesOnly ? "tab=favorites" : "";

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#f8f6f1] text-[#242424]">
      <header className="flex min-h-[5.25rem] items-center justify-between gap-4 border-b border-[#f0efeb] bg-white px-5 py-3 sm:px-9">
        <Link href="/connections" aria-label="Back to Connections" className="inline-flex items-center gap-3 text-[23px] font-semibold tracking-[-0.03em] text-[#202020]">
          <span className="grid size-10 place-items-center rounded-[13px] bg-[#f5f6f7] text-[#535b63] transition hover:bg-[#eceef0]"><ArrowLeft className="size-5" /></span>
          <span>Check-ins</span>
        </Link>
        <nav aria-label="Check-in views" className="flex items-center gap-2 sm:gap-3">
          <a href="#reminders" className="inline-flex h-12 items-center gap-2 rounded-full border border-[#e5e5e5] bg-white px-4 text-[15px] font-medium text-[#303030] shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition hover:border-[#cfcfcf] hover:bg-[#fafafa]"><span className="text-[#151515]">{reminderEnabled ? <Bell className="size-[18px]" /> : <BellOff className="size-[18px]" />}</span><span className="hidden sm:inline">Daily reminder</span></a>
          <Link href="/check-ins" className={!favoritesOnly ? "inline-flex h-12 items-center gap-2 rounded-full border border-[#e5e5e5] bg-white px-4 text-[15px] font-medium text-[#303030] shadow-[0_1px_2px_rgba(0,0,0,0.02)]" : "inline-flex h-12 items-center gap-2 rounded-full border border-transparent px-4 text-[15px] font-medium text-[#303030] transition hover:border-[#e5e5e5] hover:bg-white"}><History className="size-[18px]" /><span className="hidden sm:inline">History</span></Link>
          <Link href="/check-ins?tab=favorites" className={favoritesOnly ? "inline-flex h-12 items-center gap-2 rounded-full border border-[#e5e5e5] bg-white px-4 text-[15px] font-medium text-[#303030] shadow-[0_1px_2px_rgba(0,0,0,0.02)]" : "inline-flex h-12 items-center gap-2 rounded-full border border-[#e5e5e5] bg-white px-4 text-[15px] font-medium text-[#303030] shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition hover:border-[#cfcfcf] hover:bg-[#fafafa]"}><SlidersHorizontal className="size-[18px]" /><span className="hidden sm:inline">Favorites</span></Link>
        </nav>
      </header>

      <main className="px-5 py-9 sm:px-9">
        <section className="w-full max-w-[418px]" aria-labelledby="history-heading">
          <h2 id="history-heading" className="sr-only">{favoritesOnly ? "Favorite Check-ins" : "Recent Check-ins"}</h2>
          {result.items.length === 0 ? <EmptyState className="bg-white" title={favoritesOnly ? "No favorite Check-ins yet" : "No Check-ins yet"} description={favoritesOnly ? "Save a Check-in to find it here later." : "Record your first activity to start your history."} /> : <div className="flex flex-col gap-5">{result.items.map((item) => <CheckInCard key={item.id} checkIn={item} />)}</div>}
          <Pagination page={page} totalPages={totalPages} hrefFor={(nextPage) => `/check-ins?${new URLSearchParams({ ...(tabQuery ? { tab: "favorites" } : {}), page: String(nextPage) }).toString()}`} />
        </section>
        <div className="mt-8 flex max-w-[418px] flex-col gap-3">
          <details id="new-check-in" open={Boolean(params.edit)} className="rounded-2xl border border-[#e7e4de] bg-white/70 p-4">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-[#303030]"><Plus className="size-4" /> {editing ? "Edit form" : "Open form"}</summary>
            <div className="mt-4"><CheckInComposer initial={editing} /></div>
          </details>
          <details id="reminders" className="rounded-2xl border border-[#e7e4de] bg-white/70 p-4">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-[#303030]"><Bell className="size-4" /> Daily reminder settings</summary>
            <div className="mt-4"><ReminderSettings initial={settings} /></div>
          </details>
        </div>
      </main>
    </div>
  );
}
