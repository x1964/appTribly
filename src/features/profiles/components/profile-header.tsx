import type { ReactNode } from "react";
import { CalendarDays, Code2, EyeOff, Globe, Lock, MapPin } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { experienceLabel, goalLabel, interestLabel, roleLabel, visibilityLabel } from "@/lib/labels";
import type { ProfileDetail } from "@/types/domain";

/**
 * The profile header shown on /members/[username].
 *
 * `actions` is supplied by the page (edit, block, report controls), which keeps
 * the header a pure presentation component.
 *
 * Layout is one breakpoint decision, not a pile of `sm:` patches: below `sm` the
 * avatar sits on its own line and the identity block takes the full width, so a
 * long display name and its badges have room to breathe instead of being
 * squeezed into whatever the avatar left over. Actions become full-width rows
 * for the same reason — two side-by-side buttons labelled "Block" and "Report"
 * are the difference between a comfortable tap and a mis-tap. From `sm` up it is
 * the conventional avatar-left, actions-right row.
 */
export function ProfileHeader({
  profile,
  relationship,
  actions,
}: {
  profile: ProfileDetail;
  /**
   * The relationship controls, supplied by the page: the friend control and the
   * follow control, in whatever combination this database can support. They sit
   * with the identity block rather than in `actions` on purpose — both are
   * actions a member takes *about this person*, while `actions` holds the ones
   * about the page itself (block, report, edit), and two buttons that opposite
   * should not be one mis-tap apart in a row.
   */
  relationship?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
        <Avatar name={profile.displayName} src={profile.avatarUrl} size="xl" />

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight break-words text-balance text-slate-900 sm:text-2xl">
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

          <p className="text-sm break-all text-slate-500">@{profile.username}</p>

          <ul className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
            <li>{roleLabel(profile.primaryRole)}</li>
            <li>{experienceLabel(profile.experienceLevel)}</li>
            {profile.city ? (
              <li className="flex items-center gap-1.5">
                <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
                <span className="break-words">{profile.city}</span>
              </li>
            ) : null}
            <li className="flex items-center gap-1.5 text-slate-500">
              <CalendarDays aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
              Joined <LocalDateTime value={profile.createdAt} mode="date" />
            </li>
          </ul>

          {relationship ? <div className="mt-3 flex flex-col gap-3">{relationship}</div> : null}
        </div>

        {actions ? (
          <div className="flex w-full shrink-0 flex-col gap-2 sm:ms-auto sm:w-auto sm:flex-row sm:items-center">
            {actions}
          </div>
        ) : null}
      </div>

      {profile.bio ? (
        <p className="max-w-3xl text-sm leading-relaxed whitespace-pre-line text-slate-700">
          {profile.bio}
        </p>
      ) : (
        <p className="text-sm italic text-slate-400">This member has not written a bio yet.</p>
      )}

      <div className="flex flex-col gap-5 border-t border-slate-100 pt-5">
        {profile.skillNames.length > 0 ? (
          <DetailGroup title="Skills">
            {profile.skillNames.map((skill) => (
              <Badge key={skill} tone="brand">
                {skill}
              </Badge>
            ))}
          </DetailGroup>
        ) : null}

        {profile.interests.length > 0 ? (
          <DetailGroup title="Interests">
            {profile.interests.map((interest) => (
              <Badge key={interest} tone="outline">
                {interestLabel(interest)}
              </Badge>
            ))}
          </DetailGroup>
        ) : null}

        {profile.collaborationGoals.length > 0 ? (
          <DetailGroup title="Open to">
            {profile.collaborationGoals.map((goal) => (
              <Badge key={goal} tone="info">
                {goalLabel(goal)}
              </Badge>
            ))}
          </DetailGroup>
        ) : null}

        {profile.portfolioUrl || profile.githubUrl ? (
          <DetailGroup title="Links">
            {profile.portfolioUrl ? (
              <ExternalLink href={profile.portfolioUrl} icon={<Globe aria-hidden="true" />}>
                Website
              </ExternalLink>
            ) : null}
            {profile.githubUrl ? (
              <ExternalLink href={profile.githubUrl} icon={<Code2 aria-hidden="true" />}>
                GitHub
              </ExternalLink>
            ) : null}
          </DetailGroup>
        ) : null}
      </div>
    </header>
  );
}

/** A labelled row of chips. Skills, interests, goals and links all use it. */
function DetailGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{title}</h2>
      <div className="mt-2 flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

/**
 * A member's own link, out to somewhere off-site.
 *
 * `rel="noopener noreferrer nofollow"` on every one of them: `noopener` so the
 * opened page cannot reach back into this tab, and `nofollow` so a link a member
 * typed into their own profile does not pass endorsement on to whatever they
 * pointed at. Drawn as a bordered row rather than an underline because a
 * 44px-tall target is the difference between usable and not on a phone.
 */
function ExternalLink({
  href,
  icon,
  children,
}: {
  href: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50"
    >
      <span className="text-slate-500 [&>svg]:size-4">{icon}</span>
      {children}
    </a>
  );
}