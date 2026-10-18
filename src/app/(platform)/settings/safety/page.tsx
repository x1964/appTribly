import { Suspense } from "react";
import { requireViewer } from "@/features/auth/queries";
import { BlockedMembersPanel } from "@/features/safety/components/blocked-members-panel";
import { MyReportsPanel } from "@/features/safety/components/my-reports-panel";
import { getBlockedMembers, getMyReports } from "@/features/safety/queries";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

export default function SafetySettingsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<SafetyFallback />}>
      <SafetyScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function SafetyScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const viewer = await requireViewer("/settings/safety");
  if (viewer.status === "setup-required") return <SetupNotice area="Trust & safety" />;

  const [blocked, reports] = await Promise.all([getBlockedMembers(), getMyReports()]);
  const feedback = productFeedbackFromSearchParams(params);

  return (
    <div className="flex flex-col gap-6">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <Alert tone="info" title="How safety works here">
        <p>
          Blocking hides the two of you from each other everywhere — discovery, profiles and shared
          sessions. Reporting sends a private note to the people who run Tribly. Neither tells the
          other person who acted.
        </p>
      </Alert>

      {blocked.status === "unavailable" ? (
        <Alert tone="warning" title="Blocked list needs a database update">
          <p>
            The list of members you blocked is read through a helper that is not installed on this
            database yet. Apply{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">
              supabase/migrations/0002_safety_read_models.sql
            </code>{" "}
            to enable it. Blocking and reporting still work in the meantime.
          </p>
        </Alert>
      ) : blocked.status === "error" ? (
        <Alert tone="error" title="We could not load your block list">
          <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
        </Alert>
      ) : (
        <BlockedMembersPanel members={blocked.members} />
      )}

      <MyReportsPanel reports={reports} />
    </div>
  );
}

function SafetyFallback() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}
