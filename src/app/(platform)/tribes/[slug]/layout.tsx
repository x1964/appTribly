import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireViewer } from "@/features/auth/queries";
import { TribeHeader } from "@/features/tribes/components/tribe-header";
import { TribeTabs } from "@/features/tribes/components/tribe-tabs";
import { getTribeBySlug, markTribeSeen } from "@/features/tribes/queries";
import { tribeTabs } from "@/features/tribes/rules";
import { Skeleton } from "@/components/ui/feedback";
import { TriblyLoader } from "@/components/ui/tribly-loader";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * One tribe, one workspace.
 *
 * The layout owns what every tab shares — the tribe's identity strip and the tab
 * navigation — and each page below it owns its own body and its own loading
 * state. A tribe the viewer may not see is a 404 here, once, instead of in every
 * tab.
 *
 * The tabs are shown to active members only, and that is a *convenience*: each
 * page re-checks membership before reading anything, and the database decides
 * again for every row (see docs/SECURITY.md).
 */

type Params = Promise<{ slug: string }>;

export default function TribeWorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Params;
}) {
  return (
    <Suspense fallback={<TribeShellFallback />}>
      <TribeShell params={params}>{children}</TribeShell>
    </Suspense>
  );
}

async function TribeShell({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Params;
}) {
  const { slug } = await params;

  const viewer = await requireViewer(`/tribes/${slug}`);
  if (viewer.status === "setup-required") return <SetupNotice area="Community pages" />;

  const tribe = await getTribeBySlug(slug);
  if (!tribe) notFound();

  // Opening the community workspace clears its unread dot (0075). The RPC is
  // an idempotent upsert guarded to active members, so every tab — posts,
  // chat, settings — counts as "seen" and non-members write nothing.
  await markTribeSeen(tribe.id);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8">
      <TribeHeader tribe={tribe} />
      <TribeTabs
        slug={tribe.slug}
        tabs={tribeTabs(tribe.slug, tribe.viewerRole, tribe.viewerStatus)}
      />
      {children}
    </div>
  );
}

function TribeShellFallback() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-full max-w-80" />
      </div>
      <Skeleton className="h-9 w-full max-w-md" />
      <TriblyLoader
        variant="section"
        size="sm"
        label="Loading this community"
        className="rounded-xl border border-slate-200 bg-white py-10"
      />
    </div>
  );
}
