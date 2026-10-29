import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { ButtonLink } from "@/components/ui/button";

const NAV_LINKS = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/#matching", label: "Why Tribly" },
];

/**
 * Marketing header. Deliberately static (no session lookup) so the landing page
 * can be prerendered: signed-in members who open it still see the same header,
 * and the sign-in link bounces them into the product through src/proxy.ts.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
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
          {/*
            The header used to hand-roll a third green (brand-500 on hover
            brand-600) and its own height, so the public page's primary action
            was a different green from every primary button inside the product.
            It is the shared primitive now, with the marketing header's own
            radius kept as an override.
          */}
          <ButtonLink href="/sign-up" size="sm" className="rounded-lg px-4 font-semibold">
            Create account
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
