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
import { zodiacFor } from "@/features/profiles/rules";
import { countryLabel } from "@/lib/countries";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { goalLabel, visibilityLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { ProfileDetail } from "@/types/domain";

/** One number in the identity header. */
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
}

/** One section of the profile below the header. */
export interface ProfileCardTab {
  id: string;
  label: string;
  /** Full address, so the tab survives a refresh and the back button. */
  href: string;
  icon?: ReactNode;
}

interface ProfileCardProps {
  profile: ProfileDetail;
  relationship?: ReactNode;
  actions?: ReactNode;
  /**
   * The section of the profile being shown. The card renders the panel itself
   * through `children`, so the header and the section cannot drift apart.
   */
  children?: ReactNode;
  stats?: ProfileStat[];
  tabs?: ProfileCardTab[];
  activeTab?: string;
}

/**
 * The profile header and the shelves underneath it.
 *
 * The card is one object — who the member is at the top, what they picked and
 * what they like underneath — so the chrome belongs here rather than around
 * several separate cards. `children` is the active section, supplied by the
 * page because it comes from three features; the page also supplies
 * `relationship` and `actions`, which keeps this component free of permissions
 * and mutations.
 *
 * The identity block is centred, in the manner of the design reference: the
 * face is the subject, the name sits under it, and the facts and counts form a
 * single centred line rather than a left-aligned header with a competing
 * action column. On a phone that is the only sensible arrangement; on a wide
 * screen it keeps the page a readable column instead of stretching a short
 * biography across four hundred pixels.
 *
 * Everything here renders on the server: tabs are links, not click handlers, so
 * the section is part of the URL and the page needs no client state.
 */
export function ProfileCard({
  profile,
  relationship,
  actions,
  children,
  stats = [],
  tabs = [],
  activeTab,
}: ProfileCardProps) {
  const zodiac = zodiacFor(profile.birthDate);
  const country = countryLabel(profile.country);
  const place = [profile.city, country].filter(Boolean).join(", ");

  return (
    <Card className="overflow-hidden">
      {/*
        A soft cover rather than a flat colour bar: it gives the avatar
        something to sit on without pretending the member uploaded a header
        image. Decorative only, so it is hidden from assistive technology.
      */}
      <div
        aria-hidden="true"
        className="relative h-24 overflow-hidden bg-linear-to-b from-brand-50 via-brand-50/50 to-white sm:h-28"
      >
        <div className="absolute top-0 left-1/2 h-44 w-[min(90%,34rem)] -translate-x-1/2 rounded-full bg-brand-400/15 blur-3xl" />
      </div>

      <header className="relative -mt-14 px-4 pb-5 sm:-mt-16 sm:px-6">
        <div className="flex flex-col items-center text-center">
          <span className="inline-flex rounded-full border-4 border-white bg-white shadow-[0_16px_40px_rgba(15,23,42,0.14)]">
            <Avatar name={profile.displayName} src={profile.avatarUrl} size="2xl" />
          </span>

          <div className="mt-3 flex max-w-full flex-col items-center gap-1.5">
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5">
              <h1 className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-1.5 text-[24px] leading-tight font-black tracking-[-0.02em] break-words text-slate-900 sm:text-[26px]">
                <span>{profile.displayName}</span>
                {profile.isVerified ? (
                  <span
                    role="img"
                    aria-label="Verified account"
                    className="relative inline-flex translate-y-px items-center text-brand-700"
                  >
                    <BadgeCheck
                      aria-hidden="true"
                      className="size-5 shrink-0"
                      strokeWidth={2.25}
                    />
                  </span>
                ) : null}
              </h1>
            </div>

            <p className="text-sm font-medium break-all text-slate-500">
              @{profile.username}
            </p>

            {profile.isSelf ? (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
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
            ) : null}
          </div>

          {profile.bio ? (
            <p className="mx-auto mt-4 max-w-lg text-[15px] leading-relaxed whitespace-pre-line text-slate-600">
              {profile.bio}
            </p>
          ) : profile.isSelf ? null : (
            <p className="mt-4 text-sm text-slate-400 italic">
              This member hasn&apos;t written a bio yet.
            </p>
          )}

          {/* Facts: occupation, place, zodiac, joined. */}
          <ul className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm">
              {profile.occupation ? (
                <Fact icon={<Briefcase />}>
                  <span className="break-words">{profile.occupation}</span>
                </Fact>
              ) : null}
              {place ? (
                <Fact icon={<MapPin />}>
                  <span className="break-words">{place}</span>
                </Fact>
              ) : null}
              {zodiac ? (
                <Fact icon={<Sparkles />}>
                  {zodiac.sign}
                  <span className="sr-only"> (born {zodiac.range})</span>
                </Fact>
              ) : null}
              <Fact icon={<CalendarDays />} muted>
                Joined <LocalDateTime value={profile.createdAt} mode="date" />
              </Fact>
            </ul>

          {/* Real counts only: the page omits a figure it cannot read. */}
          {stats.length > 0 ? (
            <ul className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm">
              {stats.map((stat) => {
                const content = (
                  <>
                    <span aria-hidden="true" className="text-slate-400 [&>svg]:size-3.5">
                      {stat.icon}
                    </span>
                    <span className="font-semibold tabular-nums text-slate-700">
                      {stat.value.toLocaleString("en-US")}
                    </span>
                    <span className="text-xs font-medium text-slate-500">{stat.label}</span>
                  </>
                );

                return (
                  <li key={stat.label}>
                    {stat.href ? (
                      <Link
                        href={stat.href}
                        className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 ring-1 ring-slate-200/70 transition-colors hover:bg-slate-100 hover:ring-slate-300"
                      >
                        {content}
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 ring-1 ring-slate-200/70">
                        {content}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null}

          {/* The page's own controls: edit, share, block, report, focus. */}
          {actions ? (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {actions}
            </div>
          ) : null}

          {/* Relationship controls (connect / follow). */}
          {relationship ? (
            <div className="mt-4 flex flex-col items-stretch gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-center sm:gap-4">
              {relationship}
            </div>
          ) : null}

          {/* What they are open to. */}
          {profile.collaborationGoals.length > 0 ? (
            <div className="mt-4 border-t border-slate-100 pt-4">
              <h2 className="mb-2 text-[11px] font-semibold tracking-[0.09em] text-slate-400 uppercase">
                Open to
              </h2>
              <div className="flex flex-wrap justify-center gap-1.5">
                {profile.collaborationGoals.map((goal) => (
                  <Badge key={goal} tone="info">
                    {goalLabel(goal)}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </header>

      {/* Sections. Tabs are links so the active one lives in the URL. */}
      {tabs.length > 0 ? (
        <nav
          aria-label="Profile sections"
          className="border-y border-slate-100 bg-slate-50/60 px-2 sm:px-4"
        >
          <ul className="-mb-px flex items-center gap-0.5 overflow-x-auto [scrollbar-width:none] sm:justify-center sm:gap-1 [&::-webkit-scrollbar]:hidden">
            {tabs.map((tab) => {
              const active = tab.id === activeTab;
              return (
                <li key={tab.id}>
                  <Link
                    href={tab.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-1.5 border-b-2 px-2.5 py-3 text-[13px] font-medium whitespace-nowrap transition-colors sm:px-3 sm:text-sm",
                      active
                        ? "border-brand-600 text-brand-700"
                        : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800",
                    )}
                  >
                    {tab.icon ? (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "hidden sm:inline-flex",
                          active ? "text-brand-600" : "text-slate-400",
                        )}
                      >
                        {tab.icon}
                      </span>
                    ) : null}
                    {tab.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}

      <div className="min-h-24">{children}</div>
    </Card>
  );
}

/** One centred fact chip. The icon is decorative: the text says it. */
function Fact({
  icon,
  children,
  muted = false,
}: {
  icon: ReactNode;
  children: ReactNode;
  muted?: boolean;
}) {
  return (
    <li
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 font-semibold ring-1 ring-slate-200/70",
        muted ? "text-slate-500" : "text-slate-600",
      )}
    >
      <span aria-hidden="true" className="text-slate-400 [&>svg]:size-3.5">
        {icon}
      </span>
      {children}
    </li>
  );
}
