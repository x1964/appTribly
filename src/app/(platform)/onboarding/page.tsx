import { Suspense } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, Heart, Sparkles } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { InterestsForm } from "@/features/profiles/components/interests-form";
import { ProfileForm } from "@/features/profiles/components/profile-form";
import { getOwnProfileDetail } from "@/features/profiles/queries";
import {
  ACCOUNT_INTERESTS_MIN,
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
import { profileHref } from "@/lib/username";

/**
 * Onboarding, in two steps.
 *
 * Step 1 is "choose what you love": the interest catalogue, on its own, saved by
 * its own action so it cannot blank anything not filled in yet. Step 2 is the
 * rest of the profile. The step the member sees is decided from their own profile
 * row, so an interrupted sign-up resumes where it stopped rather than starting
 * over, and a member who already picked enough interests goes straight to step 2.
 */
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

  const own = await getOwnProfileDetail();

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
    bio: defaults.bio || null,
    interests: defaults.interests,
  });
  const alreadyFinished = Boolean(viewer.profile?.onboarding_completed_at);
  const hasInterests = defaults.interests.length >= ACCOUNT_INTERESTS_MIN;
  // The identity columns arrived in 0014. On a database without them the form
  // keeps its older, city-only shape rather than offering a country it cannot
  // save. A member whose profile row is missing gets the field, as the
  // account editor does.
  const countryAvailable = !viewer.profile || "country" in viewer.profile;
  // Only a member whose profile row already exists can use the interest step,
  // since it writes one column of that row. A missing row is handled by step 2,
  // which can create it.
  const showInterestStep = own.status === "found" && !hasInterests && !alreadyFinished;

  if (showInterestStep) {
    return (
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <header>
            <p className="flex items-center gap-1.5 text-sm font-semibold tracking-wide text-brand-700 uppercase">
              <Heart aria-hidden="true" className="size-4" />
              Step 1 of 2
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              What do you love?
            </h1>
            <p className="mt-1 max-w-2xl text-slate-600">
              Pick the things you enjoy — photography, books, music, cooking, hiking, gaming, travel,
              or anything else. Tribly uses them to suggest people and communities you will
              actually have something in common with. There is no profession to choose here.
            </p>
          </header>

          <InterestsForm defaultSelected={defaults.interests} />
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Why interests first?</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm text-slate-600">
              <p>
                People connect more naturally when they have something in common. Your interests
                decide who Discover puts in front of you and which communities it suggests.
              </p>
              <p>You can change them any time — nothing here is permanent.</p>
              <div className="pt-1">
                <ButtonLink href="/feed" variant="outline" size="sm">
                  Skip for now
                </ButtonLink>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex flex-col gap-6">
        <header>
          <p className="flex items-center gap-1.5 text-sm font-semibold tracking-wide text-brand-700 uppercase">
            <Sparkles aria-hidden="true" className="size-4" />
            {hasInterests ? "One more step" : "Step 2 of 2"}
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            Finish your profile
          </h1>
          <p className="mt-1 max-w-2xl text-slate-600">
            A name, a short bio and the interests you already picked are enough to be found.
            Everything else is optional, and you choose what is listed publicly.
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
              <Link href={profileHref(defaults.username)} className="font-medium underline">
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

        <ProfileForm
          defaults={defaults}
          submitLabel="Save and start exploring"
          pendingLabel="Saving your profile…"
          intent="onboarding"
          showCountry={countryAvailable}
          footerNote="Everything here can be changed later in Settings."
        />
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
              ranks people by the interests you share and explains why they were suggested.
            </p>
            <p>
              <Link href="/tribes" className="font-medium text-brand-800 underline">
                Communities
              </Link>{" "}
              are where people enjoy an interest together — join one or start your own.
            </p>
            <p>
              <Link href="/feed" className="font-medium text-brand-800 underline">
                The feed
              </Link>{" "}
              shows what people in your interests and communities are sharing.
            </p>
            <div className="pt-1">
              <ButtonLink href="/feed" variant="outline" size="sm">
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
