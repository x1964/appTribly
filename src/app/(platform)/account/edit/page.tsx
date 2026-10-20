import { Suspense } from "react";
import { requireViewer } from "@/features/auth/queries";
import { AccountEditForm } from "@/features/profiles/components/account-edit-form";
import {
  EMPTY_ACCOUNT_PROFILE,
  accountProfileDefaults,
} from "@/features/profiles/rules";
import { requestTime } from "@/lib/request-time";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/feedback";

/**
 * The account editor, matching `docs/design-references/edit profile.png`.
 *
 * The route is thin, like every other page: it verifies the viewer, maps the
 * profile row into the editor's own default values, and hands everything to
 * `AccountEditForm`. No query, no validation and no business rule lives here.
 *
 * It is separate from `/settings/profile` on purpose. That screen is the
 * professional profile — role, experience, skills, collaboration goals, links and
 * visibility — and this one is identity: name, picture, bio, occupation,
 * birthday, gender, country and interests. The two write disjoint sets of
 * columns, so neither can blank what the other owns.
 */
export default function AccountEditPage() {
  return (
    <Suspense fallback={<AccountEditFallback />}>
      <AccountEditScreen />
    </Suspense>
  );
}

async function AccountEditScreen() {
  const viewer = await requireViewer("/account/edit");
  if (viewer.status === "setup-required") return <SetupNotice area="Your account" />;

  const profile = viewer.profile;

  // Migration 0014 has not been applied: `profiles` and `v_profile_detail` carry
  // no identity columns, so a Save here could only fail. Say what the database
  // needs instead of drawing a form that cannot land — the same honest
  // degradation the profile page uses for its shelves.
  const identityAvailable = !profile || "birth_date" in profile;
  if (!identityAvailable) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
        <Alert tone="warning" title="The account editor needs a database update">
          <p>
            This database has nowhere to store an occupation, a birth date, a gender or a
            country yet, so this page cannot save. Apply{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">
              supabase/migrations/0014_profile_identity.sql
            </code>{" "}
            to turn it on. Everything else keeps working in the meantime.
          </p>
        </Alert>
      </div>
    );
  }

  const defaults = profile ? accountProfileDefaults(profile) : EMPTY_ACCOUNT_PROFILE;
  // The server's own date, so a birthday in the future is refused the same way on
  // both sides of the form (and the date field's ceiling does not flicker).
  const today = new Date(requestTime()).toISOString().slice(0, 10);

  return (
    <>
      {!profile ? (
        <div className="w-full bg-brand-50 px-4 pt-5 sm:px-6">
          <div className="mx-auto w-full max-w-2xl">
            <Alert tone="info" title="No profile row yet">
              <p>Saving this form will create your profile row.</p>
            </Alert>
          </div>
        </div>
      ) : null}

      <AccountEditForm
        defaults={defaults}
        today={today}
        avatarUrl={avatarPublicUrl(profile?.avatar_path ?? null)}
        picturesAvailable={Boolean(profile && "avatar_path" in profile)}
        backHref={profile ? `/members/${profile.username}` : "/dashboard"}
      />
    </>
  );
}

function AccountEditFallback() {
  return (
    <div className="min-h-full bg-brand-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 w-full max-w-2xl items-center px-4 sm:px-6">
          <Skeleton className="h-6 w-40 rounded-md" />
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-5 sm:gap-5 sm:px-6 sm:py-6">
        <Skeleton className="h-48 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    </div>
  );
}
