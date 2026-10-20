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
  it("is exactly the five product destinations, in order", () => {
    // The product's primary navigation is fixed at five items. This is the guard
    // against a destination being added or dropped without the change being
    // deliberate.
    expect(SIGNED_IN.map((item) => item.id)).toEqual([
      "feed",
      "discover",
      "friends",
      "tribes",
      "profile",
    ]);
    expect(SIGNED_IN.map((item) => item.label)).toEqual([
      "Feed",
      "Discover",
      "Connections",
      "Communities",
      "Profiles",
    ]);
    expect(SIGNED_IN.every((item) => item.href.startsWith("/"))).toBe(true);
  });

  it("lists only destinations that exist for a visitor without a profile", () => {
    expect(SIGNED_OUT.map((item) => item.id)).toEqual(["feed", "discover", "tribes"]);
    expect(SIGNED_OUT.every((item) => item.href.startsWith("/"))).toBe(true);
  });

  it("keeps the personal destinations behind a profile row", () => {
    const personal = groupItems(SIGNED_IN, "personal");
    expect(personal.map((item) => item.id)).toEqual(["friends", "tribes", "profile"]);
    expect(personal[2]?.href).toBe(profileHref("sara"));
  });

  it("keeps every id unique and every label non-empty", () => {
    const ids = SIGNED_IN.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(SIGNED_IN.every((item) => item.label.trim().length > 0)).toBe(true);
  });

  it("only points the bottom bar at destinations that exist for that viewer", () => {
    // The bottom bar shows the same five as the sidebar. Every one must be a real
    // destination for a signed-in member…
    const ids = SIGNED_IN.map((item) => item.id);
    expect(new Set(MOBILE_NAV_IDS)).toEqual(new Set(ids));
    expect(MOBILE_NAV_IDS).toHaveLength(5);

    // …and the two that need a username drop out for a viewer without a profile
    // rather than becoming a dead link.
    const signedOutIds = SIGNED_OUT.map((item) => item.id);
    expect(MOBILE_NAV_IDS.filter((id) => !signedOutIds.includes(id))).toEqual([
      "friends",
      "profile",
    ]);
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
    expect(isNavItemActive("/friendship", { href: "/friends", match: "prefix" })).toBe(false);
  });

  it("matches an exact destination only when it is the whole pathname", () => {
    const profile = { href: "/members/sara", match: "exact" } as const;
    expect(isNavItemActive("/members/sara", profile)).toBe(true);
    expect(isNavItemActive("/members/sara/photos", profile)).toBe(false);
  });
});

describe("activeNavItemId", () => {
  it.each([
    ["/feed", "feed"],
    ["/feed/8b1c", "feed"],
    ["/discover", "discover"],
    ["/friends", "friends"],
    ["/tribes", "tribes"],
    ["/tribes/new", "tribes"],
    ["/tribes/rust-cairo", "tribes"],
  ])("resolves %s to %s", (pathname, expected) => {
    expect(activeNavItemId(pathname, SIGNED_IN)).toBe(expected);
  });

  it("highlights Profiles only on the viewer's own profile", () => {
    expect(activeNavItemId("/members/sara", SIGNED_IN)).toBe("profile");
    expect(activeNavItemId("/members/someone-else", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/members/someone-else", SIGNED_OUT)).toBeNull();
  });

  it("returns null for routes that are not primary destinations", () => {
    // Secondary surfaces — settings, the dashboard, sessions — are reached from
    // the account menu or from a destination, so they do not light a nav item.
    expect(activeNavItemId("/settings/profile", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/settings/safety", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/dashboard", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/sessions", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/onboarding", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/login", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/", SIGNED_IN)).toBeNull();
  });

  it("never lights up two unrelated destinations at once", () => {
    const pathnames = [
      "/feed",
      "/feed/1",
      "/discover",
      "/friends",
      "/tribes/new",
      "/tribes/rust",
      "/members/sara",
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
    expect(pageTitleFor("/discover")).toBe("Discover");
    expect(pageTitleFor("/friends")).toBe("Connections");
    expect(pageTitleFor("/tribes")).toBe("Communities");
    expect(pageTitleFor("/tribes/new")).toBe("Start a community");
    expect(pageTitleFor("/tribes/rust-cairo")).toBe("Community");
    expect(pageTitleFor("/sessions/new")).toBe("Host a session");
    expect(pageTitleFor("/sessions/42")).toBe("Session");
    expect(pageTitleFor("/members/sara")).toBe("Profile");
    expect(pageTitleFor("/settings/safety")).toBe("Settings");
    expect(pageTitleFor("/onboarding")).toBe("Set up your profile");
  });

  it("returns nothing for a pathname it does not know", () => {
    expect(pageTitleFor("/")).toBeNull();
    expect(pageTitleFor("/login")).toBeNull();
  });
});
