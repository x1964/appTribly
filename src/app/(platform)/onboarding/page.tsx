import { Suspense } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, Sparkles } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { ProfileForm } from "@/features/profiles/components/profile-form";
import { getOwnProfileDetail } from "@/features/profiles/queries";
import { getSkillCatalogue } from "@/features/skills/queries";
import {
  EMPTY_PROFILE_FORM,
  profileCompleteness,
  profileFormDefaults,
  type Completeness,
} from "@/features/profiles/rules";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";

export default function OnboardingPage() {
  return (
    <Suspense fallback={<OnboardingFallback />}>
      <OnboardingScreen />
    </Suspense>
  );
}

async function OnboardingScreen() {
  const viewer = await requireViewer("/onboarding");
  if (viewer.status === "setup-required") return <SetupNotice area="Onboarding" />;

  const [own, catalogue] = await Promise.all([getOwnProfileDetail(), getSkillCatalogue()]);
  const groups = groupSkillsByCategory(catalogue);

  if (own.status === "error") {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <Alert tone="error" title="We could not load your profile">
          <p>
            Something went wrong reading your profile from the database. Refresh the page, and if it
            keeps failing check the server logs (see docs/SETUP.md).
          </p>
        </Alert>
      </div>
    );
  }

  const defaults = own.status === "found" ? profileFormDefaults(own.profile) : EMPTY_PROFILE_FORM;
  const completeness = profileCompleteness({
    primaryRole: defaults.primaryRole,
    experienceLevel: defaults.experienceLevel || null,
    bio: defaults.bio || null,
    interests: defaults.interests,
    collaborationGoals: defaults.collaborationGoals,
    skillCount: defaults.skills.length,
  });
  const alreadyFinished = Boolean(viewer.profile?.onboarding_completed_at);

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex flex-col gap-6">
        <header>
          <p className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-brand-700">
            <Sparkles aria-hidden="true" className="size-4" />
            Step 1 of 1
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            Set up your profile
          </h1>
          <p className="mt-1 max-w-2xl text-slate-600">
            Discovery, tribes and coworking sessions all work from this profile. It stays under your
            control: you choose what is listed publicly.
          </p>
        </header>

        {own.status === "missing" ? (
          <Alert tone="info" title="No profile row yet">
            <p>
              We could not find a profile row for your account — saving this form will create it.
            </p>
          </Alert>
        ) : null}

        {alreadyFinished ? (
          <Alert tone="info">
            <p>
              Your profile is already set up. Saving again is fine — you can also{" "}
              <Link href={`/members/${defaults.username}`} className="font-medium underline">
                view your public profile
              </Link>{" "}
              or go straight to{" "}
              <Link href="/discover" className="font-medium underline">
                discovery
              </Link>
              .
            </p>
          </Alert>
        ) : null}

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <ProfileForm
            defaults={defaults}
            skillGroups={groups}
            submitLabel="Save and start exploring"
            pendingLabel="Saving your profile…"
            intent="onboarding"
            footerNote="You can change everything later in Settings."
          />
        </section>
      </div>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-20 lg:self-start">
        <Card>
          <CardHeader>
            <CardTitle>Profile checklist</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-valuenow={completeness.percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Profile completeness"
            >
              <div
                className="h-full rounded-full bg-brand-600 transition-[width]"
                style={{ width: `${completeness.percent}%` }}
              />
            </div>
            <p className="text-sm text-slate-600">
              {completeness.completed} of {completeness.total} essentials done.
            </p>
            <Checklist completeness={completeness} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>What happens next</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm text-slate-600">
            <p>
              <Link href="/discover" className="font-medium text-brand-800 underline">
                Discover
              </Link>{" "}
              lists members who opted in, and explains shared skills and goals.
            </p>
            <p>
              <Link href="/tribes" className="font-medium text-brand-800 underline">
                Tribes
              </Link>{" "}
              are small, focused communities you can join or start.
            </p>
            <p>
              <Link href="/sessions" className="font-medium text-brand-800 underline">
                Coworking sessions
              </Link>{" "}
              are time-boxed, with a seat limit, run by another member.
            </p>
            <div className="pt-1">
              <ButtonLink href="/dashboard" variant="outline" size="sm">
                Skip for now
              </ButtonLink>
            </div>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}

function Checklist({ completeness }: { completeness: Completeness }) {
  return (
    <ul className="flex flex-col gap-2">
      {completeness.missing.map((item) => (
        <li key={item} className="flex items-start gap-2 text-sm text-slate-600">
          <Circle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-300" />
          {item}
        </li>
      ))}
      {completeness.isComplete ? (
        <li className="flex items-start gap-2 text-sm font-medium text-brand-800">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Everything essential is filled in.
        </li>
      ) : null}
    </ul>
  );
}

function OnboardingFallback() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-full max-w-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}
