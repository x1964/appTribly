import {
  CalendarDays,
  Compass,
  House,
  MapPin,
  MessageCircle,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { CircleInCircle } from "@/components/ui/circle-in-circle";
import type { Locale, NavGroupId, NavItemId } from "@/lib/i18n";
import { messages } from "@/lib/i18n/messages";
import { MESSAGES_HREF } from "@/features/chat/rules";
import { CONNECTIONS_HREF } from "@/features/friends/rules";
import { RESERVED_USERNAMES } from "@/lib/constants";
import { profileHref } from "@/lib/username";

// One route constant, owned by the feature that acts on it and re-exported here
// for the shell components that need the same destination.
export { MESSAGES_HREF, profileHref };
export type { NavGroupId, NavItemId };

/**
 * The single source of truth for Tribly's product navigation.
 *
 * The desktop sidebar and the mobile bottom bar both render from this list, so a
 * destination is described once: its id, its label, where it goes, which icon it
 * uses, which group it belongs to and how the current pathname counts as "being
 * on it". Adding a destination to the product means adding one entry here — never
 * a second, hand-maintained route list inside a component.
 *
 * The mobile bottom bar stays at exactly **five destinations**, in this order:
 *
 *   Home · Connections · IRL · Events · Account
 *
 * The desktop rail is the full reference: Home, Discovery, Connections, IRL,
 * Events, Messages and Account, followed by the member's own communities and
 * the Feedback link. IRL opens the line flow (`/irl`), which is a different
 * question from the calendar: "who is free near me?" rather than "what is
 * scheduled?". Events remains the real sessions list; Messages is the
 * community-chat inbox.
 * Leaf is not a rail destination: it is an assistant, so it is reached from
 * Discovery (`/discover`), next to the people it can answer questions about.
 * The destination ids stay stable route names; the labels are the surface the
 * design reference draws. Discovery, Messages and Communities are the three
 * rail destinations the phone bar leaves out, so `mobileNavItems()` is the seam
 * that maps the bar's five onto whatever the viewer can actually open.
 *
 * Everything else is secondary and lives in the account menu (Settings, Trust &
 * safety, Edit profile, Your profile) or is reached from a destination itself
 * (Sessions from the feed, the dashboard from onboarding). Notifications are not
 * a destination either: they open from the bell in the top navbar, which is a
 * disclosure and not a route (`src/features/notifications/`).
 *
 * A link to a page that does not exist is a broken promise, so only routes that
 * actually exist are listed. "Connections" is the existing relationship screen —
 * friendship requests and the member's own friends — renamed on the surface
 * without moving its route or its model. "Account" is the member's own profile;
 * discovering *other* people is what Discovery is for, so there is no separate
 * directory to point it at.
 */

/**
 * How a pathname is matched against an item's destination.
 *
 * `prefix` suits a section with children (`/tribes` also owns `/tribes/new` and
 * `/tribes/<slug>`). `exact` suits a single page, which is what stops someone
 * else's profile at `/<their-username>` from lighting up *your*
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
   * No item sets it today — every destination's link is also the path it owns —
   * but it is kept because the two can legitimately differ (a link to
   * `/settings/profile` that should still light up for `/settings/safety`), and
   * `ownedPath`/`isNavItemActive` are the tested seam for that.
   */
  owns?: string;
};

/** The signed-in member as the navigation needs them. Nothing private. */
export type ShellUser = {
  displayName: string;
  /** Public URL of the member's picture, or null when they have none. */
  avatarUrl: string | null;
  username: string;
};

/** Ordered visual groups. A group with no items is not rendered. */
export const NAV_GROUPS: ReadonlyArray<{ id: NavGroupId; label: string }> = [
  { id: "core", label: "Explore" },
  { id: "personal", label: "Your space" },
];

/** The group's display label in the interface language. */
export function navGroupLabel(group: NavGroupId, locale: Locale = "en"): string {
  return messages[locale].nav.groups[group] ?? messages.en.nav.groups[group];
}

/** One destination's display label in the interface language. */
export function navItemLabel(id: NavItemId, locale: Locale = "en"): string {
  return messages[locale].nav.items[id] ?? messages.en.nav.items[id];
}

/**
 * Destinations in the mobile bottom bar, in order: the three places a member
 * goes to *do* something (their feed, their people, meeting up) and the two the
 * bar exists to keep one tap away (what is scheduled, and their own account).
 * The desktop rail is longer (Discovery, Messages and Communities), but these
 * five are the phone's whole destination set.
 */
export const MOBILE_NAV_IDS: ReadonlyArray<NavItemId> = [
  "feed",
  "friends",
  "irl",
  "events",
  "profile",
];

/**
 * What the phone bar shows a signed-in account whose profile row does not exist
 * yet — during onboarding, for example. Four of the five above need a username
 * to resolve, so the bar would otherwise be a single Home item; these three need
 * only a session.
 */
const MOBILE_FALLBACK_IDS: ReadonlyArray<NavItemId> = ["feed", "discover", "tribes"];

/** The items for one id list, in that order, skipping ids this viewer lacks. */
function itemsForIds(
  items: readonly NavigationItem[],
  ids: ReadonlyArray<NavItemId>,
): NavigationItem[] {
  return ids.flatMap((id) => {
    const item = items.find((candidate) => candidate.id === id);
    return item ? [item] : [];
  });
}

/**
 * The phone bar's destinations for this viewer.
 *
 * Every one of the five is a real destination for a member with a profile. A
 * viewer without one cannot open Connections, IRL, Events or Account at all, so
 * the bar falls back to the three browsable destinations rather than shrinking
 * to a one-item strip.
 */
export function mobileNavItems(items: readonly NavigationItem[]): NavigationItem[] {
  const preferred = itemsForIds(items, MOBILE_NAV_IDS);
  if (preferred.length === MOBILE_NAV_IDS.length) return preferred;

  return itemsForIds(items, MOBILE_FALLBACK_IDS);
}

/**
 * The composer lives at the top of the feed and carries this id, so every
 * "write a post" affordance points at the real posting flow instead of opening
 * a second one.
 */
export const COMPOSER_HREF = "/feed#composer";

export const DISCOVER_HREF = "/discover";

/** The IRL hub: the activity grid and the way into the line. */
export const IRL_HREF = "/irl";

/** The real sessions list, which the rail labels Events. */
export const EVENTS_HREF = "/events";

/** The private product-feedback form. */
export const FEEDBACK_HREF = "/feedback";

/**
 * Builds the navigation for a viewer.
 *
 * Feed, Discover and Communities only need a session, so they are always
 * present. Connections, IRL, Events, Messages and Account need the viewer's own
 * profile row, so a signed-in account whose profile row is missing gets the three
 * browsable destinations rather than a link that could not resolve.
 */
export function navigationItems(user: ShellUser | null, locale: Locale = "en"): NavigationItem[] {
  const items: NavigationItem[] = [
    {
      id: "feed",
      label: navItemLabel("feed", locale),
      href: "/feed",
      icon: House,
      group: "core",
      match: "prefix",
    },
    {
      id: "discover",
      label: navItemLabel("discover", locale),
      href: DISCOVER_HREF,
      icon: Compass,
      group: "core",
      match: "prefix",
    },
  ];

  if (user) {
    items.push({
      id: "friends",
      label: navItemLabel("friends", locale),
      href: CONNECTIONS_HREF,
      // One icon for one destination: the account menu row and the Connections
      // page header use the same two concentric circles, so the rail and the
      // phone's bar show the same mark rather than a share arrow that read as
      // "send".
      icon: CircleInCircle,
      group: "personal",
      match: "prefix",
    });

    // IRL is its own flow because its question is "who is free near me?", while
    // Events is the scheduled meetups list. They share the queue data, not a
    // route. The link opens the hub, and the item owns the whole `/irl` prefix,
    // so the line flow, My IRL and the Connection Game light it up too.
    items.push(
      {
        id: "irl",
        label: navItemLabel("irl", locale),
        href: IRL_HREF,
        icon: MapPin,
        group: "personal",
        match: "prefix",
      },
      {
        id: "events",
        label: navItemLabel("events", locale),
        href: EVENTS_HREF,
        icon: CalendarDays,
        group: "personal",
        match: "prefix",
      },
      {
        id: "messages",
        label: navItemLabel("messages", locale),
        href: MESSAGES_HREF,
        icon: MessageCircle,
        group: "personal",
        match: "prefix",
      },
    );
  }

  items.push({
    id: "tribes",
    label: navItemLabel("tribes", locale),
    href: "/tribes",
    icon: Users,
    group: "personal",
    match: "prefix",
  });

  if (user) {
    items.push({
      id: "profile",
      label: navItemLabel("profile", locale),
      href: profileHref(user.username),
      icon: UserRound,
      group: "personal",
      match: "exact",
    });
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
 * Focus routes render without the desktop sidebar. These are single-task
 * surfaces — a tracker, a flow — where the app rail competes with the work
 * instead of serving it. The top navbar and the mobile bottom bar stay: they
 * carry the session chrome (bell, account) and, on a phone, the only
 * navigation there is.
 *
 * The list lives here, next to the navigation it amends, so "which routes are
 * chromeless" is answered in one place rather than inside a component.
 */
export const CHROMELESS_ROUTE_PREFIXES = ["/check-ins"] as const;

export function isChromelessRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return CHROMELESS_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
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
  { path: "/check-ins", title: "Check-ins" },
  { path: "/feed", title: "Home", exact: true },
  { path: "/feed", title: "Post" },
  { path: "/discover", title: "Discovery" },
  { path: "/leaf", title: "Leaf", exact: true },
  { path: "/messages", title: "Messages", exact: true },
  { path: "/assessment", title: "Personality & interests", exact: true },
  { path: "/assessment/questions", title: "Assessment", exact: true },
  { path: "/assessment/complete", title: "Assessment complete", exact: true },
  { path: "/assessment/results", title: "Your results", exact: true },
  { path: "/feedback", title: "Feedback", exact: true },
  { path: "/connections", title: "Connections", exact: true },
  { path: "/connections/circles/join", title: "Join a circle" },
  { path: "/connections/circles", title: "Circle" },
  { path: "/irl/meetups/line", title: "In line", exact: true },
  { path: "/irl/meetups/city", title: "Choose a city", exact: true },
  { path: "/irl/meetups", title: "Meetups" },
  { path: "/irl/line", title: "In line", exact: true },
  { path: "/irl/activities", title: "Activity" },
  { path: "/irl/my-activity", title: "My IRL", exact: true },
  { path: "/irl/connection-game", title: "Connection game", exact: true },
  { path: "/irl", title: "Find your people" },
  { path: "/tribes", title: "Communities", exact: true },
  { path: "/tribes/new", title: "Start a community" },
  { path: "/tribes", title: "Community" },
  { path: "/events", title: "Events", exact: true },
  { path: "/events/new", title: "Host an event" },
  { path: "/events/create", title: "Host an event" },
  { path: "/events/my-events", title: "My events", exact: true },
  { path: "/events", title: "Event" },
  { path: "/members", title: "Profile" },
  { path: "/account", title: "Edit profile" },
  { path: "/settings", title: "Settings" },
  { path: "/onboarding", title: "Set up your profile" },
];

/**
 * The Meetups area has four screens with four names, and a prefix list cannot
 * tell them apart: the grid, the city step, the activity and its three steps
 * all live under one folder. This names them before the prefix list runs.
 */
function meetupsPageTitle(pathname: string): string | null {
  if (pathname === "/irl/meetups") return "Find your people";
  if (pathname === "/irl/meetups/line") return "In line";
  if (pathname === "/irl/meetups/city") return "Choose a city";
  if (pathname.startsWith("/irl/meetups/")) return "Activity";
  return null;
}

export function pageTitleFor(pathname: string, locale: Locale = "en"): string | null {
  const meetups = meetupsPageTitle(pathname);
  if (meetups) return localizeTitle(meetups, locale);

  const match = PAGE_TITLES.find((entry) =>
    entry.exact
      ? pathname === entry.path
      : pathname === entry.path || pathname.startsWith(`${entry.path}/`),
  );
  if (match) return localizeTitle(match.title, locale);

  // A single segment that is not one of the app's own routes is a member's own
  // profile address (`/<username>`), so the navbar names it instead of staying
  // blank. Reserved segments are the product's routes and already have a title
  // (or deliberately none).
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 1 && !RESERVED_USERNAMES.has(segments[0])) {
    return localizeTitle("Profile", locale);
  }

  return null;
}

/**
 * The topbar title in the interface language. `PAGE_TITLES` stays English — it
 * is the routing table — and `nav.titleOverrides` carries the Arabic rendering
 * for the titles that have one; everything else keeps its English name.
 */
function localizeTitle(title: string, locale: Locale): string {
  if (locale === "en") return title;
  return messages[locale].nav.titleOverrides[title] ?? title;
}
