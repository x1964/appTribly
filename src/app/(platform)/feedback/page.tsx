import { Suspense } from "react";
import { MessageSquarePlus } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { FeedbackForm } from "@/features/feedback/components/feedback-form";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Skeleton } from "@/components/ui/feedback";

/**
 * The private feedback page behind the rail's Feedback row.
 *
 * It is a real write, not a mailto and not a placeholder: the form inserts one
 * row through the member's own RLS client and the action re-derives the author
 * from the session. The note is readable only by its author (and the operator),
 * so there is no public list to show here.
 */
export default function FeedbackPage() {
  return (
    <Suspense fallback={<FeedbackFallback />}>
      <FeedbackScreen />
    </Suspense>
  );
}

async function FeedbackScreen() {
  const viewer = await requireViewer("/feedback");
  if (viewer.status !== "ready") return <SetupNotice area="Feedback" />;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
          <MessageSquarePlus aria-hidden="true" className="size-6 text-brand-700" />
          Feedback
        </h1>
        <p className="mt-1 text-slate-600">
          Tell us what is working and what is getting in the way. We read every note.
        </p>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <FeedbackForm />
      </section>

      <p className="text-xs text-slate-500">
        Feedback is private: only you and the Tribly team can read it. It is not posted to the
        feed or shared with other members.
      </p>
    </div>
  );
}

function FeedbackFallback() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-52 w-full rounded-2xl" />
    </div>
  );
}
