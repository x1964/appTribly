import { describe, expect, it } from "vitest";
import {
  activeTribeTab,
  canInvite,
  isInviteOnly,
  isInvitedMember,
  isTribeVisibility,
  joinOutcome,
  tribeTabs,
} from "@/features/tribes/rules";

/**
 * The workspace's membership and navigation rules.
 *
 * These decide what the interface *offers*. The matching policy — who may
 * actually insert a membership row, read a message or move a task — lives in
 * PostgreSQL and is not exercised here: `npm run db:validate` parses the SQL, but
 * no test in this repository executes it.
 */

describe("visibility", () => {
  it("knows the four values the database accepts", () => {
    expect(isTribeVisibility("public")).toBe(true);
    expect(isTribeVisibility("private")).toBe(true);
    expect(isTribeVisibility("invite_only")).toBe(true);
    expect(isTribeVisibility("password")).toBe(true);
    expect(isTribeVisibility("secret")).toBe(false);
    expect(isTribeVisibility(null)).toBe(false);
  });

  it("treats only invite_only as invitation-only", () => {
    expect(isInviteOnly("invite_only")).toBe(true);
    expect(isInviteOnly("private")).toBe(false);
    expect(isInviteOnly(undefined)).toBe(false);
  });

  it("an invitation is a member-role row with status invited", () => {
    expect(isInvitedMember("member", "invited")).toBe(true);
    expect(isInvitedMember("moderator", "invited")).toBe(false);
    expect(isInvitedMember("member", "active")).toBe(false);
  });
});

describe("joinOutcome", () => {
  it("invite-only tribes have no self-service way in", () => {
    expect(joinOutcome("invite_only", null, null)).toBe("invitation_required");
    expect(joinOutcome("invite_only", "member", "pending")).toBe("already_pending");
  });

  it("reports an unanswered invitation before anything else", () => {
    expect(joinOutcome("invite_only", "member", "invited")).toBe("invited");
    expect(joinOutcome("public", "member", "invited")).toBe("invited");
  });

  it("keeps the public/private behaviour and asks for a password", () => {
    expect(joinOutcome("public", null, null)).toBe("join");
    expect(joinOutcome("private", null, null)).toBe("request");
    expect(joinOutcome("password", null, null)).toBe("enter_password");
    expect(joinOutcome("public", "member", "active")).toBe("already_active");
  });
});

describe("canInvite", () => {
  it("is owner and moderators only", () => {
    expect(canInvite("owner")).toBe(true);
    expect(canInvite("moderator")).toBe(true);
    expect(canInvite("member")).toBe(false);
    expect(canInvite(null)).toBe(false);
  });
});

describe("tribeTabs", () => {
  const communityTabs = ["overview", "posts", "events", "gallery", "tribes", "experiences", "members"];

  it("offers every community-facing tab to an active member, plus the workspace", () => {
    const memberTabs = tribeTabs("cairo-ts", "member", "active").map((tab) => tab.id);
    expect(memberTabs).toEqual([...communityTabs, "chat", "projects", "tasks"]);

    const ownerTabs = tribeTabs("cairo-ts", "owner", "active").map((tab) => tab.id);
    expect(ownerTabs).toEqual([...communityTabs, "chat", "projects", "tasks", "settings"]);

    const adminTabs = tribeTabs("cairo-ts", "admin", "active").map((tab) => tab.id);
    expect(adminTabs).toEqual([...communityTabs, "chat", "projects", "tasks", "settings"]);
  });

  it("shows the public tabs but not the workspace to anybody who is not an active member", () => {
    expect(tribeTabs("cairo-ts", null, null).map((tab) => tab.id)).toEqual(communityTabs);
    expect(tribeTabs("cairo-ts", "member", "pending").map((tab) => tab.id)).toEqual(communityTabs);
    expect(tribeTabs("cairo-ts", "member", "invited").map((tab) => tab.id)).toEqual(communityTabs);
    expect(tribeTabs("cairo-ts", "moderator", "active").map((tab) => tab.id)).toEqual([
      ...communityTabs,
      "chat",
      "projects",
      "tasks",
    ]);
  });

  it("builds hrefs from the slug", () => {
    const chat = tribeTabs("cairo-ts", "member", "active").find((tab) => tab.id === "chat");
    expect(chat?.href).toBe("/tribes/cairo-ts/chat");

    const experiences = tribeTabs("cairo-ts", null, null).find((tab) => tab.id === "experiences");
    expect(experiences?.href).toBe("/tribes/cairo-ts/experiences");
  });
});

describe("activeTribeTab", () => {
  it("maps the tribe root and nested paths to their tab", () => {
    expect(activeTribeTab("/tribes/cairo-ts", "cairo-ts")).toBe("overview");
    expect(activeTribeTab("/tribes/cairo-ts/posts", "cairo-ts")).toBe("posts");
    expect(activeTribeTab("/tribes/cairo-ts/events/new", "cairo-ts")).toBe("events");
    expect(activeTribeTab("/tribes/cairo-ts/gallery", "cairo-ts")).toBe("gallery");
    expect(activeTribeTab("/tribes/cairo-ts/tribes", "cairo-ts")).toBe("tribes");
    expect(activeTribeTab("/tribes/cairo-ts/experiences", "cairo-ts")).toBe("experiences");
    expect(activeTribeTab("/tribes/cairo-ts/chat", "cairo-ts")).toBe("chat");
    expect(activeTribeTab("/tribes/cairo-ts/projects/new", "cairo-ts")).toBe("projects");
    expect(activeTribeTab("/tribes/cairo-ts/tasks/new", "cairo-ts")).toBe("tasks");
    expect(activeTribeTab("/tribes/cairo-ts/settings", "cairo-ts")).toBe("settings");
  });

  it("falls back to the overview for an unknown segment", () => {
    expect(activeTribeTab("/tribes/cairo-ts/whatever", "cairo-ts")).toBe("overview");
    expect(activeTribeTab("/tribes/other-tribe/chat", "cairo-ts")).toBe("overview");
  });
});
