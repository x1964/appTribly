import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ListChecks, Plus } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { getTribeProjectOptions } from "@/features/projects/queries";
import { TaskCard } from "@/features/tasks/components/task-card";
import { getTribeTasks } from "@/features/tasks/queries";
import { canDeleteTask, groupTasksByStatus, isOverdue } from "@/features/tasks/rules";
import { TribeAccessNotice } from "@/features/tribes/components/tribe-access-notice";
import { getTribeBySlug, getTribeMembers } from "@/features/tribes/queries";
import { canModerate, isActiveMember } from "@/features/tribes/rules";
import { CommunitySectionHeading } from "@/features/tribes/components/community-section-heading";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { Alert } from "@/components/ui/alert";
import { ButtonLink, TOUCH_HEIGHT } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * The tribe board.
 *
 * Three columns — to do, in progress, done — built from one read of the tribe's
 * tasks. Every active member can move a task and reassign it; only the member who
 * added a task (or a moderator) can delete one.
 */

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<{ notice?: string; error?: string }>;

export default function TribeTasksPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<TribeTasksFallback />}>
      <TribeTasksScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function TribeTasksScreen({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const query = await searchParams;

  const viewer = await requireViewer(`/tribes/${slug}/tasks`);
  if (viewer.status === "setup-required") return <SetupNotice area="Community tasks" />;

  const tribe = await getTribeBySlug(slug);
  if (!tribe) notFound();

  if (!isActiveMember(tribe.viewerRole, tribe.viewerStatus) || !viewer.userId) {
    return (
      <TribeAccessNotice
        tribeId={tribe.id}
        visibility={tribe.visibility}
        viewerRole={tribe.viewerRole}
        viewerStatus={tribe.viewerStatus}
        area="The board"
      />
    );
  }

  const [tasks, members, projects] = await Promise.all([
    getTribeTasks(tribe.id),
    getTribeMembers(tribe.id),
    getTribeProjectOptions(tribe.id),
  ]);

  const feedback = productFeedbackFromSearchParams(query);
  // Captured as plain values: the narrowing above is lost inside callbacks.
  const viewerId = viewer.userId;
  const isModerator = canModerate(tribe.viewerRole);
  const memberOptions = members.active.map((member) => ({
    userId: member.userId,
    displayName: member.displayName,
    username: member.username,
  }));

  // One clock for the whole page: computed here, passed down, so the server and
  // the browser cannot render two different "overdue" answers for one task.
  const columns = groupTasksByStatus(tasks);

  return (
    <div className="flex flex-col gap-4">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <CommunitySectionHeading
        icon={ListChecks}
        title="Tasks"
        description={
          tasks.length === 0
            ? "Nothing on the board. Break the next piece of work into something somebody can finish."
            : `${tasks.length} on the board`
        }
        action={
          <ButtonLink
            href={`/tribes/${tribe.slug}/tasks/new`}
            size="sm"
            className={TOUCH_HEIGHT}
          >
            <Plus aria-hidden="true" className="size-4" />
            New task
          </ButtonLink>
        }
      />

      {tasks.length === 0 ? (
        <EmptyState
          title="No tasks yet"
          description="Tasks can belong to a project or stand on their own. The board is visible to the whole tribe."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {columns.map((column) => (
            <Card key={column.status} className="flex flex-col">
              <CardContent className="flex flex-col gap-3 pt-5">
                <h3 className="flex items-center justify-between text-sm font-semibold text-slate-700">
                  {column.label}
                  <span className="text-xs font-normal text-slate-400">{column.tasks.length}</span>
                </h3>

                {column.tasks.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-400">
                    Nothing here.
                  </p>
                ) : (
                  column.tasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      tribeId={tribe.id}
                      members={memberOptions}
                      projects={projects}
                      canDelete={canDeleteTask({
                        viewerId,
                        createdBy: task.createdBy,
                        canModerate: isModerator,
                      })}
                      overdue={isOverdue(task.dueOn) && task.status !== "done"}
                    />
                  ))
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function TribeTasksFallback() {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 pt-5">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </CardContent>
    </Card>
  );
}
