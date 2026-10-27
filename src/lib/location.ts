import { countryLabel } from "@/lib/countries";

/**
 * The one way a member's profile location is written for display.
 *
 * `profiles.country` stores an ISO 3166-1 alpha-2 code and `profiles.city`
 * stores free text. The canonical presentation puts the country first, then the
 * city, separated by a middle dot: **Egypt · Alexandria**. Showing the country
 * beside the city is also what keeps two members in different "Alexandria"s
 * distinguishable.
 *
 * Missing values are not invented. A profile with only a country shows the
 * country; a legacy profile with only a city shows the city (the product's
 * existing treatment); a profile with neither renders nothing, so the caller
 * can hide the row entirely.
 *
 * An unknown or malformed country code is treated as absent rather than drawn
 * as a code the member never chose. `city` is trimmed so a stored blank never
 * produces a lone separator.
 */
export function profileLocation(
  country: string | null | undefined,
  city: string | null | undefined,
): string | null {
  const countryName = countryLabel(country)?.trim() || null;
  const cityName = city?.trim() || null;

  if (countryName && cityName) return `${countryName} · ${cityName}`;
  return countryName ?? cityName;
}

/**
 * The same formatting rule for a location that is already known to be absent.
 *
 * Components use this only when they want to keep an empty-state line ("Location
 * not set"); every other caller should hide the location when
 * {@link profileLocation} answers null.
 */
export function profileLocationOr(
  country: string | null | undefined,
  city: string | null | undefined,
  fallback: string,
): string {
  return profileLocation(country, city) ?? fallback;
}
