import { Suspense } from "react";
import { requireViewer } from "@/features/auth/queries";
import { AdminConsole, AdminUnavailable } from "@/features/admin/components/admin-console";
import { parseAdminFilters } from "@/features/admin/filters";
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
  const filters = parseAdminFilters(params);

  const consoleData = await getAdminConsole(
    filters.status,
    filters.feedback,
    filters.memberQuery,
  );
  if (consoleData.status !== "authorized") return <AdminUnavailable reason={consoleData.status} />;
  return <AdminConsole {...consoleData} filters={filters} />;
}

function AdminFallback() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8">
      <Skeleton className="h-36 w-full rounded-2xl" />
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-10 w-24 rounded-lg" />
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} className="h-24 w-full rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 w-full rounded-xl" />
    </div>
  );
}
