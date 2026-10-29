import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { ButtonLink } from "@/components/ui/button";
import { landingCopy } from "@/features/marketing/rules";

const NAV_LINKS = [
  { href: "/#interests", label: "Interests" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#why", label: "Why Tribly" },
];

/**
 * Marketing header. Deliberately static (no session lookup) so the landing page
 * can be prerendered: signed-in members who open it still see the same header,
 * and the sign-in link bounces them into the product through src/proxy.ts.
 *
 * The primary action is always visible. Hiding it until the hero scrolled away
 * left the bar with a single link on first paint and shifted the layout when it
 * appeared; one clear action in the bar is simpler and never disappears.
 */
export function SiteHeader() {
  const { primaryCta } = landingCopy();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-[75rem] items-center justify-between gap-4 px-5 py-3 sm:px-6 lg:px-8">
        <Logo />

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950"
          >
            Sign in
          </Link>
          <ButtonLink
            href="/sign-up"
            size="sm"
            className="rounded-lg px-3 font-semibold sm:px-4"
          >
            {primaryCta}
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
