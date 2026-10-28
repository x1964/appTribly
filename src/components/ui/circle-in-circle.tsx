import { forwardRef } from "react";
import type { LucideIcon, LucideProps } from "lucide-react";

/**
 * "Circle in circle" — the mark for **Connections**.
 *
 * A connection is mutual and contained: two people, one relationship. The
 * library has no two-ring icon (the closest, `Blend`, draws overlapping circles
 * and reads as a Venn diagram), so this one is drawn here instead of borrowing a
 * near-miss.
 *
 * It is typed as `LucideIcon` on purpose: navigation, the account menu and page
 * headers all take that type, so this mark drops into the same registries as the
 * library icons with no cast and no second icon system.
 */
export const CircleInCircle: LucideIcon = forwardRef<SVGSVGElement, LucideProps>(
  function CircleInCircle(
    {
      size = 24,
      strokeWidth = 2,
      absoluteStrokeWidth = false,
      nonScalingStroke = false,
      ...props
    },
    ref,
  ) {
    const width = Number(size);
    const scaledStroke =
      absoluteStrokeWidth && width > 0 ? (Number(strokeWidth) * 24) / width : strokeWidth;

    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={scaledStroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={nonScalingStroke ? { vectorEffect: "non-scaling-stroke" } : undefined}
        {...props}
      >
        <circle cx="12" cy="12" r="10" />
        <circle cx="12" cy="12" r="5" />
      </svg>
    );
  },
);
