import type { ReactNode } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Briefcase,
  CalendarDays,
  EyeOff,
  Lock,
  MapPin,
  Sparkles,
} from "lucide-react";
import { profileLocation } from "@/lib/location";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ProfileTabLink } from "@/features/profiles/components/profile-panel";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { goalLabel, visibilityLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { ProfileDetail } from "@/types/domain";

/** One number in the identity card. */
export interface ProfileStat {
  label: string;
  value: number;
  icon: ReactNode;
  /**
   * Where the number leads, when there is a list behind it. Omitted when the
   * count is shown without a destination — a link that goes nowhere is worse
   * than plain text.
   */
  href?: string;
  /**
   * The profile section the number belongs to. When present the tile opens that
   * section in place instead of loading the page again.
   */
  tab?: string;
}

/** One section of the profile beside the identity card. */
export interface ProfileCardTab {
  id: string;
  label: string;
  /**
   * The address that opens this section on its own. Kept on the control so a
   * new-tab click, or a visitor without JavaScript, lands on the right section;
   * an ordinary click switches in place and does not navigate.
   */
  href: string;
  icon?: ReactNode;
  /**
   * The real number behind the section, when the page already read one. Omitted
   * rather than drawn as zero when the count is unknown or could be a floor.
   */
  count?: number;
}

interface ProfileCardProps {
  profile: ProfileDetail;
  relationship?: ReactNode;
  actions?: ReactNode;
  stats?: ProfileStat[];
}

/**
 * The identity column of a member's profile.
 *
 * The page is two columns from `xl` up: this card stays beside the member's
 * writing instead of pushing it down the screen, which is the shape a
 * professional profile is read in — who they are on the left, what they have
 * published on the right. Below `xl` the two columns stack, and the card is the
 * whole width.
 *
 * Everything it shows is a field of `v_profile_detail`: the face, the name, the
 * occupation, the saved place, the joined date, the derived zodiac sign and the
 * real counts the page could read. A fact the database does not have is omitted
 * rather than drawn as an empty row, and the counted figures are passed in by
 * the page because it is the surface that knows which reads succeeded.
 *
 * The green cover is drawn here, not uploaded: the product has no profile
 * header image, so a decorative band gives the face something to sit on without
 * pretending the member picked artwork. It is a token gradient (`brand-950` to
 * `brand-600`), with the dot grid and glow drawn in CSS.
 *
 * The component is server-rendered and owns no permissions: `relationship` and
 * `actions` are supplied by the page, which is where the viewer's own rights
 * live.
 */
export function ProfileCard({
  profile,
  relationship,
  actions,
  stats = [],
}: ProfileCardProps) {
  const zodiac = profile.zodiac;
  const place = profileLocation(profile.country, profile.city);

  return (
    <Card>
      {/*
        The cover is decorative only, so it is hidden from assistive technology.
        It lives inside its own `overflow-hidden` box rather than the card: the
        focus timer opens a panel from the action row, and a clipped card would
        crop it.
      */}
      <div
        aria-hidden="true"
        className="relative h-24 overflow-hidden rounded-t-2xl bg-linear-to-br from-brand-950 via-brand-800 to-brand-600 sm:h-28"
      >
        <div className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:14px_14px]" />
        <div className="absolute -top-10 -right-8 size-32 rounded-full bg-brand-400/30 blur-2xl" />
      </div>

      <div className="px-5 pb-5">
        <div className="-mt-14 flex items-end gap-3">
          <span className="inline-flex shrink-0 rounded-full border-4 border-white bg-white shadow-[0_18px_40px_rgba(15,23,42,0.18)]">
            <Avatar name={profile.displayName} src={profile.avatarUrl} size="2xl" />
          </span>
        </div>

        <div className="mt-3">
          <h1 className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 text-[22px] leading-tight font-black tracking-[-0.02em] break-words text-slate-950">
            <span>{profile.displayName}</span>
            {profile.isVerified ? (
              <span
                role="img"
                aria-label="Verified account"
                className="inline-flex translate-y-px items-center text-brand-700"
              >
                <BadgeCheck
                  aria-hidden="true"
                  className="size-5 shrink-0"
                  strokeWidth={2.25}
                />
              </span>
            ) : null}
          </h1>

          <p className="mt-0.5 text-sm font-medium break-all text-slate-500">
            @{profile.username}
          </p>

          {profile.isSelf ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Badge tone="brand">You</Badge>
              {profile.visibility !== "public" ? (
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
          ) : null}

          {profile.occupation ? (
            <p className="mt-3 flex items-start gap-2 text-[15px] font-medium text-slate-700">
              <Briefcase
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-slate-400"
              />
              <span className="break-words">{profile.occupation}</span>
            </p>
          ) : null}

          {place ? (
            <p className="mt-1.5 flex items-start gap-2 text-sm text-slate-500">
              <MapPin
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-slate-400"
              />
              <span className="break-words">{place}</span>
            </p>
          ) : null}
        </div>

        {profile.bio ? (
          <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-slate-600">
            {profile.bio}
          </p>
        ) : profile.isSelf ? null : (
          <p className="mt-3 text-sm text-slate-500 italic">
            This member hasn&apos;t written a bio yet.
          </p>
        )}

        {relationship ? (
          <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4">
            {relationship}
          </div>
        ) : null}

        {actions ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
            {actions}
          </div>
        ) : null}

        {/* Real counts only: the page omits a figure it cannot read. */}
        {stats.length > 0 ? (
          <ul className="mt-4 grid grid-cols-2 gap-2">
            {stats.map((stat, index) => {
              const oddLast = stats.length % 2 === 1 && index === stats.length - 1;
              const body = (
                <>
                  <span className="text-2xl leading-none font-black tracking-tight tabular-nums text-slate-950">
                    {stat.value.toLocaleString("en-US")}
                  </span>
                  <span className="mt-1.5 flex items-center gap-1.5 text-[10px] leading-none font-semibold tracking-[0.08em] text-slate-500 uppercase">
                    <span
                      aria-hidden="true"
                      className="text-slate-400 [&>svg]:size-3.5"
                    >
                      {stat.icon}
                    </span>
                    {stat.label}
                  </span>
                </>
              );
              const cell =
                "flex flex-col rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-3 transition-colors";

              return (
                <li key={stat.label} className={cn(oddLast && "col-span-2")}>
                  {stat.href && stat.tab ? (
                    <ProfileTabLink
                      tab={stat.tab}
                      href={stat.href}
                      className={cn(cell, "hover:border-slate-300 hover:bg-slate-100")}
                    >
                      {body}
                    </ProfileTabLink>
                  ) : stat.href ? (
                    <Link
                      href={stat.href}
                      className={cn(cell, "hover:border-slate-300 hover:bg-slate-100")}
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className={cell}>{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}

        {/* The two dates that are facts about the member, not their writing. */}
        <dl className="mt-4 flex flex-col gap-1.5 border-t border-slate-100 pt-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="flex items-center gap-1.5 text-slate-500">
              <CalendarDays
                aria-hidden="true"
                className="size-3.5 shrink-0 text-slate-400"
              />
              Joined
            </dt>
            <dd className="font-medium text-slate-700">
              <LocalDateTime value={profile.createdAt} mode="date" />
            </dd>
          </div>

          {zodiac ? (
            <div className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-1.5 text-slate-500">
                <Sparkles
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-slate-400"
                />
                Zodiac
              </dt>
              <dd className="font-medium text-slate-700">
                {zodiac.sign}
                <span className="sr-only"> (born {zodiac.range})</span>
              </dd>
            </div>
          ) : null}
        </dl>

        {/* What they are open to. */}
        {profile.collaborationGoals.length > 0 ? (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <h2 className="text-[11px] font-semibold tracking-[0.08em] text-slate-500 uppercase">
              Open to
            </h2>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {profile.collaborationGoals.map((goal) => (
                <li key={goal}>
                  <Badge tone="info">{goalLabel(goal)}</Badge>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
