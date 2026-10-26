"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CheckCheck, Clock3, TriangleAlert } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { issueAdminWarningAction } from "@/features/admin/actions";
import type { AdminFilters } from "@/features/admin/filters";
import type { AdminConsole } from "@/features/admin/queries";
import { formatLocalDateTime } from "@/lib/datetime";
import { profileHref } from "@/lib/username";
import type { ActionState } from "@/types/domain";

type AdminData = Extract<AdminConsole, { status: "authorized" }>;
const INITIAL_STATE: ActionState = { status: "idle" };

function WarningForm({ defaultUsername }: { defaultUsername: string }) {
  const [state, action] = useActionState(issueAdminWarningAction, INITIAL_STATE);

  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="text-sm font-medium text-slate-800" htmlFor="warning-username">
        Recipient username
      </label>
      <input
        id="warning-username"
        name="username"
        required
        autoComplete="off"
        maxLength={30}
        defaultValue={defaultUsername.slice(0, 30)}
        placeholder="username"
        className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
      />
      <label className="text-sm font-medium text-slate-800" htmlFor="warning-message">
        Warning
      </label>
      <textarea
        id="warning-message"
        name="message"
        required
        minLength={10}
        maxLength={500}
        rows={4}
        placeholder="Explain what needs to change and what happens next."
        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
      />
      <div>
        <SubmitButton variant="danger" pendingLabel="Sending…">
          Send member warning
        </SubmitButton>
      </div>
      {state.status !== "idle" ? (
        <Alert tone={state.status === "error" ? "error" : "success"}>{state.message}</Alert>
      ) : null}
      <p className="text-xs leading-relaxed text-slate-500">
        The member sees this message at the top of every screen until they
        acknowledge it, and the send is recorded in the audit trail.
      </p>
    </form>
  );
}

export function AdminWarnings({
  filters,
  warnings,
  compatibility,
}: AdminData & { filters: AdminFilters }) {
  const waiting = warnings.filter((warning) => warning.acknowledgedAt === null).length;
  const limited = compatibility !== null;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(20rem,1fr)]">
      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Warning log</CardTitle>
              <p className="text-sm text-slate-600">
                Every warning the team has sent, newest first, with whether the
                member has acknowledged it.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
              <Clock3 aria-hidden="true" className="size-3.5" />
              {waiting} waiting
            </span>
          </div>
          {limited ? (
            <Alert tone="info">
              Recording who sent each warning needs the upgraded console. The
              recipient list below is complete.
            </Alert>
          ) : null}
        </CardHeader>
        <CardContent>
          {warnings.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-600">
              No warnings have been sent.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {warnings.map((warning) => (
                <li key={warning.id} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={profileHref(warning.recipientUsername)}
                        className="text-sm font-medium text-slate-900 hover:text-brand-800"
                      >
                        {warning.recipientDisplayName}
                      </Link>
                      <p className="text-xs text-slate-500">
                        @{warning.recipientUsername} ·{" "}
                        {formatLocalDateTime(warning.createdAt, "en-US")}
                        {warning.issuedByUsername
                          ? ` · sent by @${warning.issuedByUsername}`
                          : ""}
                      </p>
                    </div>
                    {warning.acknowledgedAt ? (
                      <Badge tone="brand">
                        <CheckCheck aria-hidden="true" className="size-3" /> Acknowledged
                      </Badge>
                    ) : (
                      <Badge tone="warning">
                        <TriangleAlert aria-hidden="true" className="size-3" /> Waiting
                      </Badge>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap rounded-lg bg-slate-50 px-3 py-2 text-sm leading-6 text-slate-700">
                    {warning.message}
                  </p>
                  {warning.acknowledgedAt ? (
                    <p className="text-xs text-slate-500">
                      Acknowledged {formatLocalDateTime(warning.acknowledgedAt, "en-US")}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="self-start">
        <CardHeader>
          <CardTitle>Send a warning</CardTitle>
          <p className="text-sm text-slate-600">
            Sends a visible, recorded warning to one member. Use clear, specific
            language.
          </p>
        </CardHeader>
        <CardContent>
          <WarningForm defaultUsername={filters.memberQuery} />
        </CardContent>
      </Card>
    </div>
  );
}
