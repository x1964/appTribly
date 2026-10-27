import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  formatMemberCount,
  memberCountCopy,
  type MemberCountRead,
} from "@/features/marketing/rules";

/**
 * The public member count: its SQL contract and its pure copy.
 *
 * These do not execute Postgres. They pin the one property the feature rests on
 * — that the number is an aggregate over completed profiles with no member rows
 * and no write path — and the three states the hero must distinguish (a real
 * number, a failed read, and no data). Postgres behaviour still has to be
 * checked against a database with 0050 applied.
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

describe("memberCountCopy", () => {
  it("formats real numbers with grouping", () => {
    expect(formatMemberCount(3862)).toBe("3,862");
    expect(formatMemberCount(1234567)).toBe("1,234,567");
    expect(formatMemberCount(0)).toBe("0");
  });

  it("states the definition instead of a vague 'people on' claim", () => {
    expect(memberCountCopy(3862)).toEqual({
      number: "3,862",
      sentence: "people have set up their Tribly profile",
    });
    expect(memberCountCopy(1)).toEqual({
      number: "1",
      sentence: "person has set up their Tribly profile",
    });
  });

  it("never prints a number it cannot support", () => {
    // A failed read, a missing migration and a genuine zero all hide the line.
    const reads: MemberCountRead[] = [
      { count: null, failed: true, unsupported: false },
      { count: null, failed: false, unsupported: true },
      { count: 0, failed: false, unsupported: false },
    ];
    for (const read of reads) expect(memberCountCopy(read.count)).toBeNull();
  });

  it("rejects values that are not a usable count", () => {
    expect(memberCountCopy(null)).toBeNull();
    expect(memberCountCopy(-1)).toBeNull();
    expect(memberCountCopy(Number.NaN)).toBeNull();
    expect(memberCountCopy(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it("floors an unexpected fractional value rather than rounding it up", () => {
    expect(memberCountCopy(2.9)).toEqual({
      number: "2",
      sentence: "people have set up their Tribly profile",
    });
  });
});
