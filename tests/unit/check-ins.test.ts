import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkInFormSchema } from "@/features/check-ins/schemas";
import { checkInReminderDue, checkInResetClock, msUntilLocalMidnight } from "@/features/check-ins/rules";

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

  it("accepts the everyone audience and still rejects unknown values", () => {
    const items = [{ title: "Reading", emoji: "📚" }];
    expect(checkInFormSchema.safeParse({ checkInDate: "2026-11-01", visibility: "everyone", items }).success).toBe(true);
    expect(checkInFormSchema.safeParse({ checkInDate: "2026-11-01", visibility: "public", items }).success).toBe(false);
  });
});

describe("the daily reminder nudge", () => {
  it("is due only while reminders are on and today has no Check-in", () => {
    expect(checkInReminderDue({ enabled: true, checkedInToday: false })).toBe(true);
    expect(checkInReminderDue({ enabled: true, checkedInToday: true })).toBe(false);
    expect(checkInReminderDue({ enabled: false, checkedInToday: false })).toBe(false);
    expect(checkInReminderDue({ enabled: false, checkedInToday: true })).toBe(false);
  });

  it("counts down to the next local midnight and formats it as HH:MM:SS", () => {
    // Local-time constructors keep the expectation timezone-independent.
    const tenThirty = new Date(2026, 0, 15, 10, 30, 0).getTime();
    expect(msUntilLocalMidnight(tenThirty)).toBe(13.5 * 3_600_000);
    // One second before midnight leaves exactly one second.
    const almostMidnight = new Date(2026, 0, 15, 23, 59, 59).getTime();
    expect(msUntilLocalMidnight(almostMidnight)).toBe(1_000);
    // Exactly midnight belongs to the new day: a full day remains.
    const midnight = new Date(2026, 0, 16, 0, 0, 0).getTime();
    expect(msUntilLocalMidnight(midnight)).toBe(24 * 3_600_000);

    expect(checkInResetClock(0)).toBe("00:00:00");
    expect(checkInResetClock(3_723_000)).toBe("01:02:03");
    expect(checkInResetClock(86_399_000)).toBe("23:59:59");
    expect(checkInResetClock(90_061_000)).toBe("25:01:01");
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

describe("Check-in stats migration invariants", () => {
  const migration = readFileSync("supabase/migrations/0062_check_in_activity_stats.sql", "utf8");

  it("scopes the stats read to the caller", () => {
    expect(migration).toContain("public.my_check_in_activity");
    expect(migration).toContain("c.user_id = auth.uid()");
    expect(migration).toContain("security definer");
    expect(migration).toContain("set search_path = ''");
    expect(migration).toContain("grant execute on function public.my_check_in_activity() to authenticated;");
  });

  it("keeps the feed activity text derived inside the database", () => {
    expect(migration).toContain("public.check_in_activity_content(p_check_in)");
    expect(migration).toContain("checked in");
    // The RPCs must call the check-in-keyed helper, not the dropped user-keyed one.
    expect(migration).toContain("public.check_in_activity_content(v_check_in)");
    expect(migration).toContain("public.check_in_activity_content(p_check_in)");
  });
});

describe("Check-in feed teaser migration invariants", () => {
  const migration = readFileSync("supabase/migrations/0065_check_in_feed_teaser.sql", "utf8");

  it("keeps the teaser text generic so a locked Check-in leaks nothing", () => {
    expect(migration).toContain("submitted their check-in");
    // The item names must not be reachable from the post body.
    expect(migration).not.toContain("title_snapshot");
    // Historical posts are rewritten to the generic text.
    expect(migration).toContain("update public.posts");
    expect(migration).toContain("post_kind = 'check_in'");
  });

  it("lets the post follow its audience while the Check-in keeps its gate", () => {
    // The recreated policy drops the check_in_is_visible clause for posts…
    const policy = migration.slice(migration.indexOf("create policy posts_select_visible"));
    expect(policy).toContain("audience = 'friends'");
    expect(policy).toContain("public.friendship_status(auth.uid(), author_id) = 'friends'");
    expect(policy.slice(0, policy.indexOf(";"))).not.toContain("check_in_is_visible");
    // …but the visibility helper itself is untouched by this migration.
    expect(migration).not.toContain("create or replace function public.check_in_is_visible");
  });

  it("answers teaser visibility in one batched, caller-scoped RPC", () => {
    expect(migration).toContain("public.visible_check_in_ids(p_ids uuid[])");
    expect(migration).toContain("public.check_in_is_visible(c.id)");
    expect(migration).toContain("set search_path = ''");
    expect(migration).toContain("revoke all on function public.visible_check_in_ids(uuid[]) from public, anon;");
    expect(migration).toContain("grant execute on function public.visible_check_in_ids(uuid[]) to authenticated;");
  });
});
