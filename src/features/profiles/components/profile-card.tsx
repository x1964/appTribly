import type { ReactNode } from "react";
import { Briefcase, CalendarDays, Code2, EyeOff, Globe, Lock, MapPin, Sparkles } from "lucide-react";
import { zodiacFor } from "@/features/profiles/rules";
import { countryLabel } from "@/lib/countries";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { experienceLabel, goalLabel, roleLabel, visibilityLabel } from "@/lib/labels";
import type { ProfileDetail } from "@/types/domain";

/**
 * The profile card on /members/[username]: the identity block, and the shelves
 * the page hands it as children.
 *
 * The card is one object — who the member is at the top, what they picked and
 * what they like underneath — so the chrome belongs here rather than around five
 * separate cards. `children` are the sections (interests, then the four
 * favourites), supplied by the page because they come from three features; the
 * page also supplies `actions` and `relationship`, which keeps this component
 * free of permissions and mutations.
 *
 * Centred, because everything under the identity is read as one card about one
 * person, not as a document with a left margin. Only the name, the handle and
 * the meta line are centred: the bio keeps its own paragraph shape, because a
 * wall of centred prose is harder to read, and at `max-w-2xl` it sits under the
 * identity without competing with it.
 */
export function ProfileCard({
  profile,
  relationship,
  actions,
  children,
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
  /** The profile's shelves, in the order they are read. */
  children?: ReactNode;
}) {
  const hasDetails =
    profile.skillNames.length > 0 ||
    profile.collaborationGoals.length > 0 ||
    Boolean(profile.portfolioUrl || profile.githubUrl);

  const zodiac = zodiacFor(profile.birthDate);
  const country = countryLabel(profile.country);
  const place = [profile.city, country].filter(Boolean).join(", ");

  return (
    <Card className="overflow-hidden">
      <header className="flex flex-col items-center gap-3 bg-linear-to-b from-brand-50 to-white px-4 pt-6 pb-5 text-center sm:px-6">
        <span className="inline-flex rounded-full bg-white p-1 ring-2 ring-brand-300 shadow-xs">
          <Avatar name={profile.displayName} src={profile.avatarUrl} size="xl" />
        </span>

        <div className="flex flex-col items-center gap-0.5">
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-balance break-words text-slate-900 sm:text-2xl">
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
        </div>

        {profile.bio ? (
          <p className="max-w-2xl text-sm leading-relaxed whitespace-pre-line text-slate-600">
            {profile.bio}
          </p>
        ) : (
          <p className="text-sm text-slate-400 italic">This member has not written a bio yet.</p>
        )}

        {/*
          The reference draws the facts as separate white pills rather than as
          one run of text, so a long occupation or place wraps as its own chip
          instead of breaking the line around it.
        */}
        <ul className="flex flex-wrap items-center justify-center gap-1.5 text-xs text-slate-600">
          <li className="inline-flex max-w-full items-center rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">
            <span className="break-words">{roleLabel(profile.primaryRole)}</span>
          </li>
          <li className="inline-flex max-w-full items-center rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">
            <span className="break-words">{experienceLabel(profile.experienceLevel)}</span>
          </li>
          {profile.occupation ? (
            <li className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">
              <Briefcase aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
              <span className="break-words">{profile.occupation}</span>
            </li>
          ) : null}
          {place ? (
            <li className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">
              <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
              <span className="break-words">{place}</span>
            </li>
          ) : null}
          {zodiac ? (
            <li className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">
              <Sparkles aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
              <span>{zodiac.sign}</span>
              <span className="sr-only">
                (birth {zodiac.range})
              </span>
            </li>
          ) : null}
          <li className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-slate-500 ring-1 ring-slate-200">
            <CalendarDays aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
            Joined <LocalDateTime value={profile.createdAt} mode="date" />
          </li>
        </ul>

        {relationship ? (
          <div className="mt-1 flex w-full flex-col items-stretch gap-3 sm:items-center">
            {relationship}
          </div>
        ) : null}

        {actions ? (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-center">
            {actions}
          </div>
        ) : null}

        {hasDetails ? (
          <div className="mt-2 flex w-full flex-col items-center gap-4 pt-2">
            {profile.skillNames.length > 0 ? (
              <DetailGroup title="Skills">
                {profile.skillNames.map((skill) => (
                  <Badge key={skill} tone="brand">
                    {skill}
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
        ) : null}
      </header>

      {children}
    </Card>
  );
}

/** A labelled row of chips. Skills, goals and links all use it. */
function DetailGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <h2 className="text-[11px] font-semibold tracking-[0.09em] text-slate-400 uppercase">
        {title}
      </h2>
      <div className="flex flex-wrap justify-center gap-1.5">{children}</div>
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
