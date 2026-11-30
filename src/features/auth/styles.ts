/**
 * Shared presentation for the four authentication screens.
 *
 * These are the only two styles that differ from the rest of the product on an
 * auth screen: the credential controls are taller and squarer because the form
 * is the whole page, and the primary action is the near-black brand ink rather
 * than the bright brand green used inside the app.
 *
 * The primary deliberately avoids `brand-500`: white text on the bright green
 * fails WCAG AA, while the near-black green keeps the product's colour family
 * and stays comfortably readable. It is not a second button system — `size="lg"`
 * supplies the height and radius; this only supplies the weight.
 */
export const AUTH_CONTROL_CLASS = "h-12 rounded-xl border-slate-300 px-4 text-[15px]";

export const AUTH_PRIMARY_ACTION_CLASS =
  "bg-brand-950 text-white shadow-[0_12px_24px_-14px_rgba(3,46,22,0.7)] hover:bg-brand-900 active:bg-brand-950";
