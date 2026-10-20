import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { TribeForm } from "@/features/tribes/components/tribe-form";
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
import { MAX_TRIBE_TAGS } from "@/lib/constants";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";

export default function NewTribePage() {
  return (
    <Suspense fallback={<NewTribeFallback />}>
      <NewTribeScreen />
    </Suspense>
  );
}

async function NewTribeScreen() {
  const viewer = await requireViewer("/tribes/new");
  if (viewer.status === "setup-required") return <SetupNotice area="Starting a community" />;

  const catalogue = await getSkillCatalogue();
  const groups = groupSkillsByCategory(catalogue);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <div>
        <Link
          href="/tribes"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to tribes
        </Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">Start a community</h1>
        <p className="mt-1 text-slate-600">
          A tribe is a small community around one thing. Keep it narrow enough that members can
          recognise each other.
        </p>
      </div>

      {!viewer.profile?.onboarding_completed_at ? (
        <Alert tone="warning" title="Your profile is not finished">
          <p>
            Members judge a community by its owner.{" "}
            <Link href="/onboarding" className="font-medium underline">
              Finish your profile
            </Link>{" "}
            first — you can still create the tribe now.
          </p>
        </Alert>
      ) : null}

      <Card>
        <CardContent className="pt-5">
          <TribeForm
            mode="create"
            maxTags={MAX_TRIBE_TAGS}
            tagGroups={groups}
            submitLabel="Create community"
            defaults={{
              name: "",
              slug: "",
              description: "",
              category: "frontend",
              tags: [],
              visibility: "public",
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}

function NewTribeFallback() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8 sm:px-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-full max-w-96" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}
