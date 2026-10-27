import Image from "next/image";
import { tribeCoverTone } from "@/lib/community-artwork";
import { cn } from "@/lib/utils";

const SIZES = {
  xs: "size-7 text-[0.625rem]",
  sm: "size-9 text-sm",
  md: "size-12 text-lg",
  lg: "size-16 text-xl",
  xl: "size-24 text-3xl",
} as const;

const SHAPES = {
  full: "rounded-full",
  tile: "rounded-2xl",
} as const;

/**
 * A community's avatar: its uploaded logo when it has one, a deterministic
 * gradient and the community's initial when it does not.
 *
 * The mark is decorative; every place that draws it puts the community's name
 * beside it, so it stays out of the accessibility tree. `shape` lets a card use
 * the same component for a square tile, and the fallback carries no claim about
 * the community — it is not a borrowed picture.
 */
export function CommunityAvatar({
  name,
  slug,
  src,
  size = "md",
  shape = "full",
  className,
}: {
  name: string;
  slug: string;
  /** Public Storage URL of the uploaded avatar, or null. */
  src?: string | null;
  size?: keyof typeof SIZES;
  shape?: keyof typeof SHAPES;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden bg-gradient-to-br font-bold text-white shadow-sm ring-1 ring-black/5",
        tribeCoverTone(slug),
        SIZES[size],
        SHAPES[shape],
        className,
      )}
    >
      <span>{name.trim().charAt(0).toUpperCase() || "?"}</span>
      {src ? <Image src={src} alt="" fill unoptimized className="object-cover" /> : null}
    </span>
  );
}
