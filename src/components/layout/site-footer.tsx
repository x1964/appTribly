import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";

const PRODUCT_LINKS = [
  { href: "/discover", label: "Discover people" },
  { href: "/tribes", label: "Tech tribes" },
  { href: "/sessions", label: "Coworking sessions" },
];

const ACCOUNT_LINKS = [
  { href: "/sign-up", label: "Create an account" },
  { href: "/login", label: "Sign in" },
  { href: "/forgot-password", label: "Reset your password" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
        <div className="flex flex-col gap-3">
          <Logo size="sm" />
          <p className="max-w-xs text-sm text-slate-600">{APP_TAGLINE}</p>
          <p className="max-w-xs text-xs text-slate-500">
            {APP_NAME} is an MVP. It reports what it does and does not do — there are no
            invented statistics, testimonials or partnerships on this site.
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
      </div>

      <div className="border-t border-slate-100 px-4 py-4 sm:px-6">
        <p className="mx-auto w-full max-w-6xl text-xs text-slate-500">
          Built with Next.js and Supabase. Access control is enforced in the database with row
          level security, not only in the interface.
        </p>
      </div>
    </footer>
  );
}
