"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CheckCheck, Inbox, RotateCcw } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { setAdminFeedbackReviewedAction } from "@/features/admin/actions";
import { adminHref, type AdminFilters } from "@/features/admin/filters";
import { ADMIN_FEEDBACK_FILTERS } from "@/features/admin/rules";
import type { AdminConsole } from "@/features/admin/queries";
import { formatLocalDateTime } from "@/lib/datetime";
import { profileHref } from "@/lib/username";
import type { ActionState } from "@/types/domain";

type AdminData = Extract<AdminConsole, { status: "authorized" }>;
const INITIAL_STATE: ActionState = { status: "idle" };

function FeedbackActions({
  feedbackId,
  reviewed,
}: {
  feedbackId: string;
  reviewed: boolean;
}) {
  const [state, action] = useActionState(setAdminFeedbackReviewedAction, INITIAL_STATE);

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="feedbackId" value={feedbackId} />
      <input type="hidden" name="reviewed" value={String(!reviewed)} />
      <SubmitButton
        size="sm"
        variant={reviewed ? "ghost" : "outline"}
        pendingLabel={reviewed ? "Reopening…" : "Closing…"}
      >
        {reviewed ? (
          <>
            <RotateCcw aria-hidden="true" className="size-3.5" /> Reopen
          </>
        ) : (
          <>
            <CheckCheck aria-hidden="true" className="size-3.5" /> Close note
          </>
        )}
      </SubmitButton>
      {state.status !== "idle" ? (
        <span
          role="status"
          className={state.status === "error" ? "text-xs text-red-700" : "text-xs text-brand-800"}
        >
          {state.message}
        </span>
      ) : null}
    </form>
  );
}

export function AdminFeedbackInbox({
  filters,
  feedback,
  metrics,
  compatibility,
}: AdminData & { filters: AdminFilters }) {
  const unreviewed =
    metrics.unreviewedFeedbackCount ?? feedback.filter((item) => item.reviewedAt === null).length;
  const reviewed = Math.max(metrics.feedbackCount - unreviewed, 0);
  const limited = compatibility !== null;

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Feedback inbox</CardTitle>
            <p className="text-sm text-slate-600">
              Private notes members have sent to the product team. Closing a note
              records who closed it and when.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
            <Inbox aria-hidden="true" className="size-3.5" />
            {metrics.unreviewedFeedbackCount === null
              ? `${metrics.feedbackCount} notes`
              : `${metrics.unreviewedFeedbackCount} to close`}
          </span>
        </div>

        {limited ? (
          <Alert tone="info">
            Closing and reopening a note needs the upgraded console. The notes
            below are readable now; their review state is not available on this
            database yet.
          </Alert>
        ) : (
          <ul aria-label="Filter feedback" className="flex flex-wrap items-center gap-1.5">
            {ADMIN_FEEDBACK_FILTERS.map((filter) => {
              const active = filters.feedback === filter.id;
              const count =
                filter.id === "unreviewed"
                  ? unreviewed
                  : filter.id === "reviewed"
                    ? reviewed
                    : metrics.feedbackCount;
              return (
                <li key={filter.id}>
                  <Link
                    href={adminHref(filters, { tab: "feedback", feedback: filter.id })}
                    aria-current={active ? "page" : undefined}
                    className={
                      active
                        ? "inline-flex h-9 items-center gap-1.5 rounded-full bg-slate-900 px-3 text-sm font-medium text-white"
                        : "inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 px-3 text-sm text-slate-700 transition-colors hover:bg-slate-50"
                    }
                  >
                    {filter.label}
                    {typeof count === "number" && count > 0 ? (
                      <span className={active ? "text-xs text-white/70" : "text-xs text-slate-500"}>
                        {count}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardHeader>

      <CardContent>
        {feedback.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-600">
            {filters.feedback === "reviewed"
              ? "No feedback has been closed yet."
              : filters.feedback === "unreviewed"
                ? "Every feedback note has been closed."
                : "No feedback yet."}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {feedback.map((item) => (
              <li key={item.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Link
                      href={profileHref(item.authorUsername)}
                      className="text-sm font-medium text-slate-900 hover:text-brand-800"
                    >
                      {item.authorDisplayName}
                    </Link>
                    <p className="text-xs text-slate-500">
                      @{item.authorUsername} · {formatLocalDateTime(item.createdAt, "en-US")}
                    </p>
                  </div>
                  {item.reviewedAt ? (
                    <Badge tone="brand">Closed</Badge>
                  ) : (
                    <Badge tone="warning">Open</Badge>
                  )}
                </div>

                <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.body}</p>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  {!limited ? (
                    <FeedbackActions feedbackId={item.id} reviewed={item.reviewedAt !== null} />
                  ) : null}
                  {item.reviewedAt ? (
                    <p className="text-xs text-slate-500">
                      Closed {formatLocalDateTime(item.reviewedAt, "en-US")}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
