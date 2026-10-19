import Image from "next/image";
import Link from "next/link";
import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * The brand mark, shipped from `public/`. It is 500×500 and carries its own dark
 * ground rather than a transparent background, so it is drawn as a square tile
 * wherever it appears — the header and the lime top bar, the footer, the auth
 * card and the 404 — and it does not take the colour of the surface behind it.
 */
const MARK_SRC = "/logo.webp";
const MARK_INTRINSIC_SIZE = 500;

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
        className={cn("shrink-0", mark)}
      />
      <span className={cn(text, wordmarkClassName)}>
        {APP_NAME}
        <span className="text-brand-700">.</span>
      </span>
    </Link>
  );
}
