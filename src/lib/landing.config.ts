/**
 * The one file the public landing page is tuned from.
 *
 * The landing page never hardcodes a city or an interest: every sentence that
 * names one is derived from this object by `landingCopy()` in
 * `src/features/marketing/rules.ts`. Change these three values and the page
 * changes with them — nothing else has to be edited, and there is no second
 * place a city or an interest can creep back in.
 *
 * `focusInterest` is a **catalogue slug**, not a label: it must be one of the
 * `value` fields in `INTEREST_OPTIONS` (`src/lib/constants.ts`), e.g.
 * `"photography"`. `landingCopy()` resolves the label from the catalogue, so a
 * slug that no longer exists degrades to the generic copy instead of printing a
 * raw machine value.
 */

export type LandingConfig = {
  /**
   * The city the first tribe is being assembled in, e.g. `"Cairo"`.
   *
   * An empty string means "no city announced yet": the page then uses the
   * generic headline and CTA and the progress line says "The first tribe",
   * never a place the product has not actually committed to.
   */
  focusCity: string;
  /**
   * The interest the first tribe is built around, as a catalogue slug.
   *
   * An empty string means "not narrowed yet". A slug that is not in the
   * catalogue is treated the same way, so the page cannot advertise an interest
   * the product does not list.
   */
  focusInterest: string;
  /**
   * How many founding members the first tribe opens at.
   *
   * This is a product decision, not a measurement, so it is stated as a plan
   * ("opens at N members") and is never presented as a count of anything.
   * `landingCopy()` normalises it to a whole number of at least one, so a typo
   * here cannot produce a division by zero or a bar that overflows.
   */
  launchThreshold: number;
};

export const LANDING_CONFIG: LandingConfig = {
  // Intentionally unset until the first tribe has a real city and interest.
  // Filling either one rewrites the hero, the primary CTA and the progress
  // line; leaving it empty keeps the honest generic copy.
  focusCity: "",
  focusInterest: "",
  launchThreshold: 50,
};
