import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CIRCLE_CARD_FACE_LIMIT,
  circleCardFaces,
  circleFriendSlots,
  circleMemberSummary,
  circlePath,
  isCircleColor,
  isCircleIcon,
} from "@/features/circles/rules";
import { createCircleSchema } from "@/features/circles/schemas";
import {
  CIRCLE_COLOR_VALUES,
  CIRCLE_COLORS,
  CIRCLE_ICON_VALUES,
  CIRCLE_ICONS,
  CIRCLE_MEMBER_LIMIT,
} from "@/lib/constants";
import type { CircleMember } from "@/features/circles/types";

/**
 * Circle rules are presentation and input rules. Authorization is in
 * supabase/migrations/0020_circles.sql (RLS plus two SECURITY DEFINER functions)
 * and is not asserted here. What *is* asserted is that the values the interface
 * offers are the values the CHECK constraints accept, and that a card's face
 * count cannot exceed the real member total.
 */

function member(index: number): CircleMember {
  return {
    memberId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    username: `member${index}`,
    displayName: `Member ${index}`,
    avatarUrl: null,
    isOwner: index === 0,
    addedAt: "2026-01-01T00:00:00.000Z",
  };
}

function uuid(index: number): string {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

describe("circle colour and icon values", () => {
  it("accepts exactly the palette and symbols the form offers", () => {
    for (const colour of CIRCLE_COLOR_VALUES) expect(isCircleColor(colour)).toBe(true);
    for (const icon of CIRCLE_ICON_VALUES) expect(isCircleIcon(icon)).toBe(true);

    for (const other of ["#ffffff", "red", "", null, undefined]) {
      expect(isCircleColor(other)).toBe(false);
    }
    for (const other of ["smile", "", null, undefined]) {
      expect(isCircleIcon(other)).toBe(false);
    }
  });

  it("keeps the TypeScript lists and the SQL constraints in step", () => {
    const sql = readFileSync(
      fileURLToPath(new URL("../../supabase/migrations/0020_circles.sql", import.meta.url)),
      "utf8",
    );

    for (const colour of CIRCLE_COLORS) expect(sql).toContain(colour.value);
    for (const icon of CIRCLE_ICONS) expect(sql).toContain(`'${icon.value}'`);
  });
});

describe("circle presentation", () => {
  it("builds the circle route inside Connections", () => {
    expect(circlePath("abc")).toBe("/friends/circles/abc");
  });

  it("draws a real singular and plural member count", () => {
    expect(circleMemberSummary(0)).toBe("0 members");
    expect(circleMemberSummary(1)).toBe("1 member");
    expect(circleMemberSummary(24)).toBe("24 members");
  });

  it("never shows more faces than the member total", () => {
    const members = Array.from({ length: 9 }, (_, index) => member(index));
    const { visible, hiddenCount } = circleCardFaces(members);
    expect(visible).toHaveLength(CIRCLE_CARD_FACE_LIMIT);
    expect(hiddenCount).toBe(9 - CIRCLE_CARD_FACE_LIMIT);
    expect(circleCardFaces([])).toEqual({ visible: [], hiddenCount: 0 });
  });

  it("counts the owner in the member limit", () => {
    expect(circleFriendSlots(0)).toBe(CIRCLE_MEMBER_LIMIT - 1);
    expect(circleFriendSlots(CIRCLE_MEMBER_LIMIT - 1)).toBe(0);
    expect(circleFriendSlots(CIRCLE_MEMBER_LIMIT)).toBe(0);
  });
});

describe("createCircleSchema", () => {
  it("trims the name and accepts a palette colour and symbol", () => {
    const parsed = createCircleSchema.safeParse({
      name: "  Coffee people  ",
      color: CIRCLE_COLOR_VALUES[1],
      icon: CIRCLE_ICON_VALUES[2],
      memberIds: [uuid(1), uuid(2)],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.name).toBe("Coffee people");
      expect(parsed.data.memberIds).toHaveLength(2);
    }
  });

  it("rejects a short name, an unknown colour and too many friends", () => {
    const base = {
      name: "Coffee people",
      color: CIRCLE_COLOR_VALUES[0],
      icon: CIRCLE_ICON_VALUES[0],
      memberIds: [] as string[],
    };

    expect(createCircleSchema.safeParse({ ...base, name: "a" }).success).toBe(false);
    expect(createCircleSchema.safeParse({ ...base, color: "#ffffff" }).success).toBe(false);
    expect(createCircleSchema.safeParse({ ...base, icon: "smile" }).success).toBe(false);
    expect(
      createCircleSchema.safeParse({
        ...base,
        memberIds: Array.from({ length: CIRCLE_MEMBER_LIMIT }, (_, index) => uuid(index)),
      }).success,
    ).toBe(false);
  });
});
