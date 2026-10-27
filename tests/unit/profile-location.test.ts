import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  EMPTY_PROFILE_FORM,
  profileFormDefaults,
} from "@/features/profiles/rules";
import { profileFormValues, profileSchema } from "@/features/profiles/schemas";
import { profileLocation, profileLocationOr } from "@/lib/location";
import type { ProfileDetail } from "@/types/domain";

/**
 * The profile is the only source of a member's country and city.
 *
 * These tests exercise the pure pieces that carry that decision from the stored
 * row to the screen. They do not touch Supabase, so they do NOT prove RLS or
 * that the Server Action's UPDATE reaches only the caller's row; the migration
 * and the action are verified separately (and the database remains the
 * authorization boundary).
 */

function profile(overrides: Partial<ProfileDetail> = {}): ProfileDetail {
  return {
    id: "11111111-2222-4333-8444-555555555555",
    username: "kareem",
    displayName: "Kareem Ibrahem",
    avatarUrl: null,
    bio: null,
    country: "EG",
    city: "Alexandria",
    interests: [],
    collaborationGoals: [],
    visibility: "public",
    createdAt: "2026-01-01T00:00:00.000Z",
    isSelf: true,
    isVerified: false,
    occupation: null,
    birthDate: null,
    ...overrides,
  };
}

describe("profileLocation", () => {
  it("puts the country before the city, separated by a middle dot", () => {
    expect(profileLocation("EG", "Alexandria")).toBe("Egypt · Alexandria");
    expect(profileLocationOr("EG", "Alexandria", "Location not set")).toBe(
      "Egypt · Alexandria",
    );
  });

  it("shows only what exists and never invents the missing half", () => {
    expect(profileLocation("EG", null)).toBe("Egypt");
    expect(profileLocation(null, "Alexandria")).toBe("Alexandria");
    expect(profileLocation(null, null)).toBeNull();
    expect(profileLocation("", "   ")).toBeNull();
    expect(profileLocationOr(null, null, "Location not set")).toBe("Location not set");
  });

  it("treats an unknown country code as absent rather than showing the code", () => {
    expect(profileLocation("XX", "Alexandria")).toBe("Alexandria");
    expect(profileLocation("eg", "Alexandria")).toBe("Alexandria");
  });

  it("keeps same-named cities in different countries distinguishable", () => {
    expect(profileLocation("EG", "Alexandria")).not.toBe(
      profileLocation("US", "Alexandria"),
    );
    expect(profileLocation("US", "Alexandria")).toBe("United States · Alexandria");
  });

  it("trims a stored city without leaving a dangling separator", () => {
    expect(profileLocation("EG", "  Alexandria  ")).toBe("Egypt · Alexandria");
  });
});

describe("profile form location defaults", () => {
  it("pre-selects the saved country and city when editing", () => {
    expect(profileFormDefaults(profile())).toMatchObject({
      country: "EG",
      city: "Alexandria",
    });
  });

  it("turns missing values into empty strings", () => {
    expect(profileFormDefaults(profile({ country: null, city: null }))).toMatchObject({
      country: "",
      city: "",
    });
    expect(EMPTY_PROFILE_FORM).toMatchObject({ country: "", city: "" });
  });
});

describe("profileSchema location rules", () => {
  const valid = {
    displayName: "Ada Lovelace",
    username: "ada",
    bio: "",
    collaborationGoals: [] as string[],
    country: "EG",
    city: "Alexandria",
    profileVisibility: "public",
  };

  const parse = (overrides: Record<string, unknown> = {}) =>
    profileSchema(null).safeParse({ ...valid, ...overrides });

  it("accepts a real ISO country code and a free-text city", () => {
    const parsed = parse();
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.country).toBe("EG");
      expect(parsed.data.city).toBe("Alexandria");
    }
  });

  it("accepts English or Arabic city text unchanged", () => {
    const parsed = parse({ city: "الإسكندرية" });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.city).toBe("الإسكندرية");
  });

  it("allows a country without a city, and a city without a country for legacy rows", () => {
    expect(parse({ city: "" }).success).toBe(true);
    expect(parse({ country: "" }).success).toBe(true);
  });

  it("treats an absent country field as unanswered", () => {
    const parsed = profileSchema(null).safeParse({
      displayName: "Ada Lovelace",
      username: "ada",
      bio: "",
      collaborationGoals: [],
      city: "",
      profileVisibility: "public",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.country).toBeNull();
  });

  it("refuses a country name or a malformed code", () => {
    expect(parse({ country: "Egypt" }).success).toBe(false);
    expect(parse({ country: "eg" }).success).toBe(false);
    expect(parse({ country: "XX" }).success).toBe(false);
  });
});

describe("profileFormValues", () => {
  it("reads the country and city the location fields post", () => {
    const form = new FormData();
    form.set("displayName", "Ada Lovelace");
    form.set("username", "ada");
    form.set("bio", "");
    form.set("country", "EG");
    form.set("city", "Alexandria");
    form.set("profileVisibility", "public");

    expect(profileFormValues(form)).toMatchObject({
      country: "EG",
      city: "Alexandria",
    });
  });
});

describe("the 0042 read-model migration", () => {
  const sql = readFileSync(
    fileURLToPath(
      new URL("../../supabase/migrations/0042_profile_location_display.sql", import.meta.url),
    ),
    "utf8",
  );

  it("appends the profile country to every member-summary read model", () => {
    expect(sql).toContain("create or replace view public.v_profile_discovery");
    expect(sql).toContain("create or replace view public.v_friend_list");
    expect(sql).toContain("create or replace view public.v_tribe_member_list");
    expect(sql).toContain("p.country");
    expect(sql).toContain("other.country");
  });

  it("keeps the read models caller-scoped and introduces no write path", () => {
    expect(sql).toContain("with (security_invoker = true)");
    expect(sql).not.toMatch(/create policy/i);
    expect(sql).not.toMatch(/insert into public\.profiles/i);
    expect(sql).not.toMatch(/update public\.profiles/i);
  });
});
