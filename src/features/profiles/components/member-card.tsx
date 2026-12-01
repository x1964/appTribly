import Link from "next/link";
import { MapPin, Sparkles } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { sharedInterestExplanation } from "@/features/discovery/rules";
import { FriendControl } from "@/features/friends/components/friend-control";
import { goalLabel, interestLabel } from "@/lib/labels";
import { profileLocation } from "@/lib/location";
import { excerpt } from "@/lib/utils";
import type { ProfileSummary } from "@/types/domain";
import { profileHref } from "@/lib/username";

const MAX_VISIBLE_INTERESTS = 3;

/**
 * One member in a list (Discover, tribe members, session participants).
 *
 * Interests lead. In an interest-first product the first thing a card should say
 * is what this person enjoys, so their interest chips sit under their name.
 *
 * When the query provides the shared interests with the viewer, the card opens
 * with a highlighted strip naming them ("You both enjoy Photography") rather
 * than drawing a score: the sentence is built from `sharedInterestValues`, which
 * the database derived by intersecting the two real lists, so a member can
 * check the claim.
 */
export function MemberCard({
  profile,
  showShared = false,
}: {
  profile: ProfileSummary;
  showShared?: boolean;
}) {
  const visibleInterests = profile.interests.slice(0, MAX_VISIBLE_INTERESTS);
  const hiddenInterestCount = profile.interests.length - visibleInterests.length;
  const topGoals = profile.collaborationGoals.slice(0, 2);
  const sharedExplanation = sharedInterestExplanation(profile.sharedInterestValues);
  const hasSomethingShared =
    Boolean(sharedExplanation) || (profile.sharedGoals ?? 0) > 0;
  const place = profileLocation(profile.country, profile.city);

  return (
    <Card className="flex h-full flex-col overflow-hidden p-0 transition-[transform,box-shadow] duration-200 motion-safe:hover:-translate-y-0.5 hover:shadow-md">
      {showShared && hasSomethingShared ? (
        <div className="flex items-center gap-2 border-b border-brand-100 bg-brand-50/60 px-5 py-2.5">
          <Sparkles aria-hidden="true" className="size-3.5 shrink-0 text-brand-700" />
          <p className="min-w-0 truncate text-xs font-medium text-brand-900">
            {sharedExplanation ??
              `${profile.sharedGoals} shared ${profile.sharedGoals === 1 ? "goal" : "goals"}`}
            {sharedExplanation && (profile.sharedGoals ?? 0) > 0
              ? ` · ${profile.sharedGoals} shared ${profile.sharedGoals === 1 ? "goal" : "goals"}`
              : ""}
          </p>
        </div>
      ) : null}

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start gap-3">
          <Avatar name={profile.displayName} src={profile.avatarUrl} size="lg" />

          <div className="min-w-0 flex-1">
            <h3 className="truncate text-base font-semibold text-slate-900">
              <Link
                href={profileHref(profile.username)}
                className="transition-colors hover:text-brand-800"
              >
                {profile.displayName}
              </Link>
            </h3>
            <p className="truncate text-xs text-slate-500">@{profile.username}</p>
          </div>
        </div>

        {visibleInterests.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {visibleInterests.map((interest) => (
              <Badge key={interest} tone="brand">
                {interestLabel(interest)}
              </Badge>
            ))}
            {hiddenInterestCount > 0 ? (
              <Badge tone="neutral">+{hiddenInterestCount} more</Badge>
            ) : null}
          </div>
        ) : null}

        {place ? (
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <MapPin aria-hidden="true" className="size-3.5" />
            {place}
          </p>
        ) : null}

        {profile.bio ? (
          <p className="text-sm leading-relaxed text-slate-600">{excerpt(profile.bio, 160)}</p>
        ) : visibleInterests.length === 0 ? (
          <p className="text-sm italic text-slate-400">No bio yet.</p>
        ) : null}

        {topGoals.length > 0 ? (
          <p className="text-xs text-slate-500">
            Open to: {topGoals.map((goal) => goalLabel(goal)).join(", ")}
            {profile.collaborationGoals.length > topGoals.length ? "…" : ""}
          </p>
        ) : null}

        {profile.friendshipStatus || (showShared && !hasSomethingShared) ? (
          <div className="mt-auto flex flex-col gap-2 border-t border-slate-100 pt-3">
            {profile.friendshipStatus ? (
              <FriendControl
                userId={profile.id}
                displayName={profile.displayName}
                isSelf={false}
                status={profile.friendshipStatus}
                variant="compact"
              />
            ) : null}
            {showShared && !hasSomethingShared ? (
              <p className="text-xs text-slate-400">
                Nothing obvious in common yet — open their profile to see what they are into.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
