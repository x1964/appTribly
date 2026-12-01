import Link from "next/link";
import {
  Building2,
  CalendarRange,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  MessageSquareText,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { adminHref, type AdminFilters } from "@/features/admin/filters";
import { ADMIN_TABS, type AdminTab } from "@/features/admin/rules";
import type {
  AdminCompatibility,
  AdminConsole as AdminConsoleData,
} from "@/features/admin/queries";
import { AdminOverview } from "@/features/admin/components/admin-overview";
import { AdminSafetyQueue } from "@/features/admin/components/admin-safety-queue";
import { AdminMembers } from "@/features/admin/components/admin-members";
import { AdminContent } from "@/features/admin/components/admin-content";
import { AdminCommunities } from "@/features/admin/components/admin-communities";
import { AdminFeedbackInbox } from "@/features/admin/components/admin-feedback-inbox";
import { AdminWarnings } from "@/features/admin/components/admin-warnings";
import { AdminAuditTrail } from "@/features/admin/components/admin-audit-trail";
import { cn } from "@/lib/utils";

/**
 * The platform-admin console.
 *
 * Eight sections of one route: Overview, Safety, Members, Content, Communities,
 * Feedback, Warnings and Audit. The tab, the safety filter, the feedback
 * filter and the member search
 * are URL state (`features/admin/filters.ts`), so every panel is linkable and a
 * reload returns to the same place.
 *
 * The frame is a real operations console: a slim identity bar, a sticky section
 * rail on wide screens (the same links scroll horizontally on small ones), and
 * the active section in the remaining column. Nothing here decides
 * authorization. The page has already checked that the caller is a platform
 * admin, and every read and write underneath re-checks it in the database.
 */

const TAB_ICONS: Record<AdminTab, LucideIcon> = {
  overview: LayoutDashboard,
  safety: ShieldAlert,
  members: Users,
  content: FileText,
  communities: Building2,
  feedback: MessageSquareText,
  warnings: TriangleAlert,
  audit: ScrollText,
};

type AuthorizedConsole = Extract<AdminConsoleData, { status: "authorized" }>;

export function AdminConsole({
  filters,
  ...data
}: AuthorizedConsole & { filters: AdminFilters }) {
  const counts: Partial<Record<AdminTab, number | null>> = {
    safety: data.metrics.openReportCount,
    feedback: data.metrics.unreviewedFeedbackCount,
    warnings: data.metrics.unacknowledgedWarningCount,
  };

  return (
    <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="relative overflow-hidden rounded-3xl bg-slate-950 px-6 py-7 text-white shadow-[0_30px_70px_-40px_rgba(3,46,22,0.8)] sm:px-8 sm:py-9">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(50rem_30rem_at_85%_-30%,rgba(0,201,80,0.25),transparent_65%)]"
        />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-300">
              <ClipboardCheck aria-hidden="true" className="size-3.5" />
              Platform / Administration
            </p>
            <h1 className="mt-2.5 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
              Admin console
            </h1>
            <p className="mt-2.5 max-w-2xl text-sm leading-6 text-slate-300">
              Growth, safety queues, feedback and every administrative decision —
              read live from the database under your own account.
            </p>
          </div>
          <Badge tone="brand" className="bg-brand-100 text-brand-950">
            <ShieldCheck aria-hidden="true" className="size-3.5" /> Restricted access
          </Badge>
        </div>
      </header>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <AdminSectionRail filters={filters} counts={counts} />

        <div className="min-w-0 flex-1">
          {data.compatibility ? <AdminUpgradeNotice cause={data.compatibility} /> : null}

          {filters.tab === "overview" ? <AdminOverview filters={filters} {...data} /> : null}
          {filters.tab === "safety" ? <AdminSafetyQueue filters={filters} {...data} /> : null}
          {filters.tab === "members" ? <AdminMembers filters={filters} {...data} /> : null}
          {filters.tab === "content" ? <AdminContent {...data} /> : null}
          {filters.tab === "communities" ? <AdminCommunities {...data} /> : null}
          {filters.tab === "feedback" ? <AdminFeedbackInbox filters={filters} {...data} /> : null}
          {filters.tab === "warnings" ? <AdminWarnings filters={filters} {...data} /> : null}
          {filters.tab === "audit" ? <AdminAuditTrail {...data} /> : null}
        </div>
      </div>
    </div>
  );
}

/**
 * The section navigation. On wide screens it is a sticky vertical rail; below
 * `lg` the same links become a horizontally scrolling strip so the console
 * stays usable on a phone.
 */
function AdminSectionRail({
  filters,
  counts,
}: {
  filters: AdminFilters;
  counts: Partial<Record<AdminTab, number | null>>;
}) {
  const renderLink = (tab: AdminTab, label: string, className?: string) => {
    const Icon = TAB_ICONS[tab];
    const active = filters.tab === tab;
    const count = counts[tab];
    return (
      <Link
        key={tab}
        href={adminHref(filters, { tab })}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
          active
            ? "bg-slate-950 text-white shadow-sm"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
          className,
        )}
      >
        <span
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-lg transition-colors",
            active ? "bg-white/10 text-brand-300" : "bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-slate-700",
          )}
        >
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {typeof count === "number" && count > 0 ? (
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
              active ? "bg-white/15 text-white" : "bg-slate-200 text-slate-700",
            )}
          >
            {count}
          </span>
        ) : null}
      </Link>
    );
  };

  return (
    <>
      {/* Wide screens: the sticky rail. */}
      <nav
        aria-label="Admin sections"
        className="hidden w-60 shrink-0 lg:sticky lg:top-6 lg:block"
      >
        <ul className="flex flex-col gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
          {ADMIN_TABS.map((tab) => (
            <li key={tab.id}>{renderLink(tab.id, tab.label)}</li>
          ))}
          <li className="mt-1 border-t border-slate-100 pt-2">
            <Link
              href="/admin/events"
              className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
                <CalendarRange aria-hidden="true" className="size-4" />
              </span>
              <span className="min-w-0 flex-1 truncate">Events</span>
            </Link>
          </li>
        </ul>
      </nav>

      {/* Small screens: the same destinations as a scrolling strip. */}
      <nav aria-label="Admin sections" className="lg:hidden">
        <ul className="flex min-w-max items-center gap-1.5 overflow-x-auto overscroll-x-contain pb-1">
          {ADMIN_TABS.map((tab) => {
            const Icon = TAB_ICONS[tab.id];
            const active = filters.tab === tab.id;
            const count = counts[tab.id];
            return (
              <li key={tab.id}>
                <Link
                  href={adminHref(filters, { tab: tab.id })}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "inline-flex h-10 items-center gap-2 rounded-full bg-slate-950 px-4 text-sm font-medium text-white"
                      : "inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600"
                  }
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  {tab.label}
                  {typeof count === "number" && count > 0 ? (
                    <span
                      className={
                        active
                          ? "rounded-full bg-white/15 px-1.5 text-xs text-white"
                          : "rounded-full bg-slate-100 px-1.5 text-xs text-slate-600"
                      }
                    >
                      {count}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
          <li>
            <Link
              href="/admin/events"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600"
            >
              Events
            </Link>
          </li>
        </ul>
      </nav>
    </>
  );
}

/**
 * Shown when the console could not use its 0041 read models.
 *
 * The console deliberately does not hide the sections it cannot fill: it says
 * what unlocks them and keeps showing the data the deployment can actually
 * produce. The two causes are different jobs for the operator — one is "apply
 * 0041", the other is "0041 is applied and an older migration was skipped" —
 * and the copy used to conflate them.
 */
function AdminUpgradeNotice({ cause }: { cause: AdminCompatibility }) {
  if (cause === "dependency-missing") {
    return (
      <Alert tone="warning" title="This console is running in compatibility mode">
        <p>
          The database has the 0041 console functions, but it is missing an object one of them
          reads, so the richer sections are switched off. An earlier migration was skipped; the
          server log names the exact object.{" "}
          <code className="break-all font-mono text-xs">
            supabase/migrations/0043_admin_console_dependencies.sql
          </code>{" "}
          repairs the known gap. Every number still visible below is real.
        </p>
      </Alert>
    );
  }

  return (
    <Alert tone="warning" title="This console is running on the original database">
      <p>
        Apply <code className="break-all font-mono text-xs">supabase/migrations/0041_admin_console_upgrade.sql</code>{" "}
        to unlock the audit trail, member directory counts, feedback triage, report
        subjects and the 7-day overview. Every number still visible below is real;
        the rest is hidden rather than guessed.
      </p>
    </Alert>
  );
}

export function AdminUnavailable({ reason }: { reason: "not-authorized" | "unavailable" }) {
  const isDenied = reason === "not-authorized";
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <Alert
        tone={isDenied ? "warning" : "error"}
        title={isDenied ? "Admin access required" : "The admin console could not read its data"}
      >
        <p>
          {isDenied
            ? "Your account does not have platform-admin access. An existing database operator must grant it before this console can reveal any operational data."
            : "This is a deployment problem, not a permissions problem: a database read the console needs failed for a reason it could not recover from. The server log records the exact error. Check the Supabase project, then re-run the migrations the log points at."}
        </p>
      </Alert>
    </div>
  );
}
