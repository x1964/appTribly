import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";

const PRODUCT_LINKS = [
  { href: "/discover", label: "Discover people" },
  { href: "/tribes", label: "Tribes" },
  { href: "/events", label: "Events" },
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
 * and then gets out of the way. The old paragraph explained the site's honesty
 * policy to the reader, which is a note to the author, not to a visitor; it is
 * gone. Nothing here is a claim about scale, and the legal links point at pages
 * that actually exist.
 */
export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto w-full max-w-[75rem] px-5 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div>
            <Logo size="sm" />
            <p className="mt-4 max-w-xs text-sm leading-6 text-slate-600">{APP_TAGLINE}</p>
            <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-900">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-500" />
              {APP_NAME} is in early access.
            </p>
          </div>

          <nav aria-label="Product" className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Product</h2>
            {PRODUCT_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-sm text-slate-600 hover:text-brand-800"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <nav aria-label="Account" className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Account</h2>
            {ACCOUNT_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-sm text-slate-600 hover:text-brand-800"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <nav aria-label="Legal" className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Legal</h2>
            {LEGAL_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-sm text-slate-600 hover:text-brand-800"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-10 border-t border-slate-100 pt-5">
          <p className="text-xs text-slate-500">© {APP_NAME}</p>
        </div>
      </div>
    </footer>
  );
}
