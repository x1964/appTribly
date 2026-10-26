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
 * One box on a phone, two on a wide screen: the form column is always first in
 * the DOM and the brand panel is a `hidden lg:flex` sibling, so a small screen
 * never loads a decorative half and a screen reader never has to walk past it.
 * The panel is also last in source order for the same reason.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="flex min-h-dvh flex-1 flex-col bg-slate-50">
      <div className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-stretch lg:grid-cols-[0.95fr_1.05fr]">
        <div className="flex items-center justify-center px-4 py-10 sm:px-6 lg:py-14">
          {children}
        </div>
        <AuthBrandPanel />
      </div>
    </main>
  );
}
