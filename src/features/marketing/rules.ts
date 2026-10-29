import { APP_TAGLINE, INTEREST_OPTIONS } from "@/lib/constants";
import {
  LANDING_CONFIG,
  type LandingConfig,
} from "@/lib/landing.config";

/**
 * The public landing page's pure rules.
 *
 * Two things live here, and both are deliberately free of React and of the
 * database:
 *
 *  - `landingCopy()` turns `LANDING_CONFIG` into every sentence that names a
 *    city or an interest, so the page has exactly one source for them.
 *  - `memberCountLine()` turns the real profile count into the slim line under
 *    the header ("3,862 people on Tribly").
 *
 * The number itself comes from `platform_member_count()` (0050), which counts
 * profiles whose onboarding is complete. That definition is why a failed read
 * hides the whole line instead of printing a zero.
 */

export type MemberCountRead = {
  /** The real count, or null when no number may be shown. */
  count: number | null;
  /** The read failed. The interface must not turn that into "0". */
  failed: boolean;
  /** The database has no `platform_member_count()` (0050 not applied). */
  unsupported: boolean;
};

/**
 * `3862` -> `"3,862"`.
 *
 * Fixed to `en-US` rather than the server's locale so the server render and the
 * value in the HTML never disagree. Grouping is presentation only; the number is
 * unchanged.
 */
export function formatMemberCount(count: number): string {
  return new Intl.NumberFormat("en-US").format(count);
}

export type MemberCountLine = {
  /** The real count, floored to a whole person. */
  count: number;
  /** The same count, grouped for display. */
  number: string;
  /** `"person"` for one, `"people"` otherwise. */
  noun: "person" | "people";
};

/**
 * The header's live line, or null when there is no number that can be trusted.
 *
 * A failed read and a missing migration both produce `null` — the page renders
 * nothing rather than "0 people on Tribly". A count below one is also hidden:
 * the line is a statement about an existing community, and "0 people on Tribly"
 * would read as a broken claim rather than an honest one.
 */
export function memberCountLine(
  read: MemberCountRead,
): MemberCountLine | null {
  if (read.count === null || !Number.isFinite(read.count)) return null;

  const count = Math.floor(read.count);
  if (count < 1) return null;

  return {
    count,
    number: formatMemberCount(count),
    noun: count === 1 ? "person" : "people",
  };
}

export type LandingCopy = {
  /** The hero's `<h1>`. */
  headline: string;
  /** One sentence under the headline. */
  subheadline: string;
  /** The primary call to action, in the hero and the closing section. */
  primaryCta: string;
  /** The quiet call to action that scrolls to "How it works". */
  secondaryCta: string;
  /** The configured city, or null when none is announced. */
  focusCity: string | null;
  /** The configured interest's catalogue slug, or null. */
  focusInterest: string | null;
  /** The configured interest's display label, or null. */
  focusInterestLabel: string | null;
};

/**
 * The one place the landing page's configurable sentences are written.
 *
 * Nothing here is a claim about how many people use the product: the headline
 * names an intent and the CTA names an action. The live number is added
 * separately by `memberCountLine()` and never interpolated into any of these
 * strings.
 */
export function landingCopy(
  config: LandingConfig = LANDING_CONFIG,
): LandingCopy {
  const city = config.focusCity.trim() || null;
  const interestSlug = config.focusInterest.trim() || null;
  const interestLabel = interestSlug
    ? (INTEREST_OPTIONS.find((option) => option.value === interestSlug)?.label ??
      null)
    : null;
  // A slug the catalogue no longer offers is not a label: treat it as unset so
  // the page cannot advertise an interest the product does not list.
  const interest = interestLabel ? interestLabel.toLowerCase() : null;

  const headline =
    interest && city
      ? `Find your ${interest} people in ${city}.`
      : city
        ? `Find your people in ${city}.`
        : interest
          ? `Find your ${interest} people.`
          : APP_TAGLINE;

  const subheadline = city
    ? `Pick what you love, see exactly who shares it, and meet in a tribe in ${city}.`
    : "Pick what you love, see exactly who shares it, and meet in a tribe.";

  return {
    headline,
    subheadline,
    primaryCta: city ? `Join the first ${city} tribe` : "Join the first tribe",
    secondaryCta: "See how it works",
    focusCity: city,
    focusInterest: interestLabel ? interestSlug : null,
    focusInterestLabel: interestLabel,
  };
}

/**
 * The closing section's heading, kept next to the rest of the copy so the page
 * does not accumulate one-off sentences in JSX.
 */
export const CLOSING_COPY = {
  eyebrow: "Early access",
  headline: "Start with one thing you love.",
  body: "Create a profile, choose a few interests, and join the first tribe.",
  secondaryCta: "I already have an account",
} as const;
