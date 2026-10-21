"use client";

import { useActionState } from "react";
import { Check, CircleAlert, ClipboardCheck, MessageSquareText, Users, UsersRound, CalendarDays } from "lucide-react";
import { issueAdminWarningAction, resolveAdminReportAction } from "@/features/admin/actions";
import type { AdminFeedback, AdminMetrics, AdminReport } from "@/features/admin/queries";
import { formatLocalDateTime } from "@/lib/datetime";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/types/domain";

const INITIAL_STATE: ActionState = { status: "idle" };

function statusTone(status: string) {
  if (status === "open") return "danger" as const;
  if (status === "reviewed") return "brand" as const;
  return "neutral" as const;
}

function StatCard({ label, value, icon: Icon, tone = "brand" }: {
  label: string;
  value: number;
  icon: typeof Users;
  tone?: "brand" | "danger" | "info";
}) {
  const colors = {
    brand: "bg-brand-50 text-brand-700",
    danger: "bg-red-50 text-red-700",
    info: "bg-sky-50 text-sky-700",
  };
  return (
    <Card>
      <CardContent className="flex items-center gap-4 pt-5">
        <span className={`grid size-11 place-items-center rounded-xl ${colors[tone]}`}>
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <div>
          <p className="text-2xl font-semibold tracking-tight text-slate-950">{value.toLocaleString()}</p>
          <p className="text-sm text-slate-600">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function ReportActions({ reportId }: { reportId: string }) {
  const [state, action] = useActionState(resolveAdminReportAction, INITIAL_STATE);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="reportId" value={reportId} />
      <SubmitButton name="status" value="reviewed" size="sm" variant="outline">
        <Check aria-hidden="true" className="size-3.5" /> Review
      </SubmitButton>
      <SubmitButton name="status" value="dismissed" size="sm" variant="ghost">
        Dismiss
      </SubmitButton>
      {state.status !== "idle" ? (
        <span className={state.status === "error" ? "text-xs text-red-700" : "text-xs text-brand-800"}>
          {state.message}
        </span>
      ) : null}
    </form>
  );
}

function WarningForm() {
  const [state, action] = useActionState(issueAdminWarningAction, INITIAL_STATE);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="text-sm font-medium text-slate-800" htmlFor="warning-username">Member username</label>
      <input id="warning-username" name="username" required autoComplete="off" placeholder="username" className="h-10 rounded-lg border border-slate-300 px-3 text-sm" />
      <label className="text-sm font-medium text-slate-800" htmlFor="warning-message">Warning</label>
      <textarea id="warning-message" name="message" required minLength={10} maxLength={500} rows={4} placeholder="Explain what needs to change and what happens next." className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      <SubmitButton variant="danger" pendingLabel="Sending…">Send member warning</SubmitButton>
      {state.status !== "idle" ? <p role="status" className={state.status === "error" ? "text-sm text-red-700" : "text-sm text-brand-800"}>{state.message}</p> : null}
    </form>
  );
}

export function AdminConsole({ metrics, reports, feedback }: {
  metrics: AdminMetrics;
  reports: AdminReport[];
  feedback: AdminFeedback[];
}) {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="rounded-2xl bg-slate-950 px-5 py-6 text-white sm:px-7 sm:py-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-brand-200">
              <ClipboardCheck aria-hidden="true" className="size-4" /> Platform administration
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Admin console</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              Review safety work and product feedback with live, database-authorized data.
            </p>
          </div>
          <Badge tone="brand" className="bg-brand-100 text-brand-950">Restricted access</Badge>
        </div>
      </header>

      <section aria-label="Platform overview" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Members" value={metrics.memberCount} icon={Users} />
        <StatCard label="Communities" value={metrics.communityCount} icon={UsersRound} />
        <StatCard label="Scheduled events" value={metrics.scheduledEventCount} icon={CalendarDays} tone="info" />
        <StatCard label="Open reports" value={metrics.openReportCount} icon={CircleAlert} tone="danger" />
        <StatCard label="Feedback notes" value={metrics.feedbackCount} icon={MessageSquareText} tone="info" />
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(20rem,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Safety queue</CardTitle>
            <p className="text-sm text-slate-600">Open items appear first. Resolving a report records its review time.</p>
          </CardHeader>
          <CardContent>
            {reports.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-600">No reports have been submitted.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {reports.map((report) => (
                  <li key={report.id} className="flex flex-col gap-3 py-4 first:pt-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-slate-900">{report.reason.replaceAll("_", " ")}</p>
                        <p className="mt-0.5 text-sm text-slate-600">
                          @{report.reporterUsername} reported a {report.subjectType} · {formatLocalDateTime(report.createdAt, "en-US")}
                        </p>
                      </div>
                      <Badge tone={statusTone(report.status)}>{report.status}</Badge>
                    </div>
                    {report.details ? <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{report.details}</p> : null}
                    {report.status === "open" ? <ReportActions reportId={report.id} /> : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Latest feedback</CardTitle>
            <p className="text-sm text-slate-600">Private notes members have sent to the product team.</p>
          </CardHeader>
          <CardContent>
            {feedback.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-600">No feedback yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {feedback.map((item) => (
                  <li key={item.id} className="py-4 first:pt-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm font-medium text-slate-900">{item.authorDisplayName}</p>
                      <time className="shrink-0 text-xs text-slate-500">{formatLocalDateTime(item.createdAt, "en-US")}</time>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Member warning</CardTitle>
          <p className="text-sm text-slate-600">Sends a visible, recorded warning to one member. Use clear, specific language.</p>
        </CardHeader>
        <CardContent className="max-w-xl"><WarningForm /></CardContent>
      </Card>
    </div>
  );
}

export function AdminUnavailable({ reason }: { reason: "not-authorized" | "unavailable" }) {
  const isDenied = reason === "not-authorized";
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <Alert tone={isDenied ? "warning" : "error"} title={isDenied ? "Admin access required" : "Admin console is not ready"}>
        <p>
          {isDenied
            ? "Your account does not have platform-admin access. An existing database operator must grant it before this console can reveal any operational data."
            : "This deployment does not have the admin-console database migration yet. Apply supabase/migrations/0026_platform_admin_console.sql, then grant access to the intended operator."}
        </p>
      </Alert>
    </div>
  );
}
