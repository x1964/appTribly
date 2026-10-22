import {
  AVATAR_BUCKET,
  PROFILE_COVER_BUCKET,
} from "@/lib/constants";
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
 * Public URL for a profile cover image. Same pattern as avatarPublicUrl:
 * served straight from Storage, no optimizer, returns null when absent.
 */
export function coverPublicUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (!isSupabaseConfigured()) return null;

  const { url } = getSupabaseEnv();
  return `${url}/storage/v1/object/public/${PROFILE_COVER_BUCKET}/${path}`;
}
