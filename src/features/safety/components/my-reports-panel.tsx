import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LocalDateTime } from "@/components/shared/local-date-time";
import {
  reportReasonLabel,
  reportStatusLabel,
  reportSubjectLabel,
} from "@/features/safety/rules";
import { excerpt } from "@/lib/utils";
import type { MyReport } from "@/types/domain";

const STATUS_TONES: Record<string, BadgeTone> = {
  open: "warning",
  reviewed: "info",
  dismissed: "neutral",
};

/**
 * The viewer's own reports.
 *
 * `user_reports_select_self` means this list can only ever contain rows the
 * viewer created — there is no operator view in the MVP, so follow-up happens
 * outside the app (documented in docs/SECURITY.md).
 */
export function MyReportsPanel({ reports }: { reports: MyReport[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your reports ({reports.length})</CardTitle>
        <CardDescription>
          Reports are reviewed manually. You can see the ones you sent and their status.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {reports.length === 0 ? (
          <p className="text-sm text-slate-500">You have not reported anything.</p>
        ) : null}

        {reports.map((report) => (
          <div key={report.id} className="flex flex-col gap-1 rounded-lg border border-slate-200 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="outline">{reportSubjectLabel(report.subjectType)}</Badge>
              <span className="text-sm font-medium text-slate-800">
                {reportReasonLabel(report.reason)}
              </span>
              <Badge tone={STATUS_TONES[report.status] ?? "neutral"}>
                {reportStatusLabel(report.status)}
              </Badge>
              <span className="ml-auto text-xs text-slate-500">
                Sent <LocalDateTime value={report.createdAt} mode="relative" />
              </span>
            </div>
            {report.details ? (
              <p className="text-sm text-slate-600">{excerpt(report.details, 240)}</p>
            ) : null}
            {report.reviewedAt ? (
              <p className="text-xs text-slate-500">
                Reviewed <LocalDateTime value={report.reviewedAt} mode="relative" />
              </p>
            ) : null}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
