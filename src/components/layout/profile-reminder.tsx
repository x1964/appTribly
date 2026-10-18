import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getViewer } from "@/features/auth/queries";

/**
 * Nudges a member who signed up but never finished their profile: discovery,
 * tribes and sessions are all much less useful without the basics.
 */
export async function ProfileReminder() {
  const viewer = await getViewer();
  const profile = viewer.profile;

  if (!profile || profile.onboarding_completed_at) return null;

  return (
    <div className="border-b border-brand-200 bg-brand-50">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-4 py-2.5 text-sm text-brand-900 sm:px-6">
        <span className="font-medium">Finish your profile to get more out of Tribly.</span>
        <span className="text-brand-800/80">
          Add your skills and what you want to collaborate on.
        </span>
        <Link
          href="/onboarding"
          className="ml-auto inline-flex items-center gap-1 font-medium underline underline-offset-2"
        >
          Continue setup
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </div>
  );
}
