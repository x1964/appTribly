import {
  MEETUP_CATEGORY_COVERS,
  MEETUP_COVERS,
  MEETUP_COVER_VALUES,
  type MeetupCoverKey,
  type SessionCategory,
} from "@/lib/constants";

/**
 * Which illustration a meetup card draws.
 *
 * Resolution has exactly two steps, in this order:
 *
 *   1. the key the host picked (`cowork_sessions.cover_key`, constrained by
 *      0029 to the four shipped files);
 *   2. otherwise, the closest illustration for the real activity category.
 *
 * Everything else — coworking, study, creative, community — has no honest match
 * among the four pictures, so the card draws a branded gradient and the activity
 * icon instead. That is a deliberate "no image" state, not a missing asset.
 *
 * Pure and free of React so the mapping can be unit-tested and the server can
 * choose the same picture the browser shows.
 */

export type MeetupCover = {
  key: MeetupCoverKey;
  label: string;
  /** A real file under public/img/. */
  src: string;
  alt: string;
  /** Tailwind background that keeps a transparent illustration readable. */
  tone: string;
};

const TONES: Record<MeetupCoverKey, string> = {
  coffee: "bg-amber-50",
  run: "bg-emerald-50",
  padel: "bg-sky-50",
  "board-games": "bg-violet-50",
};

export function isMeetupCoverKey(value: string | null | undefined): value is MeetupCoverKey {
  return value !== null && value !== undefined && MEETUP_COVER_VALUES.includes(value as MeetupCoverKey);
}

export function resolveMeetupCover(
  coverKey: string | null,
  category: string,
): MeetupCover | null {
  const key = isMeetupCoverKey(coverKey)
    ? coverKey
    : MEETUP_CATEGORY_COVERS[category as SessionCategory];

  if (!key) return null;

  const cover = MEETUP_COVERS.find((entry) => entry.value === key);
  if (!cover) return null;

  return {
    key,
    label: cover.label,
    src: cover.src,
    alt: cover.alt,
    tone: TONES[key],
  };
}
