import { describe, expect, it } from "vitest";
import { checkInColumnState, computeCheckInStats, type CheckInActivityDay } from "@/features/check-ins/rules";

const TODAY = "2026-12-03"; // a Thursday

function days(...isoDates: string[]): CheckInActivityDay[] {
  return isoDates.map((day) => ({ day, checkInCount: 1, itemCount: 2 }));
}

describe("computeCheckInStats", () => {
  it("returns zeros for a member with no Check-ins", () => {
    const stats = computeCheckInStats([], TODAY);
    expect(stats.daysCheckedIn).toBe(0);
    expect(stats.totalCheckIns).toBe(0);
    expect(stats.totalItems).toBe(0);
    expect(stats.currentStreak).toBe(0);
    expect(stats.longestStreak).toBe(0);
    expect(stats.checkedInToday).toBe(false);
    expect(stats.week).toHaveLength(7);
    expect(stats.week.at(-1)?.isToday).toBe(true);
    expect(stats.week.every((day) => !day.checked)).toBe(true);
  });

  it("counts a streak ending today", () => {
    const stats = computeCheckInStats(days("2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03"), TODAY);
    expect(stats.currentStreak).toBe(4);
    expect(stats.checkedInToday).toBe(true);
  });

  it("keeps the streak alive when today has no Check-in yet but yesterday does", () => {
    const stats = computeCheckInStats(days("2026-12-01", "2026-12-02"), TODAY);
    expect(stats.currentStreak).toBe(2);
    expect(stats.checkedInToday).toBe(false);
  });

  it("breaks the streak after a full missed day", () => {
    const stats = computeCheckInStats(days("2026-11-30", "2026-12-01"), TODAY);
    expect(stats.currentStreak).toBe(0);
  });

  it("finds the longest streak anywhere in history", () => {
    const stats = computeCheckInStats(
      days("2026-11-20", "2026-11-21", "2026-11-22", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28"),
      TODAY,
    );
    expect(stats.longestStreak).toBe(4);
    expect(stats.currentStreak).toBe(0);
  });

  it("treats two Check-ins on one day as one streak day", () => {
    const stats = computeCheckInStats(
      [
        { day: "2026-12-02", checkInCount: 2, itemCount: 5 },
        { day: "2026-12-03", checkInCount: 1, itemCount: 3 },
      ],
      TODAY,
    );
    // The rollup already groups by day, but duplicates must never inflate a streak.
    const statsWithDupes = computeCheckInStats(
      [
        { day: "2026-12-03", checkInCount: 1, itemCount: 1 },
        { day: "2026-12-03", checkInCount: 1, itemCount: 1 },
      ],
      TODAY,
    );
    expect(stats.currentStreak).toBe(2);
    expect(stats.daysCheckedIn).toBe(2);
    expect(stats.totalCheckIns).toBe(3);
    expect(stats.totalItems).toBe(8);
    expect(statsWithDupes.currentStreak).toBe(1);
    expect(statsWithDupes.daysCheckedIn).toBe(1);
  });

  it("marks the checked days inside the seven-day window", () => {
    const stats = computeCheckInStats(days("2026-11-28", "2026-12-03"), TODAY);
    const checked = stats.week.filter((day) => day.checked).map((day) => day.date);
    expect(checked).toEqual(["2026-11-28", "2026-12-03"]);
    // Seven consecutive days ending on today, oldest first.
    expect(stats.week.map((day) => day.date)).toEqual([
      "2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30",
      "2026-12-01", "2026-12-02", "2026-12-03",
    ]);
    expect(stats.week.at(-1)?.isToday).toBe(true);
    expect(stats.week.every((day) => /^[SMTWFSS]$/.test(day.weekday))).toBe(true);
  });

  it("crosses month and year boundaries without shifting a day", () => {
    const stats = computeCheckInStats(days("2025-12-30", "2025-12-31", "2026-01-01"), "2026-01-01");
    expect(stats.currentStreak).toBe(3);
    expect(stats.longestStreak).toBe(3);
  });
});

describe("checkInColumnState", () => {
  const base = {
    id: "p1",
    username: "sara",
    displayName: "Sara",
    avatarUrl: null,
    isSelf: false,
    isFavorite: false,
    checkedInToday: false,
    checkInVisibility: null,
    entry: null,
  };

  it("is empty when nobody checked in today", () => {
    expect(checkInColumnState(base)).toBe("empty");
  });

  it("is open whenever the database returned an entry", () => {
    expect(
      checkInColumnState({
        ...base,
        checkedInToday: true,
        checkInVisibility: "friends",
        entry: { id: "c1", date: TODAY, note: null, visibility: "friends", items: [] },
      }),
    ).toBe("open");
  });

  it("locks a friends-visibility check-in until the viewer checks in", () => {
    expect(
      checkInColumnState({ ...base, checkedInToday: true, checkInVisibility: "friends" }),
    ).toBe("locked_checkin");
  });

  it("marks an only-me check-in as private rather than check-in-gated", () => {
    expect(
      checkInColumnState({ ...base, checkedInToday: true, checkInVisibility: "only_me" }),
    ).toBe("locked_private");
  });
});
