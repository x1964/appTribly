import { describe, expect, it } from "vitest";
import {
  IRL_CITY_COOKIE,
  IRL_CITY_COOKIE_MAX_AGE_SECONDS,
  IRL_CITY_COORDINATES,
  IRL_LOCATION_PROMPT_COOKIE,
  IRL_NEAREST_CITY_RADIUS_KM,
  haversineKm,
  isGeoPoint,
  irlCookieOptions,
  nearestCityLabel,
  nearestIrlCity,
} from "@/features/irl/location";

/**
 * The location rule is deliberately tiny and entirely local: a position is
 * compared with the two configured city centres, and a point outside both is
 * reported as outside rather than snapped to the nearest city on Earth. These
 * tests pin the arithmetic, the radius and the cookie shape, because a mistake
 * here would send somebody to the wrong city without ever touching the database.
 */

const ALEXANDRIA = IRL_CITY_COORDINATES.alexandria;
const CAIRO = IRL_CITY_COORDINATES.cairo;

describe("haversineKm", () => {
  it("is zero for the same point", () => {
    expect(haversineKm(ALEXANDRIA, ALEXANDRIA)).toBe(0);
  });

  it("measures the real distance between the two supported cities", () => {
    const distance = haversineKm(ALEXANDRIA, CAIRO);
    expect(distance).toBeGreaterThan(170);
    expect(distance).toBeLessThan(190);
    expect(haversineKm(CAIRO, ALEXANDRIA)).toBeCloseTo(distance, 6);
  });
});

describe("nearestIrlCity", () => {
  it("recognises each city from its own centre", () => {
    expect(nearestIrlCity(ALEXANDRIA)).toMatchObject({
      city: { value: "alexandria" },
      distanceKm: 0,
    });
    expect(nearestIrlCity(CAIRO)).toMatchObject({
      city: { value: "cairo" },
      distanceKm: 0,
    });
  });

  it("maps Giza to Cairo", () => {
    const giza = { latitude: 30.0131, longitude: 31.2089 };
    const nearest = nearestIrlCity(giza);
    expect(nearest?.city.value).toBe("cairo");
    expect(nearest?.distanceKm).toBeLessThan(15);
  });

  it("maps 6th of October City to Cairo", () => {
    const sixthOfOctober = { latitude: 29.9285, longitude: 30.9188 };
    expect(nearestIrlCity(sixthOfOctober)?.city.value).toBe("cairo");
  });

  it("reports a point outside every supported radius as outside", () => {
    // Roughly 100 km north of Alexandria: still Egypt, still not a city the
    // line is open in.
    expect(nearestIrlCity({ latitude: 32.1, longitude: 29.9187 })).toBeNull();
    expect(nearestIrlCity({ latitude: 51.5072, longitude: -0.1276 })).toBeNull();
  });

  it("rejects an invalid coordinate instead of guessing", () => {
    expect(nearestIrlCity({ latitude: 91, longitude: 29 })).toBeNull();
    expect(nearestIrlCity({ latitude: Number.NaN, longitude: 29 })).toBeNull();
  });

  it("uses a radius that keeps the two cities apart", () => {
    expect(IRL_NEAREST_CITY_RADIUS_KM).toBeGreaterThan(0);
    expect(haversineKm(ALEXANDRIA, CAIRO)).toBeGreaterThan(IRL_NEAREST_CITY_RADIUS_KM * 2);
  });
});

describe("isGeoPoint", () => {
  it("accepts a real pair and rejects everything else", () => {
    expect(isGeoPoint({ latitude: 31.2, longitude: 29.9 })).toBe(true);
    expect(isGeoPoint({ latitude: -90, longitude: 180 })).toBe(true);
    expect(isGeoPoint({ latitude: 91, longitude: 0 })).toBe(false);
    expect(isGeoPoint({ latitude: 0, longitude: -181 })).toBe(false);
    expect(isGeoPoint({ latitude: "31", longitude: 29 })).toBe(false);
    expect(isGeoPoint(null)).toBe(false);
    expect(isGeoPoint(undefined)).toBe(false);
  });
});

describe("IRL preference cookies", () => {
  it("names the two preferences and remembers them for a year", () => {
    expect(IRL_CITY_COOKIE).toBe("tribly_irl_city");
    expect(IRL_LOCATION_PROMPT_COOKIE).toBe("tribly_irl_location_prompt");
    expect(IRL_CITY_COOKIE_MAX_AGE_SECONDS).toBe(60 * 60 * 24 * 365);

    expect(irlCookieOptions(true)).toEqual({
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
      maxAge: IRL_CITY_COOKIE_MAX_AGE_SECONDS,
    });
    expect(irlCookieOptions(false).secure).toBe(false);
  });

  it("labels a remembered city without inventing one", () => {
    expect(nearestCityLabel("cairo")).toBe("Cairo");
    expect(nearestCityLabel("atlantis")).toBe("a supported city");
    expect(nearestCityLabel(null)).toBe("a supported city");
  });
});
