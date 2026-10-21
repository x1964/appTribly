import "server-only";

import { Alert } from "@/components/ui/alert";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** The recipient-only RLS policy makes these warnings visible only to their member. */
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
        <p className="whitespace-pre-wrap">{data[0].message}</p>
      </Alert>
    </div>
  );
}
