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
    <header className="sticky top-0 z-40 border-b border-white/10 bg-brand-950">
      <div className="mx-auto flex w-full max-w-[75rem] items-center justify-between gap-4 px-5 py-3 sm:px-6 lg:px-8">
        <Logo className="text-white" accentClassName="text-brand-300" />

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-brand-100/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="rounded-lg px-3 py-2 text-sm font-medium text-brand-100 transition-colors hover:bg-white/10 hover:text-white"
          >
            Sign in
          </Link>
          <ButtonLink
            href="/sign-up"
            size="sm"
            className="rounded-lg px-3 font-semibold shadow-[0_8px_24px_-14px_rgba(0,201,80,0.85)] sm:px-4"
          >
            {primaryCta}
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
