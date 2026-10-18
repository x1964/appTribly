import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, Pencil } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { ProfileHeader } from "@/features/profiles/components/profile-header";
import { getProfileByUsername } from "@/features/profiles/queries";
import { blockMemberAction } from "@/features/safety/actions";
import { ReportDialog } from "@/features/safety/components/report-dialog";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/feedback";

type Params = Promise<{ username: string }>;

export default function MemberProfilePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<ProfileFallback />}>
      <MemberProfileScreen params={params} />
    </Suspense>
  );
}

async function MemberProfileScreen({ params }: { params: Params }) {
  const { username } = await params;
  const viewer = await requireViewer(`/members/${username}`);
  if (viewer.status === "setup-required") return <SetupNotice area="Member profiles" />;

  const result = await getProfileByUsername(username);

  // A private profile, a blocked member and a username that never existed are
  // indistinguishable here by design, and all resolve to the 404 page.
  if (result.status === "missing") notFound();

  if (result.status === "error") {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <Alert tone="error" title="We could not load this profile">
          <p>Refresh the page to try again.</p>
        </Alert>
      </div>
    );
  }

  const profile = result.profile;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <ProfileHeader
        profile={profile}
        actions={
          profile.isSelf ? (
            <>
              <ButtonLink href="/settings/profile" variant="outline" size="sm">
                <Pencil aria-hidden="true" className="size-4" />
                Edit profile
              </ButtonLink>
              {!viewer.profile?.onboarding_completed_at ? (
                <ButtonLink href="/onboarding" size="sm">
                  Finish setup
                </ButtonLink>
              ) : null}
            </>
          ) : (
            <>
              <ConfirmDialog
                trigger="Block"
                icon={<Ban aria-hidden="true" className="size-4" />}
                title={`Block ${profile.displayName}?`}
                description="You will be hidden from each other everywhere: discovery, profiles and shared sessions. You can undo this from Settings → Trust & safety."
                confirmLabel="Block member"
                pendingLabel="Blocking…"
                triggerVariant="outline"
                action={blockMemberAction}
                hiddenFields={{ userId: profile.id }}
              />
              <ReportDialog
                subjectType="profile"
                subjectId={profile.id}
                subjectLabel={`@${profile.username}`}
              />
            </>
          )
        }
      />

      {profile.isSelf ? (
        <Alert tone="info">
          <p>
            This is how other members see you
            {profile.visibility === "public"
              ? " in discovery."
              : profile.visibility === "unlisted"
                ? " when they open your link — you are hidden from discovery."
                : " — and nobody else can see it while your profile is private."}
          </p>
        </Alert>
      ) : (
        <p className="text-sm text-slate-500">
          Looking for more people like {profile.displayName.split(" ")[0]}?{" "}
          <Link href="/discover" className="font-medium text-brand-800 underline">
            Open discovery
          </Link>{" "}
          and filter by the skills you share.
        </p>
      )}
    </div>
  );
}

function ProfileFallback() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Skeleton className="h-56 w-full rounded-xl" />
      <Skeleton className="h-4 w-72" />
    </div>
  );
}
