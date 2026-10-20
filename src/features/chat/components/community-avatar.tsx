import { tribeCoverTone } from "@/features/feed/rules";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: "size-9 text-sm",
  md: "size-12 text-lg",
  lg: "size-14 text-xl",
} as const;

/**
 * A community's conversation avatar.
 *
 * Tribes store no artwork, so this is the same deterministic gradient the feed
 * and Connections use, with the community's initial. It is decoration: the name
 * is always beside it, and the whole mark is hidden from assistive technology.
 */
export function CommunityAvatar({
  name,
  slug,
  size = "md",
  className,
}: {
  name: string;
  slug: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold text-white shadow-sm ring-1 ring-black/5",
        tribeCoverTone(slug),
        SIZES[size],
        className,
      )}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
