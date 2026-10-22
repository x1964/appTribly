import { InterestsCard } from "@/features/profiles/components/interests-card";
import { ProfileFavorites } from "@/features/favorites/components/profile-favorites";

/**
 * The "About" section of a profile: the interests the member picked, then the
 * shelves of what they like.
 *
 * Both children own their own heading, empty state and padding, so this only
 * decides the order and the rule between them.
 */
export function AboutTab({
  profile,
}: {
  profile: { id: string; isSelf: boolean; interests: string[] };
}) {
  return (
    <div className="divide-y divide-slate-100">
      <InterestsCard interests={profile.interests} isSelf={profile.isSelf} />
      <ProfileFavorites profileId={profile.id} isSelf={profile.isSelf} />
    </div>
  );
}
