import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { AvatarForm } from "@/features/profiles/components/avatar-form";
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
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";

export default function ProfileSettingsPage() {
  return (
    <Suspense fallback={<ProfileSettingsFallback />}>
      <ProfileSettingsScreen />
    </Suspense>
  );
}

async function ProfileSettingsScreen() {
  const viewer = await requireViewer("/settings/profile");
  if (viewer.status === "setup-required") return <SetupNotice area="Profile settings" />;

  const [own, catalogue] = await Promise.all([getOwnProfileDetail(), getSkillCatalogue()]);

  if (own.status === "error") {
    return (
      <Alert tone="error" title="We could not load your profile">
        <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
      </Alert>
    );
  }

  const defaults = own.status === "found" ? profileFormDefaults(own.profile) : EMPTY_PROFILE_FORM;
  const groups = groupSkillsByCategory(catalogue);
  const completeness = profileCompleteness({
    primaryRole: defaults.primaryRole,
    experienceLevel: defaults.experienceLevel || null,
    bio: defaults.bio || null,
    interests: defaults.interests,
    collaborationGoals: defaults.collaborationGoals,
    skillCount: defaults.skills.length,
  });

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      {own.status === "missing" ? (
        <Alert tone="info" title="No profile row yet">
          <p>Saving this form will create your profile row.</p>
        </Alert>
      ) : null}

      <CompletenessSummary completeness={completeness} username={defaults.username} />

      {own.status === "found" ? (
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          {own.picturesAvailable ? (
            <AvatarForm
              displayName={own.profile.displayName}
              avatarUrl={own.profile.avatarUrl}
            />
          ) : (
            <Alert tone="warning" title="Profile pictures need a database update">
              <p>
                This database has nowhere to store a picture yet, so every avatar is initials.
                Apply{" "}
                <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">
                  supabase/migrations/0005_profile_avatars.sql
                </code>{" "}
                to turn uploads on.
              </p>
            </Alert>
          )}
        </section>
      ) : null}

      <ProfileForm
        defaults={defaults}
        skillGroups={groups}
        submitLabel="Save profile"
        pendingLabel="Saving…"
        intent="save"
        footerNote="Changes apply immediately across discovery, tribes and sessions."
      />
    </div>
  );
}

/**
 * How much of the profile is filled in, and the way out to how it reads.
 *
 * The same `profileCompleteness` the onboarding checklist is built from, so the
 * two can never disagree about what "done" means. The list of what is missing
 * is real work, not a prompt to fill in fields — which is why it is a list the
 * member can read rather than a number that only moves.
 */
function CompletenessSummary({
  completeness,
  username,
}: {
  completeness: Completeness;
  username: string;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-4 pt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-5 sm:pt-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="text-sm font-medium text-slate-800">
              {completeness.completed} of {completeness.total} essentials complete
            </p>
            {username ? (
              <Link
                href={`/members/${username}`}
                className="inline-flex items-center gap-1 text-sm font-medium text-brand-800 underline"
              >
                View public profile
                <ArrowUpRight aria-hidden="true" className="size-3.5" />
              </Link>
            ) : null}
          </div>

          <div
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-valuenow={completeness.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Profile completeness"
          >
            <div
              className="h-full rounded-full bg-brand-600"
              style={{ width: `${completeness.percent}%` }}
            />
          </div>

          <p className="mt-2 text-xs text-slate-500">
            {completeness.isComplete
              ? "Your profile shows up well in discovery."
              : `Still to do: ${completeness.missing.join(", ")}.`}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function ProfileSettingsFallback() {
  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}