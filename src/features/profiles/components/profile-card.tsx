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
      {/* A thin brand strip stands in for a cover without claiming to be one. */}
      <div
        aria-hidden="true"
        className="h-16 w-full bg-linear-to-r from-brand-500 via-brand-400 to-teal-500 sm:h-20"
      />

      <header className="px-4 pb-5 sm:px-7">
        {/* Avatar + identity, with the page actions beside them on desktop. */}
        <div className="-mt-10 flex flex-col items-center gap-4 sm:-mt-12 sm:flex-row sm:items-end sm:gap-5">
          <span className="inline-flex shrink-0 rounded-full bg-white p-1 ring-4 ring-white">
            <Avatar name={profile.displayName} src={profile.avatarUrl} size="xl" />
          </span>

          <div className="flex min-w-0 flex-1 flex-col items-center gap-1 sm:items-start">
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 sm:justify-start">
              <h1 className="inline-flex max-w-full flex-wrap items-baseline gap-x-1.5 text-xl font-semibold tracking-tight text-balance break-words text-slate-900 sm:text-2xl">
                <span>{profile.displayName}</span>
                {profile.isVerified ? (
                  <span
                    role="img"
                    aria-label="Verified account"
                    className="relative inline-flex translate-y-px items-center text-brand-700"
                  >
                    <BadgeCheck
                      aria-hidden="true"
                      className="size-4 shrink-0 sm:size-[18px]"
                      strokeWidth={2.25}
                    />
                  </span>
                ) : null}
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

            <p className="text-sm font-medium break-all text-slate-500">@{profile.username}</p>
          </div>

          {actions ? (
            <div className="flex flex-wrap items-center justify-center gap-2 sm:w-auto sm:shrink-0">
              {actions}
            </div>
          ) : null}
        </div>

        {/* Bio */}
        {profile.bio ? (
          <p className="mx-auto mt-4 max-w-2xl text-center text-sm leading-relaxed whitespace-pre-line text-slate-600 sm:mx-0 sm:text-left sm:text-[15px]">
            {profile.bio}
          </p>
        ) : profile.isSelf ? null : (
          <p className="mt-4 text-center text-sm italic text-slate-400 sm:text-left">
            This member hasn&apos;t written a bio yet.
          </p>
        )}

        {/* Facts: occupation, place, zodiac, joined */}
        <ul className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-sm text-slate-600 sm:justify-start">
          {profile.occupation ? (
            <li className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 ring-1 ring-slate-200">
              <Briefcase aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
              <span className="break-words font-medium">{profile.occupation}</span>
            </li>
          ) : null}
          {place ? (
            <li className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 ring-1 ring-slate-200">
              <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
              <span className="break-words font-medium">{place}</span>
            </li>
          ) : null}
          {zodiac ? (
            <li className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 ring-1 ring-slate-200">
              <Sparkles aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
              <span className="font-medium">{zodiac.sign}</span>
              <span className="sr-only">(birth {zodiac.range})</span>
            </li>
          ) : null}
          <li className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 text-slate-500 ring-1 ring-slate-200">
            <CalendarDays aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
            Joined <LocalDateTime value={profile.createdAt} mode="date" />
          </li>
        </ul>

        {/* Real counts only: the page omits a figure it cannot read. */}
        {stats.length > 0 ? (
          <dl className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 border-t border-slate-100 pt-4 sm:justify-start sm:gap-x-8">
            {stats.map((stat) => (
              <div key={stat.label} className="flex flex-col items-center gap-0.5 sm:items-start">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <span aria-hidden="true" className="text-slate-400">
                    {stat.icon}
                  </span>
                  {stat.label}
                </dt>
                <dd className="text-lg font-semibold tabular-nums text-slate-900">
                  {stat.href ? (
                    <Link
                      href={stat.href}
                      className="rounded underline-offset-4 hover:text-brand-700 hover:underline"
                    >
                      {stat.value.toLocaleString("en-US")}
                    </Link>
                  ) : (
                    stat.value.toLocaleString("en-US")
                  )}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}

        {/* Relationship controls (connect / follow) */}
        {relationship ? (
          <div className="mt-4 flex w-full flex-col items-stretch gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:flex-wrap sm:items-start sm:gap-4">
            {relationship}
          </div>
        ) : null}

        {/* What they are open to */}
        {profile.collaborationGoals.length > 0 ? (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <h2 className="mb-2 text-center text-[11px] font-semibold tracking-[0.09em] text-slate-400 uppercase sm:text-left">
              Open to
            </h2>
            <div className="flex flex-wrap justify-center gap-1.5 sm:justify-start">
              {profile.collaborationGoals.map((goal) => (
                <Badge key={goal} tone="info">
                  {goalLabel(goal)}
                </Badge>
              ))}
            </div>
          </div>
        ) : null}
      </header>

      {/* Sections. Tabs are links so the active one lives in the URL. */}
      {tabs.length > 0 ? (
        <nav aria-label="Profile sections" className="border-y border-slate-100 bg-slate-50/60 px-2 sm:px-5">
          <ul className="-mb-px flex items-center gap-1 overflow-x-auto">
            {tabs.map((tab) => {
              const active = tab.id === activeTab;
              return (
                <li key={tab.id}>
                  <Link
                    href={tab.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-1.5 border-b-2 px-3 py-3 text-sm font-medium whitespace-nowrap transition-colors",
                      active
                        ? "border-brand-600 text-brand-700"
                        : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800",
                    )}
                  >
                    {tab.icon ? (
                      <span aria-hidden="true" className="text-slate-400">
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
