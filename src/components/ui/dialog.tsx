import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The shared surface for Tribly's native `<dialog>` elements.
 *
 * ## Why `m-auto` is here
 *
 * Browsers centre a modal `<dialog>` with their own user-agent rule:
 *
 *   dialog:modal { position: fixed; inset: 0; margin: auto; }
 *
 * Tailwind's Preflight reset sets `margin: 0` on every element, including
 * `<dialog>`. That single reset wins over the user-agent `margin: auto`, so the
 * dialog's `inset: 0` pins it to the top-left corner instead of centring it. The
 * symptom is the panel opening against the upper-left of the viewport, often
 * looking clipped by the sidebar or page column.
 *
 * Restoring `m-auto` on the panel — and keeping a default max size so the
 * element itself can never grow past the viewport — is the actual fix. Native
 * modal dialogs already live in the browser's top layer, so they are not clipped
 * by ancestors with `overflow` or trapped in their stacking contexts; no React
 * portal is needed for the modal itself.
 *
 * Dialogs that deliberately become a bottom sheet below `sm` (the circle and
 * interest editors) use `DIALOG_SHEET` on top of this base. The top/bottom
 * margins override the base auto margins, while `left`/`right` stay auto.
 */
export const DIALOG_PANEL = [
  "m-auto",
  "max-h-[calc(100dvh-2rem)]",
  "max-w-[calc(100vw-2rem)]",
  "overflow-y-auto overscroll-contain",
  "rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl",
  "backdrop:bg-slate-900/45",
].join(" ");

/**
 * The mobile presentation for forms that read better as a sheet: full width,
 * anchored to the bottom, with the device safe area respected. The dialog is
 * still a native modal, so the backdrop and focus behaviour are unchanged.
 */
export const DIALOG_SHEET = [
  "max-sm:mt-auto max-sm:mb-0",
  "max-sm:w-full max-sm:max-w-none",
  "max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0",
  "max-sm:pb-[env(safe-area-inset-bottom)]",
].join(" ");

/**
 * The one close control every standard dialog should have.
 *
 * It is intentionally a real button rather than an icon inside a label: a
 * keyboard user gets a visible focus ring, and a screen reader gets an explicit
 * "Close…" name instead of the glyph.
 */
export function DialogCloseButton({
  onClick,
  label = "Close dialog",
  className,
  iconClassName = "size-4",
  disabled,
}: {
  onClick: () => void;
  label?: string;
  className?: string;
  /** The glyph size, for a coloured header where the default 16px reads small. */
  iconClassName?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      disabled={disabled}
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60",
        className,
      )}
    >
      <X aria-hidden="true" className={iconClassName} />
    </button>
  );
}
