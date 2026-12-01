import "server-only";

import { Alert } from "@/components/ui/alert";
import { MemberWarningDismiss } from "@/features/admin/components/member-warning-dismiss";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * The recipient-only RLS policy makes these warnings visible only to their
 * member. The newest unacknowledged one is the banner; dismissing it stamps
 * `acknowledged_at` through `acknowledge_member_warning`, after which the row
 * is purged a day later (0057) — and the same fact already sits in the
 * member's notification inbox as `admin_warning`.
 */
export async function MemberWarningBanner() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("member_warnings")
    .select("id, message, created_at")
    .is("acknowledged_at", null)
    .order("created_at", { ascending: false })
    .limit(1);

  if (error || !data?.[0]) return null;
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6">
      <Alert tone="warning" title="A message from Tribly’s safety team">
        <div className="flex items-start justify-between gap-3">
          <p className="whitespace-pre-wrap">{data[0].message}</p>
          <MemberWarningDismiss warningId={data[0].id} />
        </div>
      </Alert>
    </div>
  );
}
