/**
 * Where the shell's anchored panels sit.
 *
 * Every panel in the chrome hangs off a trigger: the notification bell, the
 * focus timer and the account menu all draw a box under their own button. Until
 * this module existed each one positioned itself *only* against that trigger —
 * `absolute end-0 top-full` plus a fixed width — which is wrong on a phone for a
 * reason that is easy to miss: the navbar's right cluster is **not** at the
 * right edge of the screen. Below `md` the composer button and the account menu
 * sit to the right of the bell and the focus timer, so a panel anchored to the
 * bell's right edge and 22rem wide runs off the *left* of a 320px viewport, and
 * a 18rem timer panel runs off it on any phone. The trigger simply does not have
 * the room its panel needs.
 *
 * So the placement is decided by the anchor, not by the trigger:
 *
 *   * `TOPBAR_PANEL` — below `sm` the panel is pinned to the viewport's own
 *     gutters and the space under the top bar, so it cannot leave the screen
 *     whatever the trigger's offset happens to be, and it is capped so it can
 *     never grow past the bottom bar. From `sm` up there is room beside the
 *     cluster again and it becomes a real dropdown anchored to its trigger.
 *   * `RAIL_PANEL` — the focus timer opens from the fixed rail, where the room
 *     exists, so it stays anchored.
 *
 * The account menu is the one panel that is not placed here: its row lives inside
 * the sidebar's scrolling column, which would clip an absolutely positioned
 * panel, so it is portalled to the body and measured from the trigger on open
 * (`components/layout/account-menu.tsx`). Everything else is pure CSS — no
 * measurement, no resize listener, nothing that can go stale while the panel is
 * open or when the viewport changes.
 *
 * ## Using `TOPBAR_PANEL`
 *
 * The panel's own width must be `sm:`-prefixed (`sm:w-[22rem]`). Below `sm` the
 * width *is* the two insets: a box with `left`, `right` and a width all set is
 * over-constrained, and the width wins — which is exactly the overflow this
 * module exists to prevent. Below `sm` the panel stretches; from `sm` up it uses
 * the width its own content wants.
 */

/** The surface every anchored panel shares: white card, above the page, clipped. */
export const PANEL_SURFACE =
  "z-50 flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg";

/** The room a topbar panel gets between the top bar and the bottom navigation. */
const TOPBAR_PANEL_TOP = "top-[calc(var(--shell-topbar-height)+0.5rem)]";
const TOPBAR_PANEL_MAX_HEIGHT =
  "max-h-[calc(100dvh-var(--shell-topbar-height)-var(--shell-bottom-nav-height)-var(--shell-safe-bottom)-1.5rem)]";

/**
 * A panel that opens under the top bar.
 *
 * Below `sm` it is `fixed`, spanning the viewport's gutters under the bar: the
 * whole panel is on screen at every width, including the 320px case, and it
 * follows the viewport when a phone rotates or the URL bar collapses. From `sm`
 * up it is the anchored dropdown again (`left-auto` and `right-0` are what undo
 * the mobile insets).
 */
export const TOPBAR_PANEL = [
  "fixed left-3 right-3",
  TOPBAR_PANEL_TOP,
  TOPBAR_PANEL_MAX_HEIGHT,
  "sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2",
  // The bottom navigation is on screen up to `md`, so its height stays reserved
  // until then and is released at `md` with the bar itself.
  "sm:max-h-[calc(100dvh-var(--shell-topbar-height)-var(--shell-bottom-nav-height)-3rem)]",
  "md:max-h-[calc(100dvh-var(--shell-topbar-height)-3rem)]",
].join(" ");

/** The focus timer, opened from the account rail. `md` and up only. */
export const RAIL_PANEL = "absolute bottom-0 start-full ms-2";

/**
 * The scrolling body of a panel: rows inside a capped panel scroll, and the
 * scroll is contained so reaching the end of a list does not move the page
 * underneath it.
 */
export const PANEL_SCROLL = "min-h-0 flex-1 overflow-y-auto overscroll-contain";
