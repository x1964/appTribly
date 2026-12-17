import { ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { adminActionLabel } from "@/features/admin/rules";
import type { AdminConsole } from "@/features/admin/queries";
import { formatLocalDateTime } from "@/lib/datetime";

type AdminData = Extract<AdminConsole, { status: "authorized" }>;

/**
 * The administrative audit trail.
 *
 * One row per decision, appended by the same database function that made the
 * change, so an action cannot exist without its entry. Read-only by design: no
 * control here edits or removes history.
 */
export function AdminAuditTrail({ actions, compatibility }: AdminData) {
  const limited = compatibility !== null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Audit trail</CardTitle>
        <p className="text-sm text-slate-600">
          The last {actions.length === 0 ? "" : `${actions.length} `}administrative
          actions, newest first. Entries are written by the database in the same
          transaction as the change.
        </p>
      </CardHeader>
      <CardContent>
        {limited ? (
          <Alert tone="info">
            Administrative actions are recorded by the upgraded console. Nothing
            is backfilled: the trail begins with the first action after that is
            available.
          </Alert>
        ) : actions.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 px-4 py-10 text-center">
            <ShieldCheck aria-hidden="true" className="mx-auto size-6 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-700">No actions yet.</p>
            <p className="mt-1 text-sm text-slate-600">
              Decisions made from this console will appear here.
            </p>
          </div>
        ) : (
          <ol className="relative flex flex-col gap-4 border-s border-slate-200 ps-5">
            {actions.map((entry) => (
              <li key={entry.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -start-[1.6rem] top-1.5 grid size-3 place-items-center rounded-full border-2 border-white bg-slate-300"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-slate-900">
                    {adminActionLabel(entry.action)}
                  </p>
                  {entry.targetLabel ? <Badge tone="outline">{entry.targetLabel}</Badge> : null}
                  {entry.detail ? (
                    <span className="text-xs text-slate-500">{entry.detail}</span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {entry.actorDisplayName} (@{entry.actorUsername}) ·{" "}
                  {formatLocalDateTime(entry.createdAt, "en-US")}
                </p>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
