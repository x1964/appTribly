import type { Metadata } from "next";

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
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main
      id="main"
      className="flex flex-1 items-center justify-center bg-slate-50 px-4 py-12 sm:py-16"
    >
      {children}
    </main>
  );
}
