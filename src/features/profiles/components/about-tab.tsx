import { InterestsCard } from "@/features/profiles/components/interests-card";
import { ProfileFavorites } from "@/features/favorites/components/profile-favorites";

interface AboutTabProps {
  profile: { id: string; isSelf: boolean; interests: string[] };
}

export async function AboutTab({ profile }: AboutTabProps) {
  return (
    <div className="divide-y divide-slate-100">
      <InterestsCard interests={profile.interests} isSelf={profile.isSelf} />
      <ProfileFavorites profileId={profile.id} isSelf={profile.isSelf} />
    </div>
  );
}