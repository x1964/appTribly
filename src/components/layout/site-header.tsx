import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { ButtonLink } from "@/components/ui/button";
import { landingCopy } from "@/features/marketing/rules";

const NAV_LINKS = [
  { href: "/#interests", label: "The catalogue" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#why", label: "Why Tribly" },
];

/**
 * Marketing header. Deliberately static (no session lookup) so the landing page
 * can be prerendered: signed-in members who open it still see the same header,
 * and the sign-in link bounces them into the product through src/proxy.ts.
 *
 * It sits on the same warm paper as the hero rather than on a dark bar, so the
 * page reads as one composition. The bar is translucent with a hairline and a
 * backdrop blur; it becomes opaque as soon as there is content behind it.
 */
export function SiteHeader() {
  const { primaryCta } = landingCopy();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-900/[0.06] bg-[#f7f7f2]/85 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-[78rem] items-center justify-between gap-4 px-5 py-3 sm:px-6 lg:px-8">
        <Logo />

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-full px-3.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-white hover:text-slate-950"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <details className="group relative lg:hidden">
            <summary
              aria-label="Open menu"
              className="grid size-10 cursor-pointer list-none place-items-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-slate-300 [&::-webkit-details-marker]:hidden"
            >
              <Menu aria-hidden="true" className="size-5 group-open:hidden" />
              <X aria-hidden="true" className="hidden size-5 group-open:block" />
            </summary>

            <nav
              aria-label="Mobile"
              className="absolute right-0 top-12 w-60 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_24px_60px_-30px_rgba(3,46,22,0.4)]"
            >
              {NAV_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="block rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-950"
                >
                  {link.label}
                </Link>
              ))}
              <div className="my-2 h-px bg-slate-100" />
              <Link
                href="/login"
                className="block rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-950"
              >
                Sign in
              </Link>
              <ButtonLink
                href="/sign-up"
                size="sm"
                shape="pill"
                className="mt-2 w-full justify-center font-semibold"
              >
                {primaryCta}
              </ButtonLink>
            </nav>
          </details>

          <Link
            href="/login"
            className="hidden rounded-full px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-white hover:text-slate-950 sm:block"
          >
            Sign in
          </Link>
          <ButtonLink
            href="/sign-up"
            size="sm"
            shape="pill"
            className="hidden h-10 px-4 font-semibold shadow-[0_10px_24px_-14px_rgba(0,201,80,0.9)] sm:inline-flex sm:h-11 sm:px-5"
          >
            {primaryCta}
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
