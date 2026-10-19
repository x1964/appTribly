import { describe, expect, it } from "vitest";
import {
  MOBILE_NAV_IDS,
  activeNavItemId,
  groupItems,
  isNavItemActive,
  navigationItems,
  pageTitleFor,
  profileHref,
  type ShellUser,
} from "@/components/layout/navigation";

const VIEWER: ShellUser = {
  displayName: "Sara Ahmed",
  avatarUrl: null,
  username: "sara",
  role: "Frontend Developer",
};

const SIGNED_OUT = navigationItems(null);
const SIGNED_IN = navigationItems(VIEWER);

describe("navigationItems", () => {
  it("lists only destinations that exist for a visitor without a profile", () => {
    expect(SIGNED_OUT.map((item) => item.id)).toEqual([
      "feed",
      "dashboard",
      "discover",
      "tribes",
      "sessions",
    ]);
    expect(SIGNED_OUT.every((item) => item.href.startsWith("/"))).toBe(true);
  });

  it("adds the personal destinations only for a signed-in member", () => {
    const personal = groupItems(SIGNED_IN, "personal");
    expect(personal.map((item) => item.id)).toEqual(["friends", "profile", "settings"]);
    expect(personal[1]?.href).toBe(profileHref("sara"));
  });

  it("keeps every id unique and every label non-empty", () => {
    const ids = SIGNED_IN.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(SIGNED_IN.every((item) => item.label.trim().length > 0)).toBe(true);
  });

  it("only points the bottom bar at destinations that exist for that viewer", () => {
    const ids = SIGNED_IN.map((item) => item.id);
    for (const id of MOBILE_NAV_IDS) {
      expect(ids).toContain(id);
    }

    const signedOutIds = SIGNED_OUT.map((item) => item.id);
    // "profile" needs a username, so it drops out rather than becoming a dead link.
    expect(MOBILE_NAV_IDS.filter((id) => !signedOutIds.includes(id))).toEqual(["profile"]);
  });
});

describe("isNavItemActive", () => {
  it("matches nested routes for a section", () => {
    expect(isNavItemActive("/tribes", { href: "/tribes", match: "prefix" })).toBe(true);
    expect(isNavItemActive("/tribes/new", { href: "/tribes", match: "prefix" })).toBe(true);
    expect(isNavItemActive("/tribes/rust-cairo", { href: "/tribes", match: "prefix" })).toBe(true);
  });

  it("does not match a sibling route that merely shares a prefix", () => {
    expect(isNavItemActive("/tribesomething", { href: "/tribes", match: "prefix" })).toBe(false);
    expect(isNavItemActive("/feedbacks", { href: "/feed", match: "prefix" })).toBe(false);
  });

  it("matches an exact destination only when it is the whole pathname", () => {
    const dashboard = { href: "/dashboard", match: "exact" } as const;
    expect(isNavItemActive("/dashboard", dashboard)).toBe(true);
    expect(isNavItemActive("/dashboard/extra", dashboard)).toBe(false);
  });
});

describe("activeNavItemId", () => {
  it.each([
    ["/feed", "feed"],
    ["/feed/8b1c", "feed"],
    ["/dashboard", "dashboard"],
    ["/discover", "discover"],
    ["/tribes", "tribes"],
    ["/tribes/new", "tribes"],
    ["/tribes/rust-cairo", "tribes"],
    ["/sessions", "sessions"],
    ["/sessions/new", "sessions"],
    ["/sessions/42", "sessions"],
    ["/friends", "friends"],
    ["/settings/profile", "settings"],
    ["/settings/safety", "settings"],
  ])("resolves %s to %s", (pathname, expected) => {
    expect(activeNavItemId(pathname, SIGNED_IN)).toBe(expected);
  });

  it("highlights Profile only on the viewer's own profile", () => {
    expect(activeNavItemId("/members/sara", SIGNED_IN)).toBe("profile");
    expect(activeNavItemId("/members/someone-else", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/members/someone-else", SIGNED_OUT)).toBeNull();
  });

  it("returns null for routes that are not navigation destinations", () => {
    expect(activeNavItemId("/onboarding", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/login", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/", SIGNED_IN)).toBeNull();
  });

  it("never lights up two unrelated destinations at once", () => {
    const pathnames = [
      "/feed",
      "/feed/1",
      "/dashboard",
      "/discover",
      "/tribes/new",
      "/tribes/rust",
      "/sessions/9",
      "/members/sara",
      "/settings/safety",
    ];

    for (const pathname of pathnames) {
      const active = SIGNED_IN.filter((item) => isNavItemActive(pathname, item));
      expect(
        active.filter((item) => item.match === "prefix").length,
        `${pathname} matched ${active.map((item) => item.id).join(", ")}`,
      ).toBeLessThanOrEqual(1);
    }
  });
});

describe("pageTitleFor", () => {
  it("describes the real route hierarchy", () => {
    expect(pageTitleFor("/feed")).toBe("Feed");
    expect(pageTitleFor("/feed/8b1c")).toBe("Post");
    expect(pageTitleFor("/tribes")).toBe("Tech tribes");
    expect(pageTitleFor("/tribes/new")).toBe("Start a tribe");
    expect(pageTitleFor("/tribes/rust-cairo")).toBe("Tribe");
    expect(pageTitleFor("/sessions/new")).toBe("Host a session");
    expect(pageTitleFor("/sessions/42")).toBe("Session");
    expect(pageTitleFor("/members/sara")).toBe("Profile");
    expect(pageTitleFor("/friends")).toBe("Friends");
    expect(pageTitleFor("/settings/safety")).toBe("Settings");
    expect(pageTitleFor("/onboarding")).toBe("Set up your profile");
  });

  it("returns nothing for a pathname it does not know", () => {
    expect(pageTitleFor("/")).toBeNull();
    expect(pageTitleFor("/login")).toBeNull();
  });
});
