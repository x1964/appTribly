import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkInFormSchema } from "@/features/check-ins/schemas";

describe("Check-in input", () => {
  it("accepts multiple activities and visibility", () => {
    const result = checkInFormSchema.safeParse({
      checkInDate: "2026-11-01",
      note: "A focused evening",
      visibility: "friends",
      items: [
        { title: "Writing code", emoji: "👾" },
        { title: "Walk outside", emoji: "🚶" },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("rejects an empty activity list and invalid dates", () => {
    expect(checkInFormSchema.safeParse({ checkInDate: "2026-11-01", visibility: "friends", items: [] }).success).toBe(false);
    expect(checkInFormSchema.safeParse({ checkInDate: "not-a-date", visibility: "friends", items: [{ title: "Reading", emoji: "📚" }] }).success).toBe(false);
  });
});

describe("Check-in migration invariants", () => {
  const migration = readFileSync("supabase/migrations/0054_check_ins.sql", "utf8");

  it("uses the existing posts table and one unique activity per Check-in", () => {
    expect(migration).toContain("alter table public.posts");
    expect(migration).toContain("posts_one_check_in_activity_idx");
    expect(migration).toContain("post_kind");
    expect(migration).toContain("check_in_id");
  });

  it("derives the caller inside transactional RPCs", () => {
    expect(migration).toContain("v_user uuid := auth.uid();");
    expect(migration).toContain("public.create_check_in");
    expect(migration).toContain("public.update_check_in");
    expect(migration).toContain("public.delete_check_in");
    expect(migration).toContain("alter table public.check_ins enable row level security;");
  });
});
