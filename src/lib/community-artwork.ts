/**
 * Community artwork helpers.
 *
 * A community may have an uploaded cover and avatar (0044). When it does not,
 * the interface still needs one consistent, honest mark: a gradient derived from
 * the slug and the community's initial. That is decoration, not invented
 * content, and the same community always gets the same tone.
 *
 * These live in `lib/` because the directory, Connections, the feed's
 * recommendation card and the community workspace all draw the same mark.
 */

export const TRIBE_COVER_TONES = [
  "from-brand-500 via-teal-500 to-cyan-600",
  "from-amber-400 via-orange-500 to-rose-500",
  "from-sky-500 via-indigo-500 to-violet-600",
  "from-brand-300 via-brand-600 to-teal-600",
  "from-fuchsia-500 via-purple-500 to-indigo-600",
  "from-rose-400 via-pink-500 to-fuchsia-600",
] as const;

/** A stable gradient for a community that has no uploaded cover or avatar. */
export function tribeCoverTone(slug: string): (typeof TRIBE_COVER_TONES)[number] {
  let hash = 0;
  for (let index = 0; index < slug.length; index += 1) {
    hash = (hash * 31 + slug.charCodeAt(index)) % 1_000_003;
  }
  return TRIBE_COVER_TONES[hash % TRIBE_COVER_TONES.length];
}
