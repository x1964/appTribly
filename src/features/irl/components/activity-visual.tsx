import Image from "next/image";
import { activityMeta, findIrlActivity } from "@/features/irl/rules";
import { cn } from "@/lib/utils";

/**
 * The visual for one activity.
 *
 * Four activities have a real illustration in `public/img/`; the rest use their
 * emoji. Both are decorative: every card and every screen already carries the
 * activity's name in text, so the image is `alt=""` and the emoji is hidden from
 * assistive technology. Nothing here invents a picture or a claim.
 */
export function ActivityVisual({
  value,
  size = "md",
  className,
}: {
  value: string;
  /** `card` is the 64px visual the IRL grid draws. */
  size?: "sm" | "md" | "card" | "lg";
  className?: string;
}) {
  const activity = findIrlActivity(value);
  const meta = activityMeta(value);
  const box =
    size === "lg"
      ? "size-20"
      : size === "card"
        ? "size-16"
        : size === "sm"
          ? "size-7"
          : "size-12";
  const emoji =
    size === "lg" ? "text-5xl" : size === "card" ? "text-4xl" : size === "sm" ? "text-lg" : "text-3xl";

  if (activity?.image) {
    return (
      <Image
        src={activity.image}
        alt=""
        width={320}
        height={320}
        sizes={size === "lg" ? "80px" : size === "card" ? "64px" : size === "sm" ? "28px" : "48px"}
        className={cn("shrink-0 object-contain", box, className)}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn("shrink-0 leading-none", box, emoji, className)}
    >
      {meta.emoji}
    </span>
  );
}
