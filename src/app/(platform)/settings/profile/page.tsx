import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { AvatarForm } from "@/features/profiles/components/avatar-form";
import { ProfileForm } from "@/features/profiles/components/profile-form";
import { getOwnProfileDetail } from "@/features/profiles/queries";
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
import { profileHref } from "@/lib/username";

/**
 * Settings → Profile.
 *
 * The account editor is the product's one profile screen: identity, personal
 * details, location, collaboration goals, visibility and interests all live
 * there, behind one set of rules. This address used to draw a second, narrower
 * form over the same columns, so a member could be looking at two versions of
 * their own bio — which is why it now points at the editor.
 *
 * The fallback below is not a second editor by choice. The account editor needs
 * the identity columns from `0014_profile_identity.sql`; on a database that has
 * not received it, that screen can only explain what to apply. Rather than leave
 * the member with no way to edit anything, this page keeps working with the
 * columns the database does have. Once `0014` is applied the redirect takes over
 * and the fallback stops being reachable.
 */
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

  // No profile row yet, or a database that has the identity columns: both are
  // cases the account editor can handle, so send the member there.
  if (!viewer.profile || "birth_date" in viewer.profile) redirect("/account/edit");

  const own = await getOwnProfileDetail();

  if (own.status === "error") {
    return (
      <Alert tone="error" title="We could not load your profile">
        <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
      </Alert>
    );
  }

  const defaults = own.status === "found" ? profileFormDefaults(own.profile) : EMPTY_PROFILE_FORM;
  const completeness = profileCompleteness({
    bio: defaults.bio || null,
    interests: defaults.interests,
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
        submitLabel="Save profile"
        pendingLabel="Saving…"
        intent="save"
        footerNote="Changes apply immediately across discovery, communities and sessions."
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
                href={profileHref(username)}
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
