import Link from "next/link";
import { Logo } from "@/components/layout/logo";

/**
 * Product footer. Static: it makes no session lookup, so it never delays the
 * shell.
 *
 * It is the tail of every signed-in page, so it carries the two statements the
 * product asks to be held to — that a report reaches a person, and that the
 * authorization boundary is the database rather than the interface — and nothing
 * else. Each is written as a statement of fact and neither is dressed up as a
 * destination; the one thing here worth acting on is drawn as the only link.
 *
 * The brand mark anchors it. A footer is the second place a reader looks for who
 * they are dealing with, and a footer without it reads as a note left over from
 * the page above. The mark is the same one the sidebar uses, so the two ends of
 * the frame agree.
 *
 * The measure is the shell's own `max-w-6xl`, the same column the top bar uses,
 * so the app's frame has one horizontal rhythm from top to bottom.
 */
export function PlatformFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 sm:px-6 md:flex-row md:items-center md:justify-between md:gap-8">
        <Logo size="sm" />

        <div className="flex flex-col gap-1.5 text-xs text-slate-500 md:items-end md:text-right">
          <p>
            Reports are reviewed manually —{" "}
            <Link
              href="/settings/safety"
              className="font-medium text-brand-800 underline underline-offset-2"
            >
              trust &amp; safety
            </Link>
          </p>
          <p>Access control is enforced in the database, not only in the interface.</p>
        </div>
      </div>
    </footer>
  );
}
