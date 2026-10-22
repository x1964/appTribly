import type { ReactNode } from "react";
import { Briefcase, CalendarDays, EyeOff, Lock, MapPin, Sparkles } from "lucide-react";
import { zodiacFor } from "@/features/profiles/rules";
import { countryLabel } from "@/lib/countries";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { goalLabel, visibilityLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { ProfileDetail } from "@/types/domain";

export interface ProfileStat {
  label: string;
  value: number;
  icon: ReactNode;
  href?: string;
}

interface ProfileCardProps {
  profile: ProfileDetail;
  relationship?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  stats?: ProfileStat[];
  /** Tab navigation for the profile sections. */
  tabs?: {
    tabs: Array<{ id: string; label: string; icon?: ReactNode; count?: number }>;
    activeTab: string;
    onTabChange: (tabId: string) => void;
  };
}

/**
 * Professional profile card with cover image, stats, and tabbed sections.
 *
 * The card is one cohesive object: cover banner → avatar/name/bio → stats → tabs → shelves.
 * `children` are the tab panels supplied by the page.
 * `relationship` and `actions` are controls for the viewer (follow/friend, edit/block/report).
 */
export function ProfileCard({
  profile,
  relationship,
  actions,
  children,
  stats = [],
  tabs,
}: ProfileCardProps) {
  const hasDetails = profile.collaborationGoals.length > 0;
  const zodiac = zodiacFor(profile.birthDate);
  const country = countryLabel(profile.country);
  const place = [profile.city, country].filter(Boolean).join(", ");

  return (
    <Card className="overflow-hidden">
      {/* Cover banner */}
      {profile.coverUrl ? (
        <div className="relative h-48 sm:h-56 w-full bg-slate-100">
          <img
            src={profile.coverUrl}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
        </div>
      ) : (
        <div className="relative h-48 sm:h-56 w-full bg-linear-to-br from-brand-400 via-brand-500 to-teal-500" />
      )}

      <header className="flex flex-col items-center gap-4 -mt-12 px-4 pb-6 sm:px-6">
        {/* Avatar overlapping cover */}
        <span className="inline-flex rounded-full bg-white p-1.5 ring-4 ring-white shadow-xl">
          <Avatar name={profile.displayName} src={profile.avatarUrl} size="xl" className="size-24" />
        </span>

        {/* Name, handle, badges */}
        <div className="flex flex-col items-center gap-1 text-center">
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-balance break-words text-slate-900 sm:text-3xl">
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

          <p className="text-base break-all text-slate-500 font-medium">@{profile.username}</p>
        </div>

        {/* Bio */}
        {profile.bio ? (
          <p className="max-w-2xl text-base leading-relaxed whitespace-pre-line text-slate-600 text-center sm:text-left max-w-xl">
            {profile.bio}
          </p>
        ) : (
          <p className="text-sm text-slate-400 italic text-center">This member hasn&apos;t written a bio yet.</p>
        )}

        {/* Meta pills: occupation, location, zodiac, joined */}
        <ul className="flex flex-wrap items-center justify-center gap-1.5 text-sm text-slate-600 w-full max-w-2xl">
          {profile.occupation ? (
            <li className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-3 py-1 ring-1 ring-slate-200 shadow-sm">
              <Briefcase aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
              <span className="break-words font-medium">{profile.occupation}</span>
            </li>
          ) : null}
          {place ? (
            <li className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-3 py-1 ring-1 ring-slate-200 shadow-sm">
              <MapPin aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
              <span className="break-words font-medium">{place}</span>
            </li>
          ) : null}
          {zodiac ? (
            <li className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-3 py-1 ring-1 ring-slate-200 shadow-sm">
              <Sparkles aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
              <span className="font-medium">{zodiac.sign}</span>
              <span className="sr-only">(birth {zodiac.range})</span>
            </li>
          ) : null}
          <li className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-3 py-1 text-slate-500 ring-1 ring-slate-200">
            <CalendarDays aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
            Joined <LocalDateTime value={profile.createdAt} mode="date" />
          </li>
        </ul>

        {/* Stats row */}
        {stats.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-4 w-full max-w-3xl mt-2 pt-2 border-t border-slate-100">
            {stats.map((stat) => (
              <a
                key={stat.label}
                href={stat.href ?? "#"}
                className={cn(
                  "flex flex-col items-center gap-0.5 text-center transition-colors hover:text-brand-700",
                  stat.href ? "cursor-pointer" : "cursor-default",
                )}
                onClick={(e) => { if (!stat.href) e.preventDefault(); }}
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-50 text-slate-500">
                  {stat.icon}
                </span>
                <span className="text-xl font-bold text-slate-900 tabular-nums">{stat.value.toLocaleString()}</span>
                <span className="text-xs text-slate-500 font-medium">{stat.label}</span>
              </a>
            ))}
          </div>
        )}

        {/* Relationship controls (follow/friend) */}
        {relationship ? (
          <div className="mt-2 flex w-full max-w-3xl flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-center">
            {relationship}
          </div>
        ) : null}

        {/* Page actions (edit/block/report) */}
        {actions ? (
          <div className="flex w-full max-w-3xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-center">
            {actions}
          </div>
        ) : null}

        {/* Collaboration goals */}
        {hasDetails ? (
          <div className="mt-4 flex w-full max-w-3xl flex-col items-center gap-4 pt-4 border-t border-slate-100">
            {profile.collaborationGoals.length > 0 ? (
              <div className="w-full">
                <h2 className="text-[11px] font-semibold tracking-[0.09em] text-slate-400 uppercase text-center sm:text-left mb-2">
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
          </div>
        ) : null}

        {/* Tab navigation */}
        {tabs && tabs.tabs.length > 0 && (
          <nav
            className="mt-4 flex w-full max-w-3xl items-center gap-1 border-t border-slate-100 pt-4"
            role="tablist"
            aria-label="Profile sections"
          >
            {tabs.tabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={tabs.activeTab === tab.id}
                aria-controls={`panel-${tab.id}`}
                id={`tab-${tab.id}`}
                onClick={() => tabs.onTabChange(tab.id)}
                className={cn(
                  "relative flex items-center gap-1.5 py-3 px-2 text-sm font-medium transition-colors rounded-lg",
                  tabs.activeTab === tab.id
                    ? "text-brand-700 bg-brand-50/50"
                    : "text-slate-500 hover:text-slate-700 hover:bg-slate-50",
                )}
              >
                {tab.icon && <span aria-hidden="true">{tab.icon}</span>}
                {tab.label}
                {tab.count !== undefined && (
                  <span className={cn(
                    "ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-semibold",
                    tabs.activeTab === tab.id
                      ? "bg-brand-100 text-brand-800"
                      : "bg-slate-100 text-slate-500",
                  )}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* Tab panels */}
      <div className="border-t border-slate-100">
        {children}
      </div>
    </Card>
  );
}