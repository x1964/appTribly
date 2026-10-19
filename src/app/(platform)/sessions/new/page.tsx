import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { SessionForm } from "@/features/sessions/components/session-form";
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
import { SESSION_CAPACITY } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

/** The next full hour, as the create form's suggested start time. */
function nextHourIso(): string {
  const now = new Date();
  const next = new Date(now);
  next.setMinutes(0, 0, 0);
  next.setHours(next.getHours() + 1);
  return next.toISOString();
}

export default function NewSessionPage() {
  return (
    <Suspense fallback={<NewSessionFallback />}>
      <NewSessionScreen />
    </Suspense>
  );
}

async function NewSessionScreen() {
  const viewer = await requireViewer("/sessions/new");
  if (viewer.status === "setup-required") return <SetupNotice area="Hosting a session" />;

  const catalogue = await getSkillCatalogue();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <div>
        <Link
          href="/sessions"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to sessions
        </Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">Host a session</h1>
        <p className="mt-1 text-slate-600">
          Pick a time, say what you will work on, and open a few seats. Members join until the seats
          run out or the session starts.
        </p>
      </div>

      {!viewer.profile?.onboarding_completed_at ? (
        <Alert tone="warning" title="Your profile is not finished">
          <p>
            Members decide whether to join partly on the host.{" "}
            <Link href="/onboarding" className="font-medium underline">
              Finish your profile
            </Link>{" "}
            first — you can still schedule the session now.
          </p>
        </Alert>
      ) : null}

      <Card>
        <CardContent className="pt-5">
          <SessionForm
            mode="create"
            topicGroups={groupSkillsByCategory(catalogue)}
            submitLabel="Schedule session"
            defaults={{
              title: "",
              description: "",
              startsAt: nextHourIso(),
              durationMinutes: 60,
              format: "online",
              locationText: "",
              capacity: SESSION_CAPACITY.defaultValue,
              topicTags: [],
              meetingUrl: "",
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}

function NewSessionFallback() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8 sm:px-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-full max-w-96" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}
