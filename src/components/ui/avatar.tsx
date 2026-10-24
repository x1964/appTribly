import Image from "next/image";
import { cn, initialsFrom } from "@/lib/utils";

const SIZES = {
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-14 text-base",
  /** The profile hero on /[username] — the one place a member is the subject. */
  xl: "size-24 text-3xl",
  /** The centred identity block, matching the design reference's 112px face. */
  "2xl": "size-28 text-4xl",
} as const;

/**
 * A member's avatar: their picture when they have one, their initials when they
 * do not.
 *
 * The initials are always rendered, underneath the picture. They are what a
 * member sees while the picture loads and what they see if it never arrives, so
 * there is no loading state to design and no broken-image icon to handle.
 *
 * The picture is served straight from Storage (`unoptimized`): the file was
 * already downscaled in the browser to the size it is drawn at, so sending it
 * through the image optimizer would add a request per avatar and change nothing.
 *
 * The whole thing is decorative. Every place this is used puts the member's name
 * beside it, so announcing the picture as well would say the same thing twice.
 */
export function Avatar({
  name,
  src,
  size = "md",
  className,
}: {
  name: string;
  /** Public URL of the member's picture; null or absent falls back to initials. */
  src?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-brand-100 font-semibold text-brand-800",
        SIZES[size],
        className,
      )}
    >
      {initialsFrom(name)}
      {src ? <Image src={src} alt="" fill unoptimized className="object-cover" /> : null}
    </span>
  );
}
