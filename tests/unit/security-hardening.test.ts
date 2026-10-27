import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Contract tests for supabase/migrations/0048_security_hardening.sql.
 *
 * These do not run Postgres; they pin the statements the audit depends on so a
 * later edit cannot quietly drop the RLS enable, the caller guard or the
 * column privilege while the sentence around it still reads as if it were
 * there. Each assertion names the attack it prevents.
 */

const sql = readFileSync(
  new URL("../../supabase/migrations/0048_security_hardening.sql", import.meta.url),
  "utf8",
);

function section(heading: string, end: string): string {
  const start = sql.indexOf(heading);
  expect(start).toBeGreaterThan(-1);
  const stop = sql.indexOf(end, start);
  return sql.slice(start, stop === -1 ? undefined : stop);
}

describe("0048: circle invite tokens", () => {
  it("turns RLS on, because the owner-only policy was inert without it", () => {
    expect(sql).toContain("alter table public.circle_share_links enable row level security");
  });
});

describe("0048: relationship helpers answer for the caller only", () => {
  it("scopes the shared-interest helpers to auth.uid()", () => {
    const count = section(
      "create or replace function public.shared_interest_count",
      "create or replace function public.shared_interest_list",
    );
    const list = section(
      "create or replace function public.shared_interest_list",
      "create or replace function public.shared_goal_count",
    );
    const goals = section(
      "create or replace function public.shared_goal_count",
      "comment on function public.shared_interest_count",
    );

    expect(count).toContain("viewer = auth.uid()");
    expect(list).toContain("viewer = auth.uid()");
    expect(goals).toContain("viewer = auth.uid()");
  });

  it("scopes is_following to the caller", () => {
    const fn = section(
      "create or replace function public.is_following",
      "comment on function public.is_following",
    );
    expect(fn).toContain("p_follower = auth.uid()");
  });

  it("does not leave EXECUTE with PUBLIC or anon", () => {
    for (const signature of [
      "shared_interest_count(uuid, uuid)",
      "shared_interest_list(uuid, uuid)",
      "shared_goal_count(uuid, uuid)",
      "is_following(uuid, uuid)",
      "viewer_birth_date()",
      "profile_zodiac(uuid)",
    ]) {
      expect(sql).toContain(`revoke execute on function public.${signature} from public, anon`);
    }
  });
});

describe("0048: date of birth", () => {
  it("withholds birth_date from the authenticated column grant", () => {
    const grantStart = sql.indexOf("grant select (\n  id,");
    const grantEnd = sql.indexOf(") on public.profiles to authenticated;", grantStart);
    expect(grantStart).toBeGreaterThan(-1);
    expect(grantEnd).toBeGreaterThan(grantStart);

    const grant = sql.slice(grantStart, grantEnd);
    expect(grant).toContain("occupation");
    expect(grant).toContain("country");
    expect(grant).not.toContain("birth_date");
    expect(sql).toContain("revoke select on public.profiles from authenticated");
  });

  it("lets the owner read their own date through one definer function", () => {
    const fn = section(
      "create or replace function public.viewer_birth_date()",
      "comment on function public.viewer_birth_date()",
    );
    expect(fn).toContain("security definer");
    expect(fn).toContain("set search_path = ''");
    expect(fn).toContain("where p.id = auth.uid()");
    expect(fn).not.toContain("p_profile");
  });

  it("gives the view a derived sign instead of the date", () => {
    const view = section(
      "create view public.v_profile_detail",
      "grant select on public.v_profile_detail",
    );
    expect(view).toContain("public.profile_zodiac(p.id) as zodiac");
    expect(view).not.toContain("p.birth_date");
    expect(view).toContain("security_invoker = true");
  });

  it("derives the same twelve boundaries as zodiacFor()", () => {
    const fn = section(
      "create or replace function public.profile_zodiac",
      "comment on function public.profile_zodiac",
    );
    for (const sign of [
      "Aquarius",
      "Pisces",
      "Aries",
      "Taurus",
      "Gemini",
      "Cancer",
      "Leo",
      "Virgo",
      "Libra",
      "Scorpio",
      "Sagittarius",
      "Capricorn",
    ]) {
      expect(fn).toContain(`'${sign}'`);
    }
    expect(fn).toContain("public.profile_is_readable(p_profile)");
  });
});

describe("0048: post picture ownership", () => {
  it("binds object_path to the uploader's folder", () => {
    expect(sql).toContain("split_part(object_path, '/', 1) = author_id::text");
    expect(sql).toContain("split_part(object_path, '/', 1) = auth.uid()::text");
  });

  it("refuses a new key outside the caller's folder before touching rows", () => {
    const fn = section(
      "create or replace function public.replace_post_images",
      "comment on function public.replace_post_images",
    );
    const guard = fn.indexOf("POST_IMAGE_PATH_INVALID");
    const firstDelete = fn.indexOf("delete from public.post_images");
    expect(guard).toBeGreaterThan(-1);
    expect(firstDelete).toBeGreaterThan(guard);
  });

  it("keeps the storage visibility check tied to the uploader", () => {
    const fn = section(
      "create or replace function public.post_image_visible",
      "comment on function public.post_image_visible",
    );
    expect(fn).toContain("split_part(pi.object_path, '/', 1) = pi.author_id::text");
  });
});

describe("0048: community post detachment", () => {
  it("asks whether the community exists without the caller's RLS", () => {
    const fn = section(
      "create or replace function public.community_exists",
      "comment on function public.community_exists",
    );
    expect(fn).toContain("security definer");
    expect(fn).toContain("set search_path = ''");
    expect(fn).toContain("from public.tribes t where t.id = p_community");
  });

  it("uses the helper in the distribution trigger", () => {
    const trigger = section(
      "create or replace function public.posts_enforce_distribution()",
      "comment on function public.posts_enforce_distribution()",
    );
    expect(trigger).toContain("public.community_exists(old.tribe_id)");
    expect(trigger).not.toContain("exists (select 1 from public.tribes");
  });
});

describe("0048: community affiliations", () => {
  it("requires the manager to be able to see the affiliated community", () => {
    const policy = section(
      "create policy community_affiliations_insert_manager",
      "-- ---------------------------------------------------------------------------\n-- 8.",
    );
    expect(policy).toContain("public.tribe_viewable_by(affiliated_tribe_id, auth.uid())");
  });
});
