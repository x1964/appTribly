/**
 * The one file the public landing page is tuned from.
 *
 * The landing page never hardcodes a city or an interest: every sentence that
 * names one is derived from this object by `landingCopy()` in
 * `src/features/marketing/rules.ts`. Change these two values and the page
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
};

export const LANDING_CONFIG: LandingConfig = {
  // Intentionally unset until the first tribe has a real city and interest.
  // Filling either one rewrites the hero and the primary CTA; leaving it empty
  // keeps the honest generic copy.
  focusCity: "",
  focusInterest: "",
};
