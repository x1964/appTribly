import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { getTribeProjectOptions } from "@/features/projects/queries";
import { TaskForm } from "@/features/tasks/components/task-form";
import { TribeAccessNotice } from "@/features/tribes/components/tribe-access-notice";
import { getTribeBySlug, getTribeMembers } from "@/features/tribes/queries";
import { isActiveMember } from "@/features/tribes/rules";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * Adding a task.
 *
 * Its own page, like a project: created once, then edited from the board.
 */

type Params = Promise<{ slug: string }>;

export default function NewTribeTaskPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<NewTribeTaskFallback />}>
      <NewTribeTaskScreen params={params} />
    </Suspense>
  );
}

async function NewTribeTaskScreen({ params }: { params: Params }) {
  const { slug } = await params;

  const viewer = await requireViewer(`/tribes/${slug}/tasks/new`);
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

  const [members, projects] = await Promise.all([
    getTribeMembers(tribe.id),
    getTribeProjectOptions(tribe.id),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <Link
        href={`/tribes/${tribe.slug}/tasks`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to the board
      </Link>

      <Card>
        <CardHeader>
          <CardTitle>New task</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {projects.length === 0 ? (
            <Alert tone="info">
              This tribe has no projects yet, so the task will stand on its own. You can link it to a
              project later.
            </Alert>
          ) : null}

          <TaskForm
            mode="create"
            tribeId={tribe.id}
            defaults={{
              title: "",
              details: null,
              status: "todo",
              assigneeId: null,
              projectId: null,
              dueOn: null,
            }}
            members={members.active.map((member) => ({
              userId: member.userId,
              displayName: member.displayName,
              username: member.username,
            }))}
            projects={projects}
            submitLabel="Add task"
          />
        </CardContent>
      </Card>
    </div>
  );
}

function NewTribeTaskFallback() {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 pt-5">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-10 w-1/2" />
      </CardContent>
    </Card>
  );
}
