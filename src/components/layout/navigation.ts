import {
  CalendarClock,
  Compass,
  Handshake,
  LayoutDashboard,
  Newspaper,
  Settings,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { FRIENDS_HREF } from "@/features/friends/rules";

/**
 * The single source of truth for Tribly's product navigation.
 *
 * The desktop sidebar, the top navbar and the mobile bottom bar all render from
 * this list, so a destination is described once: its id, its label, where it
 * goes, which icon it uses, which group it belongs to and how the current
 * pathname counts as "being on it". Adding a destination to the product means
 * adding one entry here — never a second, hand-maintained route list inside a
 * component.
 *
 * Only routes that actually exist are listed. Anything the MVP deliberately
 * left out (saved posts, messages) is documented as deferred in
 * `docs/PRODUCT_SPEC.md` and has no entry, because a navigation link to a page
 * that does not exist is a broken promise. Notifications are not a destination
 * either: they open from the bell in the top navbar, which is a disclosure and
 * not a route (`src/features/notifications/`).
 */

export type NavItemId =
  | "feed"
  | "dashboard"
  | "discover"
  | "tribes"
  | "sessions"
  | "friends"
  | "profile"
  | "settings";

export type NavGroupId = "core" | "personal";

/**
 * How a pathname is matched against an item's destination.
 *
 * `prefix` suits a section with children (`/tribes` also owns `/tribes/new` and
 * `/tribes/<slug>`). `exact` suits a single page, which is what stops someone
 * else's profile at `/members/<their-username>` from lighting up *your*
 * "Profile" item.
 */
export type NavMatch = "prefix" | "exact";

export type NavigationItem = {
  id: NavItemId;
  label: string;
  href: string;
  icon: LucideIcon;
  group: NavGroupId;
  match: NavMatch;
  /**
   * The path this item owns, when that differs from where its link goes.
   *
   * Settings is the reason it exists: there is no `/settings` page, so the link
   * goes to `/settings/profile`, but the item still owns the whole `/settings`
   * section so `/settings/safety` highlights it too.
   */
  owns?: string;
};

/** The signed-in member as the navigation needs them. Nothing private. */
export type ShellUser = {
  displayName: string;
  /** Public URL of the member's picture, or null when they have none. */
  avatarUrl: string | null;
  username: string;
  /** Human label for their primary role, when they have set one. */
  role: string | null;
};

/** Ordered visual groups. A group with no items is not rendered. */
export const NAV_GROUPS: ReadonlyArray<{ id: NavGroupId; label: string }> = [
  { id: "core", label: "Explore" },
  { id: "personal", label: "You" },
];

/** Destinations in the mobile bottom bar, in order. */
export const MOBILE_NAV_IDS: ReadonlyArray<NavItemId> = [
  "feed",
  "discover",
  "tribes",
  "sessions",
  "profile",
];

/**
 * The composer lives at the top of the feed and carries this id, so every
 * "write a post" affordance points at the real posting flow instead of opening
 * a second one.
 */
export const COMPOSER_HREF = "/feed#composer";

export const DISCOVER_HREF = "/discover";

/** Public profile path for a username. */
export function profileHref(username: string): string {
  return `/members/${username}`;
}

/**
 * Builds the navigation for a viewer.
 *
 * The personal destinations depend on the viewer's own username, so a visitor
 * without a profile simply gets the core destinations rather than a link that
 * could not resolve.
 */
export function navigationItems(user: ShellUser | null): NavigationItem[] {
  const items: NavigationItem[] = [
    {
      id: "feed",
      label: "Feed",
      href: "/feed",
      icon: Newspaper,
      group: "core",
      match: "prefix",
    },
    {
      id: "dashboard",
      label: "Dashboard",
      href: "/dashboard",
      icon: LayoutDashboard,
      group: "core",
      match: "exact",
    },
    {
      id: "discover",
      label: "Discover",
      href: DISCOVER_HREF,
      icon: Compass,
      group: "core",
      match: "prefix",
    },
    { id: "tribes", label: "Tribes", href: "/tribes", icon: Users, group: "core", match: "prefix" },
    {
      id: "sessions",
      label: "Sessions",
      href: "/sessions",
      icon: CalendarClock,
      group: "core",
      match: "prefix",
    },
  ];

  if (user) {
    items.push(
      {
        id: "friends",
        label: "Friends",
        href: FRIENDS_HREF,
        icon: Handshake,
        group: "personal",
        match: "exact",
      },
      {
        id: "profile",
        label: "Profile",
        href: profileHref(user.username),
        icon: UserRound,
        group: "personal",
        match: "exact",
      },
      {
        id: "settings",
        label: "Settings",
        href: "/settings/profile",
        icon: Settings,
        group: "personal",
        match: "prefix",
        owns: "/settings",
      },
    );
  }

  return items;
}

/** The items belonging to one group, in declaration order. */
export function groupItems(
  items: readonly NavigationItem[],
  group: NavGroupId,
): NavigationItem[] {
  return items.filter((item) => item.group === group);
}

/** The path an item claims ownership of for active-state purposes. */
export function ownedPath(item: Pick<NavigationItem, "href" | "owns">): string {
  return item.owns ?? item.href;
}

export function isNavItemActive(
  pathname: string,
  item: Pick<NavigationItem, "href" | "match" | "owns">,
): boolean {
  const owned = ownedPath(item);
  if (item.match === "exact") return pathname === owned;
  return pathname === owned || pathname.startsWith(`${owned}/`);
}

/**
 * Which destination the current pathname belongs to, or `null` when the route
 * is not a navigation destination (onboarding, for example).
 *
 * An exact match always wins, and prefix matches are resolved longest-first, so
 * a nested route highlights exactly one parent instead of several.
 */
export function activeNavItemId(
  pathname: string,
  items: readonly NavigationItem[],
): NavItemId | null {
  const exact = items.find((item) => item.match === "exact" && pathname === ownedPath(item));
  if (exact) return exact.id;

  const prefixed = items
    .filter((item) => item.match === "prefix" && isNavItemActive(pathname, item))
    .sort((a, b) => ownedPath(b).length - ownedPath(a).length);

  return prefixed[0]?.id ?? null;
}

/**
 * Context label for the top navbar. Mirrors the route hierarchy the App Router
 * already defines; a pathname we do not know returns `null` so the navbar shows
 * nothing rather than a title that would be wrong.
 */
const PAGE_TITLES: ReadonlyArray<{ path: string; title: string; exact?: boolean }> = [
  { path: "/feed", title: "Feed", exact: true },
  { path: "/feed", title: "Post" },
  { path: "/dashboard", title: "Dashboard" },
  { path: "/discover", title: "Discover members" },
  { path: "/friends", title: "Friends", exact: true },
  { path: "/tribes", title: "Tech tribes", exact: true },
  { path: "/tribes/new", title: "Start a tribe" },
  { path: "/tribes", title: "Tribe" },
  { path: "/sessions", title: "Coworking sessions", exact: true },
  { path: "/sessions/new", title: "Host a session" },
  { path: "/sessions", title: "Session" },
  { path: "/members", title: "Profile" },
  { path: "/settings", title: "Settings" },
  { path: "/onboarding", title: "Set up your profile" },
];

export function pageTitleFor(pathname: string): string | null {
  const match = PAGE_TITLES.find((entry) =>
    entry.exact
      ? pathname === entry.path
      : pathname === entry.path || pathname.startsWith(`${entry.path}/`),
  );

  return match?.title ?? null;
}
