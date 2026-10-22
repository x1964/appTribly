import {
  BookMarked,
  BookOpen,
  CalendarClock,
  CircleDot,
  Clapperboard,
  Coffee,
  Dices,
  Footprints,
  HeartPulse,
  Laptop,
  Music,
  Palette,
  PartyPopper,
  Trophy,
  Users,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The glyph for one activity kind.
 *
 * Icons are chosen here rather than stored with the value, so the database holds
 * a stable slug and the interface can change its drawing without a migration. An
 * unknown value (a category added by a newer migration than this build) falls
 * back to the neutral calendar mark instead of rendering nothing.
 */
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  coworking: Laptop,
  coffee: Coffee,
  study: BookOpen,
  outdoors: Footprints,
  games: Dices,
  creative: Palette,
  community: Users,
  food: UtensilsCrossed,
  wellness: HeartPulse,
  padel: CircleDot,
  "movie-night": Clapperboard,
  reading: BookMarked,
  dance: PartyPopper,
  music: Music,
  trivia: Trophy,
};

export function SessionCategoryIcon({
  category,
  className,
}: {
  category: string;
  className?: string;
}) {
  const Icon = CATEGORY_ICONS[category] ?? CalendarClock;
  return <Icon aria-hidden="true" className={cn("size-4", className)} />;
}
