import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CIRCLE_CARD_FACE_LIMIT,
  activeCircleTab,
  circleAlbumPath,
  circleCardFaces,
  circleFloat,
  circleFriendSlots,
  circleInviteUrl,
  circleJoinPath,
  circleMemberSummary,
  circlePath,
  circleStreakLabel,
  circleTabs,
  isCircleColor,
  isCircleIcon,
} from "@/features/circles/rules";
import {
  circleAlbumCaptionSchema,
  circleShareTokenSchema,
  createCircleSchema,
  updateCircleSchema,
} from "@/features/circles/schemas";
import {
  CIRCLE_ALBUM_CAPTION_LENGTH,
  CIRCLE_COLOR_VALUES,
  CIRCLE_COLORS,
  CIRCLE_DESCRIPTION_LENGTH,
  CIRCLE_ICON_VALUES,
  CIRCLE_ICONS,
  CIRCLE_MEMBER_LIMIT,
  CIRCLE_SHARE_TOKEN_LENGTH,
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
    expect(circlePath("abc")).toBe("/connections/circles/abc");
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

  it("drifts the shelf discs out of step, deterministically", () => {
    // Same index, same motion: the shelf must not reshuffle on a re-render.
    expect(circleFloat(3)).toEqual(circleFloat(3));

    // Neighbours differ on at least one axis, so the shelf never marches in
    // lockstep, and every value stays in the gentle range the shelf documents.
    for (let index = 0; index < 6; index += 1) {
      const drift = circleFloat(index);
      expect(drift.duration).toBeGreaterThanOrEqual(4);
      expect(drift.duration).toBeLessThanOrEqual(7);
      expect(drift.distance).toBeGreaterThan(0.7);
      expect(drift.distance).toBeLessThanOrEqual(1.4);
      expect(drift.tilt).toBeGreaterThan(0);
      expect(drift.tilt).toBeLessThanOrEqual(2);
      expect(drift.delay).toBeLessThanOrEqual(0);

      const next = circleFloat(index + 1);
      expect([drift.duration, drift.delay, drift.distance, drift.tilt]).not.toEqual([
        next.duration,
        next.delay,
        next.distance,
        next.tilt,
      ]);
    }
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

describe("the circle's own line", () => {
  it("defaults an omitted line to empty and trims one that is given", () => {
    const parsed = createCircleSchema.safeParse({
      name: "Coffee people",
      color: CIRCLE_COLOR_VALUES[0],
      icon: CIRCLE_ICON_VALUES[0],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.description).toBe("");

    const edited = updateCircleSchema.safeParse({
      name: "Coffee people",
      description: "  Coffee and code.  ",
      color: CIRCLE_COLOR_VALUES[0],
      icon: CIRCLE_ICON_VALUES[0],
    });
    expect(edited.success).toBe(true);
    if (edited.success) expect(edited.data.description).toBe("Coffee and code.");
  });

  it("refuses a line longer than the database accepts", () => {
    const parsed = updateCircleSchema.safeParse({
      name: "Coffee people",
      description: "x".repeat(CIRCLE_DESCRIPTION_LENGTH.max + 1),
      color: CIRCLE_COLOR_VALUES[0],
      icon: CIRCLE_ICON_VALUES[0],
    });
    expect(parsed.success).toBe(false);
  });
});

describe("the workspace tabs and the invite link", () => {
  it("routes the chat at the circle and the album beneath it", () => {
    expect(circlePath("abc")).toBe("/connections/circles/abc");
    expect(circleAlbumPath("abc")).toBe("/connections/circles/abc/album");
    expect(circleTabs("abc").map((tab) => tab.id)).toEqual(["chat", "album"]);
  });

  it("marks the album tab for the album and its children", () => {
    expect(activeCircleTab("/connections/circles/abc", "abc")).toBe("chat");
    expect(activeCircleTab("/connections/circles/abc/album", "abc")).toBe("album");
    expect(activeCircleTab("/connections/circles/abc/album/anything", "abc")).toBe("album");
  });

  it("builds an absolute invite URL from the page token", () => {
    const token = "a".repeat(CIRCLE_SHARE_TOKEN_LENGTH);
    expect(circleJoinPath(token)).toBe(`/connections/circles/join/${token}`);
    expect(circleInviteUrl("https://tribly.app/", token)).toBe(
      `https://tribly.app/connections/circles/join/${token}`,
    );
  });

  it("accepts only a 32-hex invite token", () => {
    expect(circleShareTokenSchema.safeParse("A".repeat(32)).success).toBe(true);
    expect(circleShareTokenSchema.safeParse("a".repeat(31)).success).toBe(false);
    expect(circleShareTokenSchema.safeParse("z".repeat(32)).success).toBe(false);
  });
});

describe("the streak badge", () => {
  it("draws a real streak and stays silent at zero", () => {
    expect(circleStreakLabel(0)).toBeNull();
    expect(circleStreakLabel(-3)).toBeNull();
    expect(circleStreakLabel(Number.NaN)).toBeNull();
    expect(circleStreakLabel(1)).toBe("1 day streak");
    expect(circleStreakLabel(4)).toBe("4 days streak");
  });
});

describe("album input validation", () => {
  it("keeps a caption inside the database's limit", () => {
    expect(circleAlbumCaptionSchema.safeParse("  The first coffee  ").success).toBe(true);
    expect(
      circleAlbumCaptionSchema.safeParse("x".repeat(CIRCLE_ALBUM_CAPTION_LENGTH.max + 1))
        .success,
    ).toBe(false);
  });
});
