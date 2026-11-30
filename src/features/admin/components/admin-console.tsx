import Link from "next/link";
import {
  ClipboardCheck,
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
import { AdminFeedbackInbox } from "@/features/admin/components/admin-feedback-inbox";
import { AdminWarnings } from "@/features/admin/components/admin-warnings";
import { AdminAuditTrail } from "@/features/admin/components/admin-audit-trail";

/**
 * The platform-admin console.
 *
 * Six sections of one route: Overview, Safety, Members, Feedback, Warnings and
 * Audit. The tab, the safety filter, the feedback filter and the member search
 * are URL state (`features/admin/filters.ts`), so every panel is linkable and a
 * reload returns to the same place.
 *
 * Nothing here decides authorization. The page has already checked that the
 * caller is a platform admin, and every read and write underneath re-checks it
 * in the database.
 */

const TAB_ICONS: Record<AdminTab, LucideIcon> = {
  overview: LayoutDashboard,
  safety: ShieldAlert,
  members: Users,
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
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8">
      <header className="rounded-2xl bg-slate-950 px-5 py-6 text-white sm:px-7 sm:py-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-brand-200">
              <ClipboardCheck aria-hidden="true" className="size-4" /> Platform administration
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Admin console
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              Member growth, the safety queue, product feedback and every
              administrative decision, read from the database with your own
              account.
            </p>
          </div>
          <Badge tone="brand" className="bg-brand-100 text-brand-950">
            <ShieldCheck aria-hidden="true" className="size-3.5" /> Restricted access
          </Badge>
        </div>
      </header>

      <nav aria-label="Admin sections" className="-mx-1 overflow-x-auto overscroll-x-contain">
        <ul className="flex min-w-max items-center gap-1 px-1">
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
                      ? "inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-3.5 text-sm font-medium text-white"
                      : "inline-flex h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                  }
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  {tab.label}
                  {typeof count === "number" && count > 0 ? (
                    <span
                      className={
                        active
                          ? "rounded-full bg-white/15 px-1.5 text-xs text-white"
                          : "rounded-full bg-slate-200 px-1.5 text-xs text-slate-700"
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
              className="inline-flex h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              Events
            </Link>
          </li>
        </ul>
      </nav>

      {data.compatibility ? <AdminUpgradeNotice cause={data.compatibility} /> : null}

      {filters.tab === "overview" ? <AdminOverview filters={filters} {...data} /> : null}
      {filters.tab === "safety" ? <AdminSafetyQueue filters={filters} {...data} /> : null}
      {filters.tab === "members" ? <AdminMembers filters={filters} {...data} /> : null}
      {filters.tab === "feedback" ? <AdminFeedbackInbox filters={filters} {...data} /> : null}
      {filters.tab === "warnings" ? <AdminWarnings filters={filters} {...data} /> : null}
      {filters.tab === "audit" ? <AdminAuditTrail {...data} /> : null}
    </div>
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
