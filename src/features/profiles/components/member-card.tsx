import Link from "next/link";
import { MapPin } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { FriendControl } from "@/features/friends/components/friend-control";
import { experienceLabel, goalLabel, roleLabel } from "@/lib/labels";
import { excerpt } from "@/lib/utils";
import type { ProfileSummary } from "@/types/domain";

const MAX_VISIBLE_SKILLS = 6;

/**
 * One member in a list (Discover, tribe members, session participants).
 *
 * Deliberately shows counts for shared skills and shared goals when the query
 * provides them, so relevance is explained rather than implied.
 */
export function MemberCard({
  profile,
  showShared = false,
}: {
  profile: ProfileSummary;
  showShared?: boolean;
}) {
  const visibleSkills = profile.skillNames.slice(0, MAX_VISIBLE_SKILLS);
  const hiddenSkillCount = profile.skillNames.length - visibleSkills.length;
  const topGoals = profile.collaborationGoals.slice(0, 2);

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
          <p className="mt-1 text-xs text-slate-600">
            {roleLabel(profile.primaryRole)}
            {profile.experienceLevel ? ` · ${experienceLabel(profile.experienceLevel)}` : ""}
          </p>
        </div>
      </div>

      {profile.city ? (
        <p className="flex items-center gap-1.5 text-xs text-slate-500">
          <MapPin aria-hidden="true" className="size-3.5" />
          {profile.city}
        </p>
      ) : null}

      {profile.bio ? (
        <p className="text-sm leading-relaxed text-slate-600">{excerpt(profile.bio, 160)}</p>
      ) : (
        <p className="text-sm italic text-slate-400">No bio yet.</p>
      )}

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
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
          {(profile.sharedSkills ?? 0) > 0 ? (
            <Badge tone="brand">
              {profile.sharedSkills} shared {profile.sharedSkills === 1 ? "skill" : "skills"}
            </Badge>
          ) : null}
          {(profile.sharedGoals ?? 0) > 0 ? (
            <Badge tone="info">
              {profile.sharedGoals} shared {profile.sharedGoals === 1 ? "goal" : "goals"}
            </Badge>
          ) : null}
          {(profile.sharedSkills ?? 0) === 0 && (profile.sharedGoals ?? 0) === 0 ? (
            <span className="text-xs text-slate-400">No overlapping skills recorded yet.</span>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
