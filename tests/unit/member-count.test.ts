import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  formatMemberCount,
  landingCopy,
  memberCountLine,
  type MemberCountRead,
} from "@/features/marketing/rules";

/**
 * The public member count: its SQL contract and its pure copy.
 *
 * These do not execute Postgres. They pin the one property the feature rests on
 * — that the number is an aggregate over completed profiles with no member rows
 * and no write path — and the states the header line must distinguish (a real
 * number and no data). Postgres behaviour still has to be checked against a
 * database with 0050 applied.
 */

const sql = readFileSync(
  new URL("../../supabase/migrations/0050_platform_member_count.sql", import.meta.url),
  "utf8",
);

function functionBody(): string {
  const start = sql.indexOf("create or replace function public.platform_member_count()");
  expect(start).toBeGreaterThan(-1);
  const stop = sql.indexOf("comment on function public.platform_member_count()", start);
  expect(stop).toBeGreaterThan(start);
  return sql.slice(start, stop);
}

describe("0050: the public member count", () => {
  it("counts completed profiles, which is the definition the copy states", () => {
    const fn = functionBody();
    expect(fn).toContain("from public.profiles p");
    expect(fn).toContain("p.onboarding_completed_at is not null");
  });

  it("counts the whole platform, not one visibility bucket", () => {
    // A count over only `public` profiles would understate the platform; the
    // number is aggregate, so private profiles are included without exposing
    // anything about them.
    expect(functionBody()).not.toContain("profile_visibility");
  });

  it("returns one bigint and no member rows", () => {
    const fn = functionBody();
    expect(fn).toContain("returns bigint");
    expect(fn).toContain("select count(*)");
    expect(fn).not.toMatch(/returns\s+table/i);
    expect(fn).not.toMatch(/\bp_[a-z_]*\s+(text|uuid|integer)/);
  });

  it("is a definer read with an empty search_path, so RLS is not bypassed by accident", () => {
    const fn = functionBody();
    expect(fn).toContain("security definer");
    expect(fn).toContain("stable");
    expect(fn).toContain("set search_path = ''");
  });

  it("lets anonymous visitors execute it and nobody else", () => {
    expect(sql).toContain("revoke execute on function public.platform_member_count() from public");
    expect(sql).toContain(
      "grant execute on function public.platform_member_count() to anon, authenticated",
    );
  });

  it("adds no table, no row write and no policy change", () => {
    expect(sql).not.toMatch(/create\s+table/i);
    expect(sql).not.toMatch(/insert\s+into/i);
    expect(sql).not.toMatch(/update\s+public\./i);
    expect(sql).not.toMatch(/create\s+policy/i);
    expect(sql).not.toMatch(/disable\s+row\s+level\s+security/i);
    expect(sql).not.toMatch(/service_role/i);
  });
});

const READY: MemberCountRead = {
  count: 3862,
  failed: false,
  unsupported: false,
};

describe("memberCountLine", () => {
  it("formats real numbers with grouping", () => {
    expect(formatMemberCount(3862)).toBe("3,862");
    expect(formatMemberCount(1234567)).toBe("1,234,567");
    expect(formatMemberCount(0)).toBe("0");
  });

  it("turns a real count into the header line", () => {
    expect(memberCountLine(READY)).toEqual({
      count: 3862,
      number: "3,862",
      noun: "people",
    });
    expect(memberCountLine({ ...READY, count: 9 })).toEqual({
      count: 9,
      number: "9",
      noun: "people",
    });
  });

  it("says person, not people, for exactly one", () => {
    expect(memberCountLine({ ...READY, count: 1 })).toEqual({
      count: 1,
      number: "1",
      noun: "person",
    });
  });

  it("hides the line when there is nobody to count yet", () => {
    expect(memberCountLine({ ...READY, count: 0 })).toBeNull();
  });

  it("never prints a number it cannot support", () => {
    // A failed read and a missing migration both hide the line.
    const reads: MemberCountRead[] = [
      { count: null, failed: true, unsupported: false },
      { count: null, failed: false, unsupported: true },
    ];
    for (const read of reads) expect(memberCountLine(read)).toBeNull();
  });

  it("rejects values that are not a usable count", () => {
    expect(memberCountLine({ ...READY, count: -1 })).toBeNull();
    expect(memberCountLine({ ...READY, count: Number.NaN })).toBeNull();
    expect(
      memberCountLine({ ...READY, count: Number.POSITIVE_INFINITY }),
    ).toBeNull();
  });

  it("floors an unexpected fractional value rather than rounding it up", () => {
    expect(memberCountLine({ ...READY, count: 2.9 })).toMatchObject({
      count: 2,
      number: "2",
    });
  });
});

describe("landingCopy", () => {
  it("keeps the generic page when no city or interest is configured", () => {
    const copy = landingCopy({
      focusCity: "",
      focusInterest: "",
    });

    expect(copy.headline).toBe("Find your people through what you love.");
    expect(copy.primaryCta).toBe("Join the first tribe");
    expect(copy.focusCity).toBeNull();
    expect(copy.focusInterest).toBeNull();
  });

  it("names the city in the hero and the action", () => {
    const copy = landingCopy({
      focusCity: "Cairo",
      focusInterest: "",
    });

    expect(copy.headline).toBe("Find your people in Cairo.");
    expect(copy.primaryCta).toBe("Join the first Cairo tribe");
    expect(copy.subheadline).toContain("Cairo");
  });

  it("resolves the focus interest from the real catalogue", () => {
    const copy = landingCopy({
      focusCity: "Cairo",
      focusInterest: "photography",
    });

    expect(copy.headline).toBe("Find your photography people in Cairo.");
    expect(copy.focusInterest).toBe("photography");
    expect(copy.focusInterestLabel).toBe("Photography");
  });

  it("ignores an interest the catalogue no longer lists", () => {
    const copy = landingCopy({
      focusCity: "",
      focusInterest: "not-a-real-interest",
    });

    expect(copy.headline).toBe("Find your people through what you love.");
    expect(copy.focusInterest).toBeNull();
    expect(copy.focusInterestLabel).toBeNull();
  });
});
