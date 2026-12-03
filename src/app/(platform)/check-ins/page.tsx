import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, BellRing, History, LayoutGrid, Star } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import {
  getCheckIn,
  getCheckInBoard,
  getCheckIns,
  getReminderSettings,
} from "@/features/check-ins/queries";
import { CheckInBoard } from "@/features/check-ins/components/check-in-board";
import { CheckInCard } from "@/features/check-ins/components/check-in-card";
import { CheckInComposerDialog } from "@/features/check-ins/components/check-in-composer-dialog";
import { CheckInTimezoneSync } from "@/features/check-ins/components/check-in-timezone-sync";
import { CheckInFavorites } from "@/features/check-ins/components/check-in-favorites";
import { ReminderDialog } from "@/features/check-ins/components/reminder-dialog";
import type { CheckInComposerInitial } from "@/features/check-ins/components/check-in-composer";
import { SetupNotice } from "@/components/shared/setup-notice";
import { EmptyState } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { cn, parsePage } from "@/lib/utils";

type SearchParams = Promise<{
  view?: string;
  tab?: string;
  page?: string;
  person?: string;
  compose?: string;
  edit?: string;
  reminders?: string;
}>;

type CheckInView = "board" | "history" | "favorites";

function parseView(view: string | undefined, tab: string | undefined): CheckInView {
  // `?tab=favorites` was the pre-board favorites address; keep it working.
  if (view === "history" || view === "favorites") return view;
  if (tab === "favorites") return "favorites";
  return "board";
}

export default function CheckInsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
          <div className="h-16 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="mt-5 h-72 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="mt-4 h-72 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <CheckInsScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function CheckInsScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const viewer = await requireViewer("/check-ins");
  if (viewer.status === "setup-required") return <SetupNotice area="Check-ins" />;

  const view = parseView(params.view, params.tab);
  const page = parsePage(params.page);

  const [people, settings, history, savedCheckIns, editing] = await Promise.all([
    getCheckInBoard(),
    getReminderSettings(),
    view === "history" ? getCheckIns({ page }) : Promise.resolve(null),
    view === "favorites" ? getCheckIns({ page: 1, favoritesOnly: true }) : Promise.resolve(null),
    params.edit ? getCheckIn(params.edit) : Promise.resolve(null),
  ]);

  const reminderEnabled = settings?.enabled ?? false;
  const composeOpen = params.compose === "1" || Boolean(params.edit);
  const remindersOpen = params.reminders === "1";

  // The URL the dialogs return to: same view, same page, no dialog params.
  const viewQuery = new URLSearchParams();
  if (view !== "board") viewQuery.set("view", view);
  if (view === "history" && page > 1) viewQuery.set("page", String(page));
  if (params.person) viewQuery.set("person", params.person);
  const viewHref = `/check-ins${viewQuery.size ? `?${viewQuery.toString()}` : ""}`;

  const editingInitial: CheckInComposerInitial | null = editing
    ? {
        id: editing.id,
        checkInDate: editing.checkInDate,
        note: editing.note,
        visibility: editing.visibility,
        items: editing.items.map((item) => ({ title: item.title, emoji: item.emoji })),
      }
    : null;

  const totalPages = history ? Math.max(1, Math.ceil(history.total / history.pageSize)) : 1;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pb-10 pt-5 sm:px-6 sm:pt-7">
      <CheckInTimezoneSync />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/connections"
            aria-label="Back to Connections"
            className="grid size-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-xs transition hover:border-slate-300 hover:text-slate-900"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950">Check-ins</h1>
            <p className="text-sm text-slate-500">Everyone&apos;s day, side by side.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={remindersOpen ? viewHref : `${viewHref}${viewHref.includes("?") ? "&" : "?"}reminders=1`}
            aria-current={remindersOpen ? "true" : undefined}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium shadow-xs transition",
              reminderEnabled
                ? "border-brand-300 bg-brand-50 text-brand-800 hover:bg-brand-100"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50",
            )}
          >
            <BellRing aria-hidden="true" className="size-4" />
            <span className="hidden sm:inline">{reminderEnabled ? "Reminders on" : "Daily reminder"}</span>
          </Link>
          <nav aria-label="Check-in views" className="inline-flex rounded-full border border-slate-200 bg-white p-1 shadow-xs">
            {(
              [
                { id: "board", label: "Board", icon: LayoutGrid, href: view === "board" ? null : "/check-ins" },
                { id: "history", label: "History", icon: History, href: "/check-ins?view=history" },
                { id: "favorites", label: "Favorites", icon: Star, href: "/check-ins?view=favorites" },
              ] as const
            ).map((tab) => (
              <Link
                key={tab.id}
                href={tab.href ?? viewHref}
                aria-current={view === tab.id ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition",
                  view === tab.id ? "bg-slate-950 text-white" : "text-slate-600 hover:bg-slate-100",
                )}
              >
                <tab.icon className="size-3.5" />
                <span className="hidden sm:inline">{tab.label}</span>
              </Link>
            ))}
          </nav>
        </div>
      </header>

      {view === "board" ? (
        people.length === 0 ? (
          <EmptyState
            title="Your board is empty"
            description="Check-ins appear here once your profile is ready. Add friends from Connections to see their days too."
            action={
              <Link
                href="/check-ins?compose=1"
                className="inline-flex h-10 items-center rounded-xl bg-brand-400 px-4 text-sm font-semibold text-brand-950 shadow-sm transition hover:bg-brand-300"
              >
                Check in today
              </Link>
            }
          />
        ) : (
          <section aria-label="Today's Check-ins">
            {people.length === 1 ? (
              <p className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500">
                You&apos;re the only one on the board so far.{" "}
                <Link href="/connections" className="font-medium text-brand-700 hover:underline">
                  Add friends
                </Link>{" "}
                to see their Check-ins here.
              </p>
            ) : null}
            <CheckInBoard
              people={people}
              composeHref="/check-ins?compose=1"
              focusPersonId={params.person ?? null}
            />
          </section>
        )
      ) : null}

      {view === "history" && history ? (
        <section aria-labelledby="history-heading" className="flex flex-col gap-4">
          <h2 id="history-heading" className="text-lg font-semibold tracking-tight text-slate-950">
            History
          </h2>
          {history.items.length === 0 ? (
            <EmptyState
              title="No Check-ins yet"
              description="Your Check-ins — and your friends' on days you both checked in — collect here."
            />
          ) : (
            <div className="flex flex-col gap-4">
              {history.items.map((item) => (
                <CheckInCard key={item.id} checkIn={item} />
              ))}
            </div>
          )}
          <Pagination
            page={page}
            totalPages={totalPages}
            hrefFor={(nextPage) =>
              `/check-ins?${new URLSearchParams({ view: "history", page: String(nextPage) }).toString()}`
            }
          />
        </section>
      ) : null}

      {view === "favorites" ? (
        <section aria-labelledby="favorites-heading" className="flex flex-col gap-4">
          <h2 id="favorites-heading" className="text-lg font-semibold tracking-tight text-slate-950">
            Favorite friends
          </h2>
          <CheckInFavorites
            people={people}
            boardHref="/check-ins?view=board"
            savedCheckIns={savedCheckIns?.items ?? []}
          />
        </section>
      ) : null}

      <CheckInComposerDialog
        open={composeOpen}
        initial={editingInitial}
        title={editing ? "Edit Check-in" : "New Check-in"}
        returnTo={viewHref}
      />
      <ReminderDialog open={remindersOpen} initial={settings} returnTo={viewHref} />
    </div>
  );
}
