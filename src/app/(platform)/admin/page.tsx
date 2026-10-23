import { Suspense } from "react";
import { requireViewer } from "@/features/auth/queries";
import { AdminConsole, AdminUnavailable } from "@/features/admin/components/admin-console";
import { getAdminConsole } from "@/features/admin/queries";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Skeleton } from "@/components/ui/feedback";
import type { RawSearchParams } from "@/features/discovery/filters";

/** Platform operations are deliberately not part of the member navigation. */
export default function AdminPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <Suspense fallback={<AdminFallback />}>
      <AdminScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminScreen({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const viewer = await requireViewer("/admin");
  if (viewer.status === "setup-required") return <SetupNotice area="Admin console" />;

  const params = await searchParams;
  const rawMember = Array.isArray(params.member) ? params.member[0] : params.member;
  const memberQuery = typeof rawMember === "string" ? rawMember.trim().slice(0, 81) : "";

  const consoleData = await getAdminConsole(memberQuery);
  if (consoleData.status !== "authorized") return <AdminUnavailable reason={consoleData.status} />;
  return <AdminConsole {...consoleData} memberQuery={memberQuery} />;
}

function AdminFallback() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Skeleton className="h-40 w-full rounded-2xl" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-24 w-full rounded-xl" />)}
      </div>
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}
