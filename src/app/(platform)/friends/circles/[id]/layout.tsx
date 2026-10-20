import { Suspense, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { requireViewer } from "@/features/auth/queries";
import { CircleTabs } from "@/features/circles/components/circle-tabs";
import { CircleWorkspaceHeader } from "@/features/circles/components/circle-workspace-header";
import { getCircleDetail } from "@/features/circles/queries";
import { circlePath } from "@/features/circles/rules";
import { circleIdSchema } from "@/features/circles/schemas";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Skeleton } from "@/components/ui/feedback";

/**
 * One circle, one workspace.
 *
 * The layout owns what both tabs share — the identity strip and the segmented
 * navigation — and each page below it owns its own body and loading state. A
 * circle the viewer is not in is a 404 here, once, instead of in every tab.
 *
 * The tabs are a convenience: the database decides visibility for every row the
 * pages read, and every write re-checks membership. Rendering the tabs does not
 * grant access to anything.
 */

type Params = Promise<{ id: string }>;

export default function CircleWorkspaceLayout({
  params,
  children,
}: {
  params: Params;
  children: ReactNode;
}) {
  return (
    <Suspense fallback={<CircleWorkspaceFallback />}>
      <CircleWorkspace params={params}>{children}</CircleWorkspace>
    </Suspense>
  );
}

async function CircleWorkspace({
  params,
  children,
}: {
  params: Params;
  children: ReactNode;
}) {
  const { id } = await params;

  const viewer = await requireViewer(circlePath(id));
  if (viewer.status === "setup-required") return <SetupNotice area="Circles" />;

  const parsed = circleIdSchema.safeParse(id);
  if (!parsed.success) notFound();

  const circle = await getCircleDetail(parsed.data);
  if (!circle) notFound();

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3">
      <CircleWorkspaceHeader circle={circle} />
      <CircleTabs circleId={circle.id} />
      {children}
    </div>
  );
}

function CircleWorkspaceFallback() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3">
      <div className="flex items-start gap-3 pb-4">
        <Skeleton className="size-9 shrink-0 rounded-lg" />
        <Skeleton className="size-14 shrink-0 rounded-full sm:size-16" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-6 w-40 rounded-full" />
        </div>
        <Skeleton className="size-9 shrink-0 rounded-lg" />
      </div>
      <Skeleton className="h-12 w-full rounded-xl" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}
