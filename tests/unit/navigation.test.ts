import { describe, expect, it } from "vitest";
import {
  MOBILE_NAV_IDS,
  activeNavItemId,
  groupItems,
  isChromelessRoute,
  isNavItemActive,
  mobileNavItems,
  navigationItems,
  pageTitleFor,
  profileHref,
  type ShellUser,
} from "@/components/layout/navigation";

const VIEWER: ShellUser = {
  displayName: "Sara Ahmed",
  avatarUrl: null,
  username: "sara",
};

const SIGNED_OUT = navigationItems(null);
const SIGNED_IN = navigationItems(VIEWER);

describe("navigationItems", () => {
  it("is the full destination set, in order", () => {
    // The rail is the design reference: the row destinations plus the
    // communities section and the account row. `tribes` and `profile` are in the
    // list because they are still real destinations, even though the rail draws
    // them as the communities section and the account menu rather than two more
    // rows. This is the guard against a destination being added or dropped
    // without the change being deliberate.
    expect(SIGNED_IN.map((item) => item.id)).toEqual([
      "feed",
      "discover",
      "friends",
      "irl",
      "events",
      "messages",
      "tribes",
      "profile",
    ]);
    expect(SIGNED_IN.map((item) => item.label)).toEqual([
      "Home",
      "Discovery",
      "Connections",
      "IRL",
      "Events",
      "Messages",
      "Communities",
      "Account",
    ]);
    expect(SIGNED_IN.every((item) => item.href.startsWith("/"))).toBe(true);
  });

  it("lists only destinations that exist for a visitor without a profile", () => {
    expect(SIGNED_OUT.map((item) => item.id)).toEqual(["feed", "discover", "tribes"]);
    expect(SIGNED_OUT.every((item) => item.href.startsWith("/"))).toBe(true);
  });

  it("does not expose the private assessment as a destination", () => {
    // The personality assessment belongs to the member's own profile; it is not
    // a primary rail or phone-bar destination.
    expect(SIGNED_IN.some((item) => item.href.startsWith("/assessment"))).toBe(false);
    expect(SIGNED_OUT.some((item) => item.href.startsWith("/assessment"))).toBe(false);
  });

  it("keeps the personal destinations behind a profile row", () => {
    const personal = groupItems(SIGNED_IN, "personal");
    expect(personal.map((item) => item.id)).toEqual([
      "friends",
      "irl",
      "events",
      "messages",
      "tribes",
      "profile",
    ]);
    expect(personal[5]?.href).toBe(profileHref("sara"));
  });

  it("keeps every id unique and every label non-empty", () => {
    const ids = SIGNED_IN.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(SIGNED_IN.every((item) => item.label.trim().length > 0)).toBe(true);
  });

  it("only points the bottom bar at destinations that exist for that viewer", () => {
    // The desktop rail is wider than the phone's five-item bar. The bar keeps
    // its five, in this order, and every one must still be a real destination
    // for a signed-in member…
    const signedInIds = SIGNED_IN.map((item) => item.id);
    expect(MOBILE_NAV_IDS).toEqual(["feed", "friends", "irl", "events", "profile"]);
    expect(MOBILE_NAV_IDS).toHaveLength(5);
    expect(MOBILE_NAV_IDS.every((id) => signedInIds.includes(id))).toBe(true);
    expect(mobileNavItems(SIGNED_IN).map((item) => item.id)).toEqual(MOBILE_NAV_IDS);

    // …and the four that need a username drop out for a viewer without a
    // profile rather than becoming a dead link, leaving the bar on the three
    // destinations that need only a session instead of a one-item strip.
    const signedOutIds = SIGNED_OUT.map((item) => item.id);
    expect(MOBILE_NAV_IDS.filter((id) => !signedOutIds.includes(id))).toEqual([
      "friends",
      "irl",
      "events",
      "profile",
    ]);
    expect(mobileNavItems(SIGNED_OUT).map((item) => item.id)).toEqual([
      "feed",
      "discover",
      "tribes",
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
    expect(isNavItemActive("/friendship", { href: "/connections", match: "prefix" })).toBe(false);
  });

  it("matches an exact destination only when it is the whole pathname", () => {
    const profile = { href: "/sara", match: "exact" } as const;
    expect(isNavItemActive("/sara", profile)).toBe(true);
    expect(isNavItemActive("/sara/photos", profile)).toBe(false);
  });
});

describe("activeNavItemId", () => {
  it.each([
    ["/feed", "feed"],
    ["/feed/8b1c", "feed"],
    ["/discover", "discover"],
    ["/connections", "friends"],
    ["/events", "events"],
    ["/events/8b1c", "events"],
    ["/irl", "irl"],
    ["/irl/line", "irl"],
    ["/irl/meetups", "irl"],
    ["/irl/meetups/line", "irl"],
    ["/irl/meetups/coffee/when", "irl"],
    ["/irl/alexandria", "irl"],
    ["/irl/alexandria/coffee/when", "irl"],
    ["/messages", "messages"],
    ["/tribes", "tribes"],
    ["/tribes/new", "tribes"],
    ["/tribes/rust-cairo", "tribes"],
  ])("resolves %s to %s", (pathname, expected) => {
    expect(activeNavItemId(pathname, SIGNED_IN)).toBe(expected);
  });

  it("highlights Profiles only on the viewer's own profile", () => {
    expect(activeNavItemId("/sara", SIGNED_IN)).toBe("profile");
    expect(activeNavItemId("/someone-else", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/someone-else", SIGNED_OUT)).toBeNull();
  });

  it("returns null for routes that are not primary destinations", () => {
    // Secondary surfaces — settings, the dashboard, sessions — are reached from
    // the account menu or from a destination, so they do not light a nav item.
    expect(activeNavItemId("/settings/profile", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/settings/safety", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/dashboard", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/feedback", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/assessment", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/assessment/questions", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/assessment/complete", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/assessment/results", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/onboarding", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/login", SIGNED_IN)).toBeNull();
    expect(activeNavItemId("/", SIGNED_IN)).toBeNull();
  });

  it("never lights up two unrelated destinations at once", () => {
    const pathnames = [
      "/feed",
      "/feed/1",
      "/discover",
      "/connections",
      "/messages",
      "/assessment",
      "/assessment/questions",
      "/assessment/complete",
      "/tribes/new",
      "/tribes/rust",
      "/irl/line",
      "/irl/alexandria/coffee/when",
      "/sara",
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
    expect(pageTitleFor("/feed")).toBe("Home");
    expect(pageTitleFor("/feed/8b1c")).toBe("Post");
    expect(pageTitleFor("/discover")).toBe("Discovery");
    expect(pageTitleFor("/leaf")).toBe("Leaf");
    expect(pageTitleFor("/connections")).toBe("Connections");
    expect(pageTitleFor("/messages")).toBe("Messages");
    expect(pageTitleFor("/assessment")).toBe("Personality & interests");
    expect(pageTitleFor("/assessment/questions")).toBe("Assessment");
    expect(pageTitleFor("/assessment/complete")).toBe("Assessment complete");
    expect(pageTitleFor("/assessment/results")).toBe("Your results");
    expect(pageTitleFor("/feedback")).toBe("Feedback");
    expect(pageTitleFor("/tribes")).toBe("Communities");
    expect(pageTitleFor("/tribes/new")).toBe("Start a community");
    expect(pageTitleFor("/tribes/rust-cairo")).toBe("Community");
    expect(pageTitleFor("/events")).toBe("Events");
    expect(pageTitleFor("/events/new")).toBe("Host an event");
    expect(pageTitleFor("/events/42")).toBe("Event");
    expect(pageTitleFor("/irl")).toBe("Find your people");
    expect(pageTitleFor("/irl/line")).toBe("In line");
    expect(pageTitleFor("/irl/activities/coffee")).toBe("Activity");
    expect(pageTitleFor("/irl/meetups")).toBe("Find your people");
    expect(pageTitleFor("/irl/meetups/line")).toBe("In line");
    expect(pageTitleFor("/irl/meetups/city")).toBe("Choose a city");
    expect(pageTitleFor("/irl/meetups/coffee")).toBe("Activity");
    expect(pageTitleFor("/irl/meetups/coffee/when")).toBe("Activity");
    expect(pageTitleFor("/irl/my-activity")).toBe("My IRL");
    expect(pageTitleFor("/irl/connection-game")).toBe("Connection game");
    expect(pageTitleFor("/irl/alexandria")).toBe("Find your people");
    expect(pageTitleFor("/irl/alexandria/coffee/when")).toBe("Find your people");
    expect(pageTitleFor("/sara")).toBe("Profile");
    expect(pageTitleFor("/members/sara")).toBe("Profile");
    expect(pageTitleFor("/settings/safety")).toBe("Settings");
    expect(pageTitleFor("/onboarding")).toBe("Set up your profile");
  });

  it("returns nothing for a pathname it does not know", () => {
    expect(pageTitleFor("/")).toBeNull();
    expect(pageTitleFor("/login")).toBeNull();
  });

  it("titles the Check-ins surface", () => {
    expect(pageTitleFor("/check-ins")).toBe("Check-ins");
    expect(pageTitleFor("/check-ins/8b1c")).toBe("Check-ins");
  });
});

describe("isChromelessRoute", () => {
  it("hides the sidebar on focus routes and their children", () => {
    expect(isChromelessRoute("/check-ins")).toBe(true);
    expect(isChromelessRoute("/check-ins/8b1c-…")).toBe(true);
  });

  it("keeps the sidebar everywhere else", () => {
    expect(isChromelessRoute("/feed")).toBe(false);
    expect(isChromelessRoute("/check-inside")).toBe(false);
    expect(isChromelessRoute(null)).toBe(false);
  });
});

describe("profileHref", () => {
  it("uses the username as the address", () => {
    expect(profileHref("sara")).toBe("/sara");
    expect(profileHref("kareem_dev")).toBe("/kareem_dev");
  });

  it("falls back to /members/ only for a name one of the app's routes owns", () => {
    // A stored name from before the reserved list widened cannot be renamed, so
    // it keeps a reachable address instead of pointing at the route's page.
    expect(profileHref("friends")).toBe("/members/friends");
    expect(profileHref("events")).toBe("/members/events");
  });
});
