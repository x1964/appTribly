import { Suspense } from "react";
import { requireViewer, getLinkedIdentities } from "@/features/auth/queries";
import { ConnectedAccountsCard } from "@/features/auth/components/connected-accounts-card";
import { AccountEditForm } from "@/features/profiles/components/account-edit-form";
import { getViewerBirthDate } from "@/features/profiles/queries";
import {
  EMPTY_ACCOUNT_PROFILE,
  accountProfileDefaults,
} from "@/features/profiles/rules";
import { requestTime } from "@/lib/request-time";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/feedback";
import { profileHref } from "@/lib/username";

/**
 * The account editor, matching the design reference.
 *
 * The route is thin, like every other page: it verifies the viewer, maps the
 * profile row into the editor's own default values, and hands everything to
 * `AccountEditForm`. No query, no validation and no business rule lives here.
 *
 * This is the product's one profile editor: identity, personal details, location,
 * collaboration goals, visibility and interests. `/settings/profile` redirects
 * here rather than drawing a second form over the same columns.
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

  // Migration 0014 has not been applied: `profiles` carries no identity columns,
  // so a Save here could only fail. Say what the database needs instead of
  // drawing a form that cannot land — the same honest degradation the profile
  // page uses for its shelves. `occupation` is one of the four columns 0014 adds.
  const identityAvailable = !profile || "occupation" in profile;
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

  // 0048 keeps `birth_date` out of every ordinary read. The editor still needs
  // the member's own value, so it asks the one definer function that returns it.
  const [birthDate, identities] = await Promise.all([
    profile ? getViewerBirthDate() : null,
    getLinkedIdentities(),
  ]);

  // "email" is an identity like any other — an OAuth-only member has no
  // email/password way in, so it is only listed when Supabase reports it.
  const linkedProviders = identities
    .map((identity) => identity.provider)
    .filter((provider): provider is "email" | "google" | "spotify" =>
      provider === "email" || provider === "google",
    );

  const defaults = profile
    ? accountProfileDefaults({ ...profile, birth_date: birthDate })
    : EMPTY_ACCOUNT_PROFILE;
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
        backHref={profile ? profileHref(profile.username) : "/feed"}
        afterForm={<ConnectedAccountsCard linkedProviders={linkedProviders} />}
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
