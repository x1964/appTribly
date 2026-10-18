import { Suspense } from "react";
import Link from "next/link";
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
    <div className="flex flex-col gap-6">
      {own.status === "missing" ? (
        <Alert tone="info" title="No profile row yet">
          <p>Saving this form will create your profile row.</p>
        </Alert>
      ) : null}

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
          <div>
            <p className="text-sm font-medium text-slate-800">
              {completeness.completed} of {completeness.total} essentials complete
            </p>
            <p className="text-xs text-slate-500">
              {completeness.isComplete
                ? "Your profile shows up well in discovery."
                : `Still to do: ${completeness.missing.join(", ")}.`}
            </p>
          </div>
          {defaults.username ? (
            <Link
              href={`/members/${defaults.username}`}
              className="text-sm font-medium text-brand-800 underline"
            >
              View public profile
            </Link>
          ) : null}
        </CardContent>
      </Card>

      {own.status === "found" ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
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

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <ProfileForm
          defaults={defaults}
          skillGroups={groups}
          submitLabel="Save profile"
          pendingLabel="Saving…"
          intent="save"
          footerNote="Changes apply immediately across discovery, tribes and sessions."
        />
      </section>
    </div>
  );
}

function ProfileSettingsFallback() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-20 w-full rounded-xl" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}
