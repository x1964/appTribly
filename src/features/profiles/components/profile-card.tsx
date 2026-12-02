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
import type { ProfileDetail } from "@/types/domain";

/** One number in the identity hero. */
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
   * The profile section the number belongs to. When present the figure opens
   * that section in place instead of loading the page again.
   */
  tab?: string;
}

/** One section of the profile beside the identity hero. */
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
 * The identity hero of a member's profile.
 *
 * One full-width card, read top to bottom like a social profile: the brand
 * cover, the face breaking its edge, the name and handle, the facts, the bio,
 * then the counted figures as a single centred strip rather than a grid of
 * tiles. Everything the member's sections sit under is a field of
 * `v_profile_detail` — a fact the database does not have is omitted rather
 * than drawn as an empty row.
 *
 * The cover is decorative only and drawn here, not uploaded: the product has
 * no profile header image, so a token gradient (`brand-950` to `brand-600`)
 * with a dot grid and a glow gives the face something to sit on without
 * pretending the member picked artwork.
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
    <Card className="overflow-hidden">
      {/*
        The cover is decorative only, so it is hidden from assistive technology.
      */}
      <div
        aria-hidden="true"
        className="relative h-36 overflow-hidden bg-linear-to-br from-brand-950 via-brand-800 to-brand-600 sm:h-44"
      >
        <div className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:14px_14px]" />
        <div className="absolute -top-12 -right-10 size-40 rounded-full bg-brand-400/30 blur-2xl" />
        <div className="absolute -bottom-14 left-1/4 size-32 rounded-full bg-brand-300/20 blur-2xl" />
      </div>

      <div className="px-5 pb-6 sm:px-8">
        <div className="-mt-14 flex justify-center sm:-mt-16">
          <span className="inline-flex shrink-0 rounded-full border-4 border-white bg-white shadow-[0_18px_40px_rgba(15,23,42,0.18)]">
            <Avatar name={profile.displayName} src={profile.avatarUrl} size="2xl" />
          </span>
        </div>

        <div className="mt-4 text-center">
          <h1 className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 text-2xl leading-tight font-black tracking-[-0.02em] break-words text-slate-950 sm:text-[28px]">
            <span>{profile.displayName}</span>
            {profile.isVerified ? (
              <span
                role="img"
                aria-label="Verified account"
                className="inline-flex translate-y-0.5 items-center text-brand-700"
              >
                <BadgeCheck
                  aria-hidden="true"
                  className="size-6 shrink-0"
                  strokeWidth={2.25}
                />
              </span>
            ) : null}
          </h1>

          <p className="mt-1 text-sm font-medium break-all text-slate-500">
            @{profile.username}
          </p>

          {profile.isSelf ? (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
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
            <p className="mt-3 flex items-center justify-center gap-2 text-[15px] font-medium text-slate-700">
              <Briefcase
                aria-hidden="true"
                className="size-4 shrink-0 text-slate-400"
              />
              <span className="break-words">{profile.occupation}</span>
            </p>
          ) : null}

          {place ? (
            <p className="mt-1.5 flex items-center justify-center gap-2 text-sm text-slate-500">
              <MapPin
                aria-hidden="true"
                className="size-4 shrink-0 text-slate-400"
              />
              <span className="break-words">{place}</span>
            </p>
          ) : null}
        </div>

        {profile.bio ? (
          <p className="mx-auto mt-4 max-w-xl text-center text-sm leading-relaxed whitespace-pre-line text-slate-600">
            {profile.bio}
          </p>
        ) : profile.isSelf ? null : (
          <p className="mt-4 text-center text-sm text-slate-500 italic">
            This member hasn&apos;t written a bio yet.
          </p>
        )}

        {/* Real counts only: the page omits a figure it cannot read. */}
        {stats.length > 0 ? (
          <ul className="mt-5 flex flex-wrap items-baseline justify-center gap-x-8 gap-y-3">
            {stats.map((stat) => {
              const body = (
                <>
                  <span className="text-2xl leading-none font-black tracking-tight tabular-nums text-slate-950">
                    {stat.value.toLocaleString("en-US")}
                  </span>
                  <span className="flex items-center gap-1 text-[11px] leading-none font-semibold tracking-[0.08em] text-slate-500 uppercase">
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
                "flex items-baseline gap-1.5 transition-colors hover:text-brand-800";

              return (
                <li key={stat.label}>
                  {stat.href && stat.tab ? (
                    <ProfileTabLink tab={stat.tab} href={stat.href} className={cell}>
                      {body}
                    </ProfileTabLink>
                  ) : stat.href ? (
                    <Link href={stat.href} className={cell}>
                      {body}
                    </Link>
                  ) : (
                    <div className="flex items-baseline gap-1.5">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}

        {relationship ? (
          <div className="mt-5 flex flex-col items-center gap-3 border-t border-slate-100 pt-5">
            {relationship}
          </div>
        ) : null}

        {actions ? (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 border-t border-slate-100 pt-5">
            {actions}
          </div>
        ) : null}

        {/* The facts that are not sections: one quiet line, centred. */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays
              aria-hidden="true"
              className="size-3.5 shrink-0 text-slate-400"
            />
            Joined <LocalDateTime value={profile.createdAt} mode="date" />
          </span>
          {zodiac ? (
            <>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-slate-400"
                />
                {zodiac.sign}
                <span className="sr-only"> (born {zodiac.range})</span>
              </span>
            </>
          ) : null}
        </div>

        {/* What they are open to. */}
        {profile.collaborationGoals.length > 0 ? (
          <div className="mt-4">
            <h2 className="text-center text-[11px] font-semibold tracking-[0.08em] text-slate-500 uppercase">
              Open to
            </h2>
            <ul className="mt-2 flex flex-wrap justify-center gap-1.5">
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
