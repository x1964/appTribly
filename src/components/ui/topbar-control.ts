/**
 * The square control that sits on the green chrome top bar.
 *
 * The design reference (`docs/design-references/navbar.png`) gives the bar one
 * kind of control: a white, square, softly rounded tile that carries a single
 * icon — on the end of the bar, the timer, the bell, the messages shortcut and
 * the account avatar. The brand mark at the start deliberately does *not* wear
 * it (see `app-top-navbar-view.tsx`): the mark carries its own dark ground and
 * is drawn bare and larger, so the brand reads as the brand rather than as the
 * first button of the row. The bar's controls are drawn by four different owners
 * (the top bar itself, the focus timer, the notification bell and the account
 * menu), two of which are feature components, so the surface they share is
 * declared once here rather than copied into each of them and allowed to drift.
 *
 * It is not a `Button` variant on purpose. `buttonClasses` is the *product's*
 * button — brand green, dark or outlined, for actions on a page. This is chrome:
 * it belongs to the bar, and the bar is the one surface where a brand-green fill
 * would be a mid-tone against a mid-tone. Owners pass it through `cn()` and add what
 * only they know: the bell adds `relative` for its badge, the account menu its
 * own padding, the messages shortcut its breakpoint.
 */
export const TOPBAR_CONTROL =
  "inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-slate-700 shadow-sm transition-colors hover:bg-slate-100 hover:text-slate-900";
