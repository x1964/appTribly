import Link from "next/link";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";

const PRODUCT_LINKS = [
  { href: "/discover", label: "Discover people" },
  { href: "/tribes", label: "Communities" },
  { href: "/events", label: "Events" },
  { href: "/irl", label: "IRL" },
];

const ACCOUNT_LINKS = [
  { href: "/sign-up", label: "Create an account" },
  { href: "/login", label: "Sign in" },
  { href: "/forgot-password", label: "Reset your password" },
];

const LEGAL_LINKS = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/contact", label: "Contact" },
];

/**
 * The marketing footer.
 *
 * It says what the product is and where its boundary is — "in early access" —
 * and then gets out of the way. Nothing here is a claim about scale, and every
 * link points at a page that exists.
 */
export function SiteFooter() {
  return (
    <footer className="bg-brand-950 text-brand-100">
      <div className="mx-auto w-full max-w-[78rem] px-5 pb-10 pt-16 sm:px-6 lg:px-8 lg:pt-20">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <Logo size="md" className="text-white" accentClassName="text-brand-300" />
            <p className="mt-5 max-w-xs text-sm leading-6 text-brand-100/70">
              {APP_TAGLINE}
            </p>
            <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-brand-100">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-400" />
              {APP_NAME} is in early access.
            </p>
            <p className="mt-5 inline-flex items-center gap-2 text-xs text-brand-100/60">
              <ShieldCheck aria-hidden="true" className="size-4 text-brand-300" />
              Every read and write is enforced by the database.
            </p>
          </div>

          <nav aria-label="Product" className="flex flex-col gap-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-300">
              Product
            </h2>
            {PRODUCT_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="w-fit text-sm text-brand-100/75 transition-colors hover:text-white"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <nav aria-label="Account" className="flex flex-col gap-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-300">
              Account
            </h2>
            {ACCOUNT_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="w-fit text-sm text-brand-100/75 transition-colors hover:text-white"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <nav aria-label="Legal" className="flex flex-col gap-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-300">
              Legal
            </h2>
            {LEGAL_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="w-fit text-sm text-brand-100/75 transition-colors hover:text-white"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-white/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-brand-100/50">© {APP_NAME}</p>
          <Link
            href="/sign-up"
            className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-brand-200 transition-colors hover:text-white"
          >
            Start with one interest
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
      </div>
    </footer>
  );
}
