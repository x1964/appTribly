import Image from "next/image";
import { SessionCategoryIcon } from "@/features/sessions/components/session-category-icon";
import { resolveMeetupCover } from "@/features/sessions/covers";

/**
 * The activity mark inside the compact meetup card's 56px tile.
 *
 * This is the reference card's picture slot: the host's chosen illustration at
 * 44px, or the activity's own glyph when there is no honest picture. The tile's
 * warm background and its joined-state green tint belong to the card, not to
 * this component, so the same mark can sit on either tone. The illustration is
 * decorative; the card title and its link carry the meetup's name.
 */
export function MeetupActivityTile({
  coverKey,
  category,
}: {
  coverKey: string | null;
  category: string;
}) {
  const cover = resolveMeetupCover(coverKey, category);

  if (!cover) {
    return <SessionCategoryIcon category={category} className="size-7 text-brand-800" />;
  }

  return (
    <Image src={cover.src} alt="" width={44} height={44} className="size-11 object-contain" />
  );
}
