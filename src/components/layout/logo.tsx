import Image from "next/image";
import Link from "next/link";
import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * The brand mark, shipped from `public/`. It is 500×500 and carries its own dark
 * ground rather than a transparent background, so it does not take the colour of
 * the surface behind it: the header and the green chrome top bar, the footer, the auth
 * card and the 404 all show the same dark mark.
 */
const MARK_SRC = "/logo.webp";
const MARK_INTRINSIC_SIZE = 500;

/**
 * The mark's corners, declared once because this is the only place the mark is
 * rendered.
 *
 * The file is a square, and a square of flat colour reads as a cropped photo;
 * the same square with icon corners reads as a mark. The radius is a percentage
 * so the 32px and the 40px mark are one shape rather than two, at the app-icon
 * proportion (`22%`, where an iOS squircle is ~22%). `app/icon.png` carries the
 * same radius baked in, because a browser-tab icon has no CSS to round it.
 */
const MARK_RADIUS = "rounded-[22%]";

/**
 * Everything that changes with `size`, in one place so the rendered class and
 * the `sizes` hint cannot drift apart.
 *
 * `sizes` matters: without it the browser assumes the mark spans the viewport
 * and fetches the largest variant — a 1080px file for a 40px logo.
 */
const LOGO_SIZES = {
  sm: { mark: "size-8", sizes: "2rem", text: "text-base" },
  md: { mark: "size-10", sizes: "2.5rem", text: "text-lg" },
} as const;

/**
 * Wordmark: the brand mark plus the product name.
 *
 * `next/image` carries the intrinsic size into the markup, which is what stops
 * the height of the bar from shifting while the mark loads. The mark itself is
 * decorative — the product name beside it is the link's accessible name, so it
 * is not announced twice.
 *
 * `wordmarkClassName` exists for the collapsed sidebar and the tablet rail,
 * where only the mark fits: it hides the text visually while keeping it as the
 * link's accessible name.
 */
export function Logo({
  href = "/",
  size = "md",
  wordmarkClassName,
  className,
}: {
  href?: string;
  size?: "sm" | "md";
  wordmarkClassName?: string;
  className?: string;
}) {
  const { mark, sizes, text } = LOGO_SIZES[size];

  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2 rounded-md font-semibold tracking-tight text-slate-900",
        className,
      )}
    >
      <Image
        src={MARK_SRC}
        alt=""
        width={MARK_INTRINSIC_SIZE}
        height={MARK_INTRINSIC_SIZE}
        sizes={sizes}
        className={cn("shrink-0", MARK_RADIUS, mark)}
      />
      <span className={cn(text, wordmarkClassName)}>
        {APP_NAME}
        <span className="text-brand-700">.</span>
      </span>
    </Link>
  );
}
