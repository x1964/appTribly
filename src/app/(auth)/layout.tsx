import type { Metadata } from "next";
import { AuthBrandPanel } from "@/features/auth/components/auth-brand-panel";

/** Authentication pages are functional entry points, not search results. */
export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

/**
 * Focused shell for authentication screens: no product navigation, because the
 * visitor is not signed in yet.
 *
 * One surface on a phone, two framed surfaces on a wide screen: the form column
 * is always first in the DOM and the brand panel is a `hidden lg:flex` sibling,
 * so a small screen never loads a decorative half and a screen reader never has
 * to walk past it. The panel is also last in source order for the same reason.
 *
 * The wide layout is deliberately framed — a warm paper backdrop with a dark
 * panel floating inside it — rather than two halves of one flat page. It gives
 * the sign-in screen the same editorial weight as the public landing page
 * without borrowing its hero.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main
      id="main"
      className="relative isolate flex min-h-dvh flex-1 flex-col overflow-x-clip bg-[#f4f4ee]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(46rem_30rem_at_8%_0%,rgba(0,201,80,0.10),transparent_65%),radial-gradient(38rem_26rem_at_92%_100%,rgba(3,46,22,0.08),transparent_70%)]"
      />

      <div className="mx-auto grid w-full max-w-[86rem] flex-1 grid-cols-1 gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)] lg:items-stretch">
        <div className="flex min-w-0 items-center justify-center rounded-[2rem] px-4 py-8 sm:px-8 sm:py-10 lg:py-12">
          {children}
        </div>
        <AuthBrandPanel />
      </div>
    </main>
  );
}
