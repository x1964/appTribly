import Link from "next/link";
import {
  ArrowRight,
  Ban,
  CalendarDays,
  CircleAlert,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { adminHref, type AdminFilters } from "@/features/admin/filters";
import { adminNeedsAttention, openReportAgeLabel } from "@/features/admin/rules";
import { formatLocalDateTime } from "@/lib/datetime";
import { profileLocation } from "@/lib/location";
import { profileHref } from "@/lib/username";
import type { AdminAnalytics, AdminConsole } from "@/features/admin/queries";

type AdminData = Extract<AdminConsole, { status: "authorized" }>;

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "brand",
}: {
  label: string;
  value: number | null;
  hint?: string;
  icon: LucideIcon;
  tone?: "brand" | "danger" | "info" | "warning";
}) {
  const tones = {
    brand: "bg-brand-50 text-brand-700 ring-brand-100",
    danger: "bg-red-50 text-red-700 ring-red-100",
    info: "bg-sky-50 text-sky-700 ring-sky-100",
    warning: "bg-amber-50 text-amber-700 ring-amber-100",
  };

  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardContent className="flex items-start gap-4 pt-5">
        <span
          className={`grid size-11 shrink-0 place-items-center rounded-2xl ring-1 ${tones[tone]}`}
        >
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            {label}
          </p>
          <p className="mt-1 text-3xl font-semibold leading-none tracking-tight text-slate-950 tabular-nums">
            {value === null ? "—" : value.toLocaleString()}
          </p>
          {hint ? <p className="mt-1.5 text-xs text-slate-500">{hint}</p> : null}
        </div>
      </CardContent>
    </Card>
  );
}

export function AdminOverview({
  filters,
  metrics,
  reports,
  members,
  feedback,
  compatibility,
  controls,
}: AdminData & { filters: AdminFilters }) {
  // Any compatibility mode means the 0041 overview numbers are missing; the
  // cause is explained once by the banner above, not repeated in every card.
  const limited = compatibility !== null;
  const needsAttention = adminNeedsAttention(metrics);
  const oldest = openReportAgeLabel(metrics.oldestOpenReportAt);
  const openReports = reports.filter((report) => report.status === "open").slice(0, 4);

  return (
    <div className="flex flex-col gap-5">
      <section aria-label="Platform overview" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {limited ? (
          <StatCard label="Members" value={metrics.memberCount} icon={Users} />
        ) : (
          <StatCard
            label="Members"
            value={metrics.memberCount}
            hint={
              metrics.newMembers7d === null
                ? undefined
                : `+${metrics.newMembers7d.toLocaleString()} in the last 7 days`
            }
            icon={Users}
          />
        )}
        <StatCard label="Communities" value={metrics.communityCount} icon={UsersRound} />
        {metrics.upcomingEventCount === null ? (
          <StatCard
            label="Scheduled events"
            value={metrics.scheduledEventCount}
            hint="Includes sessions that have already run"
            icon={CalendarDays}
            tone="info"
          />
        ) : (
          <StatCard
            label="Upcoming events"
            value={metrics.upcomingEventCount}
            hint={
              metrics.upcomingEvents7d === null
                ? undefined
                : `${metrics.upcomingEvents7d.toLocaleString()} in the next 7 days`
            }
            icon={CalendarDays}
            tone="info"
          />
        )}
        <StatCard
          label="Posts · 7 days"
          value={metrics.posts7d}
          icon={Sparkles}
          tone="info"
        />
        <StatCard
          label="Open reports"
          value={metrics.openReportCount}
          hint={oldest ? `Oldest waiting ${oldest}` : undefined}
          icon={CircleAlert}
          tone="danger"
        />
        <StatCard
          label="Feedback to close"
          value={metrics.unreviewedFeedbackCount}
          hint={
            metrics.unreviewedFeedbackCount === null
              ? `${metrics.feedbackCount.toLocaleString()} notes in total`
              : `of ${metrics.feedbackCount.toLocaleString()} notes`
          }
          icon={MessageSquareText}
          tone="warning"
        />
        <StatCard
          label="Unacknowledged warnings"
          value={metrics.unacknowledgedWarningCount}
          icon={ShieldCheck}
          tone="warning"
        />
        <StatCard
          label="Verified profiles"
          value={metrics.verifiedProfiles}
          icon={ShieldCheck}
        />
        {controls?.analytics ? (
          <StatCard
            label="Suspended members"
            value={controls.analytics.totals.suspended}
            hint="Cannot publish posts or comments"
            icon={Ban}
            tone="danger"
          />
        ) : null}
      </section>

      {controls?.analytics ? <ActivityChart analytics={controls.analytics} /> : null}

      <section className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Needs attention</CardTitle>
            <p className="text-sm text-slate-600">
              The queues an operator should read before anything else.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {needsAttention ? (
              <>
                <AttentionRow
                  href={adminHref(filters, { tab: "safety", status: "open" })}
                  icon={CircleAlert}
                  label={`${metrics.openReportCount.toLocaleString()} open report${metrics.openReportCount === 1 ? "" : "s"}`}
                  detail={oldest ? `Oldest has waited ${oldest}.` : "Nothing waiting."}
                  tone="danger"
                />
                <AttentionRow
                  href={adminHref(filters, { tab: "feedback", feedback: "unreviewed" })}
                  icon={MessageSquareText}
                  label={`${(metrics.unreviewedFeedbackCount ?? 0).toLocaleString()} feedback note${metrics.unreviewedFeedbackCount === 1 ? "" : "s"} to close`}
                  detail="Feedback stays open until an operator closes it."
                  tone="warning"
                />
                <AttentionRow
                  href={adminHref(filters, { tab: "warnings" })}
                  icon={TriangleAlert}
                  label={`${(metrics.unacknowledgedWarningCount ?? 0).toLocaleString()} warning${metrics.unacknowledgedWarningCount === 1 ? "" : "s"} not acknowledged`}
                  detail="The member has not opened the safety message yet."
                  tone="warning"
                />
              </>
            ) : (
              <div className="rounded-lg border border-dashed border-brand-300 bg-brand-50/60 px-4 py-6 text-center">
                <ShieldCheck aria-hidden="true" className="mx-auto size-6 text-brand-700" />
                <p className="mt-2 text-sm font-medium text-brand-900">
                  {limited ? "No open reports." : "The queues are clear."}
                </p>
                <p className="mt-1 text-sm text-brand-800">
                  {limited
                    ? "Feedback triage and warning acknowledgement are measured by the upgraded console."
                    : "No open reports, feedback notes or unacknowledged warnings."}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>Newest members</CardTitle>
              <p className="text-sm text-slate-600">The last accounts to join.</p>
            </div>
            <ButtonLink href={adminHref(filters, { tab: "members", memberQuery: "" })} variant="ghost" size="sm">
              Directory <ArrowRight aria-hidden="true" className="size-3.5" />
            </ButtonLink>
          </CardHeader>
          <CardContent>
            {members.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-600">
                {limited
                  ? "Newest members need the upgraded member directory. Search the member list instead."
                  : "No members have joined yet."}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {members.slice(0, 5).map((member) => (
                  <li key={member.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <Link
                        href={profileHref(member.username)}
                        className="truncate text-sm font-medium text-slate-900 hover:text-brand-800"
                      >
                        {member.displayName}
                      </Link>
                      <p className="truncate text-xs text-slate-500">
                        @{member.username}
                        {profileLocation(member.country, member.city)
                          ? ` · ${profileLocation(member.country, member.city)}`
                          : ""}
                      </p>
                    </div>
                    {member.joinedAt ? (
                      <time className="shrink-0 text-xs text-slate-500">
                        {formatLocalDateTime(member.joinedAt, "en-US")}
                      </time>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>Latest open reports</CardTitle>
              <p className="text-sm text-slate-600">Newest first, from the safety queue.</p>
            </div>
            <ButtonLink href={adminHref(filters, { tab: "safety", status: "open" })} variant="ghost" size="sm">
              Open queue <ArrowRight aria-hidden="true" className="size-3.5" />
            </ButtonLink>
          </CardHeader>
          <CardContent>
            {openReports.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-600">
                No open reports.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {openReports.map((report) => (
                  <li key={report.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium text-slate-900">
                        {report.reason.replaceAll("_", " ")}
                      </p>
                      <Badge tone="danger">Open</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      @{report.reporterUsername} · {formatLocalDateTime(report.createdAt, "en-US")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>Latest feedback</CardTitle>
              <p className="text-sm text-slate-600">Private notes members have sent to the team.</p>
            </div>
            <ButtonLink href={adminHref(filters, { tab: "feedback" })} variant="ghost" size="sm">
              Inbox <ArrowRight aria-hidden="true" className="size-3.5" />
            </ButtonLink>
          </CardHeader>
          <CardContent>
            {feedback.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-600">
                No feedback yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {feedback.slice(0, 3).map((item) => (
                  <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm font-medium text-slate-900">{item.authorDisplayName}</p>
                      <time className="shrink-0 text-xs text-slate-500">
                        {formatLocalDateTime(item.createdAt, "en-US")}
                      </time>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm leading-6 text-slate-700">{item.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function AttentionRow({
  href,
  icon: Icon,
  label,
  detail,
  tone,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  detail: string;
  tone: "danger" | "warning";
}) {
  return (
    <Link
      href={href}
      className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 transition-colors hover:border-slate-300 hover:bg-slate-50"
    >
      <span
        className={
          tone === "danger"
            ? "grid size-9 shrink-0 place-items-center rounded-lg bg-red-50 text-red-700"
            : "grid size-9 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-700"
        }
      >
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-slate-900">{label}</span>
        <span className="block text-xs text-slate-600">{detail}</span>
      </span>
      <ArrowRight aria-hidden="true" className="mt-1 size-4 shrink-0 text-slate-400" />
    </Link>
  );
}

/**
 * The 14-day activity chart from `admin_analytics` (0058).
 *
 * Pure CSS bars — three series per day (new members, posts, comments) — so the
 * overview stays a server component with no chart library. Every number comes
 * from the database; an empty fortnight renders the honest empty state.
 */
function ActivityChart({ analytics }: { analytics: AdminAnalytics }) {
  const max = Math.max(
    1,
    ...analytics.daily.map((day) => Math.max(day.newMembers, day.posts, day.comments)),
  );
  const hasActivity = analytics.daily.some(
    (day) => day.newMembers > 0 || day.posts > 0 || day.comments > 0,
  );

  const series = [
    { key: "members", label: "New members", className: "bg-brand-500", value: (d: (typeof analytics.daily)[number]) => d.newMembers },
    { key: "posts", label: "Posts", className: "bg-sky-400", value: (d: (typeof analytics.daily)[number]) => d.posts },
    { key: "comments", label: "Comments", className: "bg-slate-300", value: (d: (typeof analytics.daily)[number]) => d.comments },
  ] as const;

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Activity — last 14 days</CardTitle>
          <p className="text-sm text-slate-600">
            New members, posts and comments per day.
            {analytics.totals.members7d > 0
              ? ` ${analytics.totals.members7d.toLocaleString()} members joined in the last 7 days.`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span className={`inline-block size-2.5 rounded-sm ${s.className}`} />
              {s.label}
            </span>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {!hasActivity ? (
          <p className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-600">
            No activity recorded in the last 14 days.
          </p>
        ) : (
          <div className="flex items-end gap-1.5 sm:gap-2" role="img"
            aria-label="Daily activity for the last 14 days">
            {analytics.daily.map((day) => {
              const weekday = new Date(`${day.day}T00:00:00`).toLocaleDateString("en-US", {
                weekday: "short",
              });
              return (
                <div
                  key={day.day}
                  className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
                  title={`${day.day}: ${day.newMembers} members, ${day.posts} posts, ${day.comments} comments`}
                >
                  <div className="flex h-24 w-full items-end justify-center gap-0.5">
                    {series.map((s) => {
                      const value = s.value(day);
                      return (
                        <span
                          key={s.key}
                          className={`w-2 rounded-t-sm ${s.className}`}
                          style={{ height: `${Math.max(value > 0 ? 6 : 2, (value / max) * 100)}%` }}
                        />
                      );
                    })}
                  </div>
                  <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                    {weekday}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
