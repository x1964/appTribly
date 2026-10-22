"use client";

import { useState } from "react";
import Link from "next/link";
import { Building2, MessageCircle, Search, Users } from "lucide-react";
import { AuthorPosts } from "@/features/feed/components/author-posts";
import { InterestsCard } from "@/features/profiles/components/interests-card";
import { ProfileFavorites } from "@/features/favorites/components/profile-favorites";
import { Skeleton } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";
import type { TribeSummary } from "@/types/domain";

type ProfileTab = "posts" | "about" | "tribes" | "activity";

interface ProfileTabContentProps {
  profile: {
    id: string;
    username: string;
    displayName: string;
    isSelf: boolean;
    interests: string[];
  };
  page: number;
  activeTab: ProfileTab;
  ownTribes: { items: TribeSummary[]; total: number; failed: boolean };
}

const TABS = [
  { id: "posts" as ProfileTab, label: "Posts", icon: <MessageCircle aria-hidden="true" className="size-4" /> },
  { id: "about" as ProfileTab, label: "About", icon: <Users aria-hidden="true" className="size-4" /> },
  { id: "tribes" as ProfileTab, label: "Tribes", icon: <Building2 aria-hidden="true" className="size-4" /> },
  { id: "activity" as ProfileTab, label: "Activity", icon: <Search aria-hidden="true" className="size-4" /> },
] as const;

export function ProfileTabContent({
  profile,
  page,
  activeTab: initialTab,
  ownTribes,
}: ProfileTabContentProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>(initialTab);

  return (
    <div className="flex flex-col gap-4">
      {/* Tab navigation (client-side) */}
      <nav
        className="flex flex-wrap items-center gap-1 border-t border-slate-100 pt-4"
        role="tablist"
        aria-label="Profile sections"
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`panel-${tab.id}`}
            id={`tab-${tab.id}`}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "relative flex items-center gap-1.5 py-3 px-2 text-sm font-medium transition-colors rounded-lg",
              activeTab === tab.id
                ? "text-brand-700 bg-brand-50/50"
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-50",
            )}
          >
            <span aria-hidden="true">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </nav>

      {/* Tab panels */}
      <div id={`panel-${activeTab}`} role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
        {activeTab === "posts" && (
          <Suspense fallback={<PostsFallback />}>
            <AuthorPosts
              authorId={profile.id}
              username={profile.username}
              displayName={profile.displayName}
              isSelf={profile.isSelf}
              page={page}
            />
          </Suspense>
        )}

        {activeTab === "about" && (
          <Suspense fallback={<AboutFallback />}>
            <AboutTab profile={profile} />
          </Suspense>
        )}

        {activeTab === "tribes" && (
          <Suspense fallback={<TribesFallback />}>
            <TribesTab ownTribes={ownTribes} />
          </Suspense>
        )}

        {activeTab === "activity" && (
          <Suspense fallback={<ActivityFallback />}>
            <ActivityTab />
          </Suspense>
        )}
      </div>
    </div>
  );
}

import { Suspense } from "react";

/** Tab: About — interests and favorites shelves */
function AboutTab({ profile }: { profile: { id: string; isSelf: boolean; interests: string[] } }) {
  return (
    <div className="divide-y divide-slate-100">
      <InterestsCard interests={profile.interests} isSelf={profile.isSelf} />
      <ProfileFavorites profileId={profile.id} isSelf={profile.isSelf} />
    </div>
  );
}

/** Tab: Tribes — member's tribes */
function TribesTab({ ownTribes }: { ownTribes: { items: TribeSummary[]; total: number; failed: boolean } }) {
  if (ownTribes.failed || !ownTribes.items?.length) {
    return (
      <div className="py-12 text-center">
        <Building2 className="mx-auto h-12 w-12 text-slate-300" />
        <h3 className="mt-3 text-lg font-medium text-slate-900">No tribes yet</h3>
        <p className="mt-1 text-slate-500">
          {ownTribes.failed
            ? "Could not load tribes."
            : "This member hasn't joined any tribes."}
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {ownTribes.items.map((tribe) => (
        <Link
          key={tribe.id}
          href={`/tribes/${tribe.slug}`}
          className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-brand-300 hover:shadow-md"
        >
          <div className="flex items-center gap-3">
            <div className="grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-700">
              <Building2 aria-hidden="true" className="size-6" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-slate-900 truncate">{tribe.name}</h3>
              <p className="text-sm text-slate-500">@{tribe.slug}</p>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}

/** Tab: Activity — placeholder for future activity feed */
function ActivityTab() {
  return (
    <div className="py-12 text-center">
      <Search className="mx-auto h-12 w-12 text-slate-300" />
      <h3 className="mt-3 text-lg font-medium text-slate-900">Activity feed</h3>
      <p className="mt-1 text-slate-500">
        Recent likes, comments, tribe joins, and session RSVPs will appear here.
      </p>
    </div>
  );
}

function PostsFallback() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-6 w-28" />
      {[0, 1].map((key) => (
        <Skeleton key={key} className="h-40 w-full rounded-2xl" />
      ))}
    </div>
  );
}

function AboutFallback() {
  return (
    <div className="px-4 py-4 sm:px-6 sm:py-5">
      <Skeleton className="h-3 w-32" />
      <div className="mt-3 flex flex-wrap gap-1.5">
        {[0, 1, 2, 3, 4].map((key) => (
          <Skeleton key={key} className="h-6 w-20 rounded-full" />
        ))}
      </div>
      <Skeleton className="mt-6 h-4 w-full max-w-72" />
      <div className="mt-3 grid grid-cols-5 gap-2 sm:gap-3">
        {[0, 1, 2, 3, 4].map((key) => (
          <Skeleton key={key} className="aspect-[2/3] w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

function TribesFallback() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {[0, 1].map((key) => (
        <Skeleton key={key} className="h-32 w-full rounded-xl border" />
      ))}
    </div>
  );
}

function ActivityFallback() {
  return <Skeleton className="h-32 w-full rounded-xl border" />;
}