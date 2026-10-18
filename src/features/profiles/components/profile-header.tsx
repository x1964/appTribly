import type { ReactNode } from "react";
import { CalendarDays, Code2, EyeOff, Globe, Lock, MapPin } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { experienceLabel, goalLabel, interestLabel, roleLabel, visibilityLabel } from "@/lib/labels";
import type { ProfileDetail } from "@/types/domain";

/**
 * The profile header shown on /members/[username].
 *
 * `actions` is supplied by the page (friend/block/report controls), which keeps
 * the header a pure presentation component.
 */
export function ProfileHeader({
  profile,
  actions,
}: {
  profile: ProfileDetail;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-start gap-4">
        <Avatar name={profile.displayName} src={profile.avatarUrl} size="lg" />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {profile.displayName}
            </h1>
            {profile.isSelf ? <Badge tone="brand">You</Badge> : null}
            {profile.isSelf && profile.visibility !== "public" ? (
              <Badge tone="warning">
                {profile.visibility === "private" ? (
                  <Lock aria-hidden="true" className="size-3" />
                ) : (
                  <EyeOff aria-hidden="true" className="size-3" />
                )}
                {visibilityLabel(profile.visibility)}
              </Badge>
            ) : null}
          </div>

          <p className="text-sm text-slate-500">@{profile.username}</p>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
            <span>{roleLabel(profile.primaryRole)}</span>
            <span>{experienceLabel(profile.experienceLevel)}</span>
            {profile.city ? (
              <span className="flex items-center gap-1.5">
                <MapPin aria-hidden="true" className="size-3.5" />
                {profile.city}
              </span>
            ) : null}
            <span className="flex items-center gap-1.5 text-xs text-slate-500">
              <CalendarDays aria-hidden="true" className="size-3.5" />
              Joined {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(
                new Date(profile.createdAt),
              )}
            </span>
          </div>
        </div>

        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>

      {profile.bio ? (
        <p className="max-w-3xl text-sm leading-relaxed text-slate-700">{profile.bio}</p>
      ) : (
        <p className="text-sm italic text-slate-400">This member has not written a bio yet.</p>
      )}

      <div className="flex flex-col gap-4 border-t border-slate-100 pt-5">
        {profile.skillNames.length > 0 ? (
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Skills</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {profile.skillNames.map((skill) => (
                <Badge key={skill} tone="brand">
                  {skill}
                </Badge>
              ))}
            </div>
          </div>
        ) : null}

        {profile.interests.length > 0 ? (
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Interests
            </h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {profile.interests.map((interest) => (
                <Badge key={interest} tone="outline">
                  {interestLabel(interest)}
                </Badge>
              ))}
            </div>
          </div>
        ) : null}

        {profile.collaborationGoals.length > 0 ? (
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Open to
            </h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {profile.collaborationGoals.map((goal) => (
                <Badge key={goal} tone="info">
                  {goalLabel(goal)}
                </Badge>
              ))}
            </div>
          </div>
        ) : null}

        {profile.portfolioUrl || profile.githubUrl ? (
          <div className="flex flex-wrap gap-3 text-sm">
            {profile.portfolioUrl ? (
              <a
                href={profile.portfolioUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-1.5 font-medium text-brand-800 underline"
              >
                <Globe aria-hidden="true" className="size-4" />
                Website
              </a>
            ) : null}
            {profile.githubUrl ? (
              <a
                href={profile.githubUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-1.5 font-medium text-brand-800 underline"
              >
                <Code2 aria-hidden="true" className="size-4" />
                GitHub
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  );
}
