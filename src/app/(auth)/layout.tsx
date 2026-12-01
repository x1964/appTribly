import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { interestLabel } from "@/lib/labels";

/** Authentication pages are functional entry points, not search results. */
export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

/**
 * Four labels from the real interest catalogue, placed outside the card.
 *
 * They are decorative — `aria-hidden`, no pointer events — but they are not
 * invented: each value is read through `interestLabel` from the same catalogue
 * onboarding and discovery use. On a product whose whole idea is shared
 * interests, a few of them in the room say more than an abstract shape would.
 */
const FLOATING_INTERESTS = [
  { value: "photography", placement: "left-[7%] top-[26%]", delay: "0s" },
  { value: "startups", placement: "right-[7%] top-[38%]", delay: "-2.5s" },
  { value: "hiking", placement: "left-[10%] bottom-[24%]", delay: "-4.5s" },
  { value: "reading", placement: "right-[10%] bottom-[30%]", delay: "-1.5s" },
] as const;

/**
 * The stage behind the authentication card.
 *
 * It is drawn with light rather than images: one broad brand wash from above,
 * a soft halo directly behind the card, a masked technical grid and three
 * concentric rings — the same green-on-warm-white vocabulary as the marketing
 * landing. The rings and the grid are what give the page depth without putting
 * anything behind the form that could compete with it.
 *
 * Purely decorative, so it is `aria-hidden` and sits in a `-z-10` layer.
 */
function AuthBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(90rem_58rem_at_50%_-24%,rgba(0,201,80,0.12),transparent_62%)]" />
      <div className="absolute left-1/2 top-1/2 h-[38rem] w-[70rem] max-w-none -translate-x-1/2 -translate-y-1/2 -rotate-12 rounded-[50%] bg-[linear-gradient(90deg,transparent,rgba(0,201,80,0.08),transparent)] blur-[90px]" />
      <div className="absolute left-1/2 top-1/2 size-[56rem] max-w-none -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(0,201,80,0.08),transparent_62%)] blur-3xl" />
      <div className="absolute left-1/2 top-1/2 size-[52rem] max-w-none -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-900/[0.05]" />
      <div className="absolute left-1/2 top-1/2 size-[40rem] max-w-none -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-900/[0.04]" />
      <div className="absolute left-1/2 top-1/2 size-[30rem] max-w-none -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand-200/60" />
      <div className="absolute inset-x-0 top-1/2 h-px bg-[linear-gradient(to_right,transparent,rgba(0,201,80,0.14),transparent)]" />
      <div className="absolute inset-0 opacity-60 [background-image:linear-gradient(to_right,rgba(15,23,42,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.04)_1px,transparent_1px)] [background-size:5rem_5rem] [mask-image:radial-gradient(ellipse_at_center,black_18%,transparent_70%)]" />
      <div className="absolute -left-48 bottom-0 size-[34rem] rounded-full bg-brand-100/60 blur-[130px]" />

      <div className="absolute inset-0 hidden xl:block">
        {FLOATING_INTERESTS.map((interest) => (
          <span
            key={interest.value}
            style={{ animationDelay: interest.delay }}
            className={`absolute ${interest.placement} inline-flex animate-float-slow items-center gap-2 rounded-full border border-slate-200 bg-white/80 px-4 py-2 text-xs font-medium text-slate-500 shadow-sm backdrop-blur-sm`}
          >
            <span className="size-1.5 rounded-full bg-brand-400" />
            {interestLabel(interest.value)}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Focused shell for authentication screens: no product navigation, because the
 * visitor is not signed in yet.
 *
 * One column, one card, one job. The form is not framed by a second marketing
 * panel — a founder signing in at midnight should see the form, not a pitch.
 * The brand lives in the header and in the light behind the card, so the page
 * still carries Tribly without asking the visitor to read around a layout.
 *
 * The header and legal footer are the only chrome. Both are quiet, and both are
 * reachable before and after the form in reading order.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main
      id="main"
      className="relative isolate flex min-h-dvh flex-1 flex-col overflow-x-clip bg-[#f7f7f2] text-slate-900"
    >
      <AuthBackdrop />

      <header className="relative z-10 mx-auto flex w-full max-w-[76rem] items-center justify-between gap-4 px-5 py-5 [@media(max-height:50rem)]:py-3 sm:px-8">
        <Logo size="md" />
        <Link
          href="/"
          className="group inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/70 px-4 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
        >
          Back to home
          <ArrowUpRight
            aria-hidden="true"
            className="size-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          />
        </Link>
      </header>

      <div className="relative z-10 flex flex-1 items-center justify-center px-4 py-8 [@media(max-height:50rem)]:py-5 sm:px-6 sm:py-12">
        {children}
      </div>

      <footer className="relative z-10 mx-auto flex w-full max-w-[76rem] flex-wrap items-center justify-between gap-x-5 gap-y-2 px-5 py-5 text-[11px] text-slate-500 [@media(max-height:50rem)]:py-3 sm:px-8">
        <p>Tribly — Interest-first social discovery</p>
        <nav aria-label="Legal and support" className="flex items-center gap-5">
          <Link href="/privacy" className="transition-colors hover:text-slate-900">
            Privacy
          </Link>
          <Link href="/terms" className="transition-colors hover:text-slate-900">
            Terms
          </Link>
          <Link href="/contact" className="transition-colors hover:text-slate-900">
            Contact
          </Link>
        </nav>
      </footer>
    </main>
  );
}
