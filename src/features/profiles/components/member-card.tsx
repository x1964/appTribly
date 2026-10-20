import Link from "next/link";
import { MapPin } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { sharedInterestExplanation } from "@/features/discovery/rules";
import { FriendControl } from "@/features/friends/components/friend-control";
import { experienceLabel, goalLabel, interestLabel, roleLabel } from "@/lib/labels";
import { excerpt } from "@/lib/utils";
import type { ProfileSummary } from "@/types/domain";

const MAX_VISIBLE_INTERESTS = 4;
const MAX_VISIBLE_SKILLS = 4;

/**
 * One member in a list (Discover, tribe members, session participants).
 *
 * Interests lead. In an interest-first product the first thing a card should say
 * is what this person enjoys, so their interest chips sit under their name and
 * the professional line (role and experience) follows them as secondary detail.
 *
 * When the query provides the shared interests with the viewer, the card says so
 * in words ("You both enjoy Photography") rather than drawing a score: the
 * sentence is built from `sharedInterestValues`, which the database derived by
 * intersecting the two real lists, so a member can check the claim.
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
  const visibleSkills = profile.skillNames.slice(0, MAX_VISIBLE_SKILLS);
  const hiddenSkillCount = profile.skillNames.length - visibleSkills.length;
  const topGoals = profile.collaborationGoals.slice(0, 2);
  const sharedExplanation = sharedInterestExplanation(profile.sharedInterestValues);
  const hasSomethingShared =
    Boolean(sharedExplanation) ||
    (profile.sharedSkills ?? 0) > 0 ||
    (profile.sharedGoals ?? 0) > 0;

  return (
    <Card className="flex h-full flex-col gap-3 p-5">
      <div className="flex items-start gap-3">
        <Avatar name={profile.displayName} src={profile.avatarUrl} size="md" />

        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-slate-900">
            <Link href={`/members/${profile.username}`} className="hover:text-brand-800">
              {profile.displayName}
            </Link>
          </h3>
          <p className="truncate text-xs text-slate-500">@{profile.username}</p>
          <p className="mt-1 text-xs text-slate-500">
            {roleLabel(profile.primaryRole)}
            {profile.experienceLevel ? ` · ${experienceLabel(profile.experienceLevel)}` : ""}
          </p>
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

      {profile.city ? (
        <p className="flex items-center gap-1.5 text-xs text-slate-500">
          <MapPin aria-hidden="true" className="size-3.5" />
          {profile.city}
        </p>
      ) : null}

      {profile.bio ? (
        <p className="text-sm leading-relaxed text-slate-600">{excerpt(profile.bio, 160)}</p>
      ) : visibleInterests.length === 0 ? (
        <p className="text-sm italic text-slate-400">No bio yet.</p>
      ) : null}

      {visibleSkills.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {visibleSkills.map((skill) => (
            <Badge key={skill} tone="outline">
              {skill}
            </Badge>
          ))}
          {hiddenSkillCount > 0 ? (
            <Badge tone="neutral">+{hiddenSkillCount} more</Badge>
          ) : null}
        </div>
      ) : null}

      {topGoals.length > 0 ? (
        <p className="text-xs text-slate-500">
          Open to: {topGoals.map((goal) => goalLabel(goal)).join(", ")}
          {profile.collaborationGoals.length > topGoals.length ? "…" : ""}
        </p>
      ) : null}

      {profile.friendshipStatus ? (
        <div className="mt-auto border-t border-slate-100 pt-3">
          <FriendControl
            userId={profile.id}
            displayName={profile.displayName}
            isSelf={false}
            status={profile.friendshipStatus}
            variant="compact"
          />
        </div>
      ) : null}

      {showShared ? (
        <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
          {sharedExplanation ? (
            <span className="text-xs font-medium text-brand-800">{sharedExplanation}.</span>
          ) : null}
          {(profile.sharedSkills ?? 0) > 0 ? (
            <Badge tone="outline">
              {profile.sharedSkills} shared {profile.sharedSkills === 1 ? "skill" : "skills"}
            </Badge>
          ) : null}
          {(profile.sharedGoals ?? 0) > 0 ? (
            <Badge tone="info">
              {profile.sharedGoals} shared {profile.sharedGoals === 1 ? "goal" : "goals"}
            </Badge>
          ) : null}
          {!hasSomethingShared ? (
            <span className="text-xs text-slate-400">
              Nothing obvious in common yet — open their profile to see what they are into.
            </span>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
