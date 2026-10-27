import { CommunityAvatar as CommunityAvatarMark } from "@/components/shared/community-avatar";

/**
 * The chat list's community mark.
 *
 * It now delegates to the shared `CommunityAvatar`, which draws the uploaded
 * logo when the community has one (0044) and the deterministic gradient with the
 * community's initial when it does not. Keeping this thin wrapper means the
 * conversation list and the rest of the product cannot drift apart.
 */
export function CommunityAvatar({
  name,
  slug,
  size = "md",
  className,
}: {
  name: string;
  slug: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <CommunityAvatarMark name={name} slug={slug} size={size} className={className} />
  );
}
