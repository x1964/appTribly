import { IRL_CITIES, type IrlCityValue } from "@/lib/constants";
import { findIrlCity, type IrlCity } from "@/features/irl/rules";

/**
 * The IRL location rules.
 *
 * Pure functions and constants only. The browser asks for a single position
 * after an explicit tap, the server turns those coordinates into the nearest
 * supported city, and only the city is remembered. The coordinates are never
 * written to a cookie, a table or a log, and they are never sent to a third
 * party: the only two supported cities are configured below.
 *
 * Keeping this file free of `server-only` lets the same haversine rule run in a
 * unit test, in a Server Action and (if a screen ever needs it) in the browser.
 */

export type GeoPoint = { latitude: number; longitude: number };

/**
 * The centre of each supported city.
 *
 * These are city centres, not a member's position: they are product
 * configuration used to answer "which of the two cities is closest?", and the
 * distance is deliberately coarse. A point within the radius is treated as that
 * city; a point outside every radius is reported as outside the supported area
 * rather than snapped to the nearest city on the planet.
 */
export const IRL_CITY_COORDINATES: Record<IrlCityValue, GeoPoint> = {
  alexandria: { latitude: 31.2001, longitude: 29.9187 },
  cairo: { latitude: 30.0444, longitude: 31.2357 },
};

/**
 * How far a position may be from a city centre and still count as that city.
 *
 * Alexandria and Cairo are roughly 180 km apart, so 80 km covers each metro
 * area without the two overlapping. It is a product decision, not a claim about
 * where members live.
 */
export const IRL_NEAREST_CITY_RADIUS_KM = 80;

/** The cookie that remembers the city a member explicitly picked. */
export const IRL_CITY_COOKIE = "tribly_irl_city";

/** The cookie that remembers "not now" on the first-visit location prompt. */
export const IRL_LOCATION_PROMPT_COOKIE = "tribly_irl_location_prompt";

export const IRL_LOCATION_PROMPT_DISMISSED = "dismissed";

/** A year: a city choice is a preference, not a session. */
export const IRL_CITY_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/**
 * The cookie options for both IRL preference cookies.
 *
 * `httpOnly` because neither cookie is read by JavaScript; the server resolves
 * the city and passes it down as a prop. `sameSite: "lax"` keeps the choice when
 * a member follows a link back into the product. `secure` is set in production
 * only, so `next dev` over plain HTTP still works.
 */
export function irlCookieOptions(secure: boolean): {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  maxAge: number;
} {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: IRL_CITY_COOKIE_MAX_AGE_SECONDS,
  };
}

/** True when the value is a finite latitude/longitude pair the browser could send. */
export function isGeoPoint(value: unknown): value is GeoPoint {
  if (typeof value !== "object" || value === null) return false;
  const point = value as Partial<GeoPoint>;
  return (
    typeof point.latitude === "number" &&
    Number.isFinite(point.latitude) &&
    point.latitude >= -90 &&
    point.latitude <= 90 &&
    typeof point.longitude === "number" &&
    Number.isFinite(point.longitude) &&
    point.longitude >= -180 &&
    point.longitude <= 180
  );
}

const EARTH_RADIUS_KM = 6371.0088;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Great-circle distance in kilometres.
 *
 * The haversine formula is enough at city scale: the error against a proper
 * ellipsoid is far smaller than the 80 km radius the answer is compared with.
 */
export function haversineKm(from: GeoPoint, to: GeoPoint): number {
  const dLat = toRadians(to.latitude - from.latitude);
  const dLon = toRadians(to.longitude - from.longitude);
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  const clamped = Math.min(1, Math.max(0, a));
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(clamped));
}

export type NearestIrlCity = {
  city: IrlCity;
  distanceKm: number;
};

/**
 * The supported city closest to a position, when one is close enough.
 *
 * Returns `null` for an invalid point and for a point outside every radius. A
 * tie is broken by the order of `IRL_CITIES`, so the answer is deterministic.
 */
export function nearestIrlCity(point: GeoPoint): NearestIrlCity | null {
  if (!isGeoPoint(point)) return null;

  let nearest: NearestIrlCity | null = null;
  for (const city of IRL_CITIES) {
    const centre = IRL_CITY_COORDINATES[city.value];
    const distanceKm = haversineKm(point, centre);
    if (!nearest || distanceKm < nearest.distanceKm) {
      nearest = { city, distanceKm };
    }
  }

  if (!nearest || nearest.distanceKm > IRL_NEAREST_CITY_RADIUS_KM) return null;
  return nearest;
}

/** The label of a supported city, or a neutral phrase when there is none. */
export function nearestCityLabel(value: string | null | undefined): string {
  return findIrlCity(value ?? "")?.label ?? "a supported city";
}

/**
 * The result of the "use my current location" Server Action.
 *
 * `outside` is not an error: it is the honest answer for a member who is not in
 * a city the line is open in yet, and the interface offers the manual list
 * instead of silently opening the wrong city.
 */
export type IrlLocateResult =
  | { status: "found"; city: IrlCityValue; label: string; distanceKm: number }
  | { status: "outside" }
  | { status: "invalid" };
