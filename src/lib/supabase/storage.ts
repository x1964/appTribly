import { AVATAR_BUCKET, COMMUNITY_ASSET_BUCKET } from "@/lib/constants";
import { getSupabaseEnv, isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * Public URLs for objects in a public bucket.
 *
 * Avatars are served straight from Storage rather than through the Next.js image
 * optimizer: the browser already downscaled the file to the size it is rendered
 * at (AVATAR_MAX_EDGE), so optimizing it again would add a request per avatar and
 * change nothing about the bytes on screen.
 *
 * Returns null when there is no path, or when the project is not configured. That
 * is the same value a member without a picture produces, so every caller can fall
 * back to the initials avatar without a special case.
 */
export function avatarPublicUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (!isSupabaseConfigured()) return null;

  const { url } = getSupabaseEnv();
  return `${url}/storage/v1/object/public/${AVATAR_BUCKET}/${path}`;
}

/**
 * Public URL for a community avatar or cover.
 *
 * Both live in the public `community-assets` bucket, under a folder named after
 * the community, so the URL is stable and can be cached. A missing path or an
 * unconfigured project returns null, and the header falls back to its
 * typographic treatment rather than inventing a picture.
 */
export function communityAssetPublicUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (!isSupabaseConfigured()) return null;

  const { url } = getSupabaseEnv();
  return `${url}/storage/v1/object/public/${COMMUNITY_ASSET_BUCKET}/${path}`;
}
