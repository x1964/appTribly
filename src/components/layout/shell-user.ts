import "server-only";

import { getViewer, type Viewer } from "@/features/auth/queries";
import { roleLabel } from "@/lib/labels";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import type { ShellUser } from "@/components/layout/navigation";

/**
 * Maps the verified viewer onto what the shell needs to render.
 *
 * `getViewer()` is request-cached, so the sidebar, the top navbar and the mobile
 * bottom bar share one session and profile lookup per request instead of three.
 * Only public identity is carried across the boundary: the display name, the
 * username and the role label they chose to publish.
 */
export function toShellUser(viewer: Viewer): ShellUser | null {
  const profile = viewer.profile;
  if (!profile) return null;

  return {
    displayName: profile.display_name,
    avatarUrl: avatarPublicUrl(profile.avatar_path),
    username: profile.username,
    role: profile.primary_role ? roleLabel(profile.primary_role) : null,
  };
}

export async function getShellUser(): Promise<ShellUser | null> {
  return toShellUser(await getViewer());
}
