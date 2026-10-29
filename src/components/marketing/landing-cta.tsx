"use client";

import type { ComponentProps } from "react";
import { ButtonLink } from "@/components/ui/button";
import { trackEvent } from "@/lib/analytics";

export type LandingIntent = "signup" | "how-it-works" | "login" | "legal";

export type LandingDestination = "hero" | "nav" | "preview" | "closing" | "footer";

type TrackedCtaProps = ComponentProps<typeof ButtonLink> & {
  /** Where the button lives, so clicks can be compared by placement. */
  destination: LandingDestination;
  /** What the click is for. Sign-up clicks also emit `signup_start`. */
  intent: LandingIntent;
};

/**
 * A link that emits the landing page's click events before navigating.
 *
 * It renders the shared `ButtonLink`, so the marketing page keeps exactly one
 * button system. Nothing is prevented: the click is recorded and the browser
 * follows the href as usual, which also means the middle-click, ctrl-click and
 * keyboard paths work without special cases.
 *
 * `signup_start` is emitted on the same click as `cta_click` when the target is
 * the sign-up page: the visitor has begun the sign-up journey at that moment,
 * whether or not they finish it.
 */
export function TrackedCta({
  destination,
  intent,
  onClick,
  ...props
}: TrackedCtaProps) {
  return (
    <ButtonLink
      {...props}
      onClick={(event) => {
        trackEvent("cta_click", {
          location: destination,
          intent,
          target: typeof props.href === "string" ? props.href : undefined,
        });
        if (intent === "signup") {
          trackEvent("signup_start", { location: destination });
        }
        onClick?.(event);
      }}
    />
  );
}
