import type { Metadata } from "next";
import { Suspense } from "react";
import {
  ArrowRight,
  Check,
  Compass,
  Heart,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { TrackedCta } from "@/components/marketing/landing-cta";
import { InterestGrid } from "@/components/marketing/interest-grid";
import { ProductPreview } from "@/components/marketing/product-preview";
import {
  FoundingMembers,
  FoundingMembersFallback,
} from "@/features/marketing/components/founding-members";
import { CLOSING_COPY, landingCopy } from "@/features/marketing/rules";
import {
  APP_DESCRIPTION,
  APP_NAME,
  INTEREST_GROUPS,
  INTEREST_OPTIONS,
} from "@/lib/constants";

export const metadata: Metadata = {
  title: "Tribly | Interest-first social discovery",
  description: APP_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: APP_NAME,
    title: "Tribly | Find your people through what you love",
    description: APP_DESCRIPTION,
    locale: "en_US",
  },
  twitter: {
    // The 1200×630 card from `app/opengraph-image.tsx`. `summary` would crop it
    // into a square thumbnail, which is what the old metadata did by mistake.
    card: "summary_large_image",
    title: "Tribly | Find your people through what you love",
    description: APP_DESCRIPTION,
  },
};

const EYEBROW =
  "text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-800";
const EYEBROW_ON_DARK =
  "text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-300";
const H2 =
  "mt-3 text-balance text-3xl font-semibold leading-[1.05] tracking-[-0.035em] text-slate-950 sm:text-[2.6rem]";
const H2_ON_DARK =
  "mt-3 text-balance text-3xl font-semibold leading-[1.05] tracking-[-0.035em] text-white sm:text-[2.6rem]";

/**
 * The three steps, written once.
 *
 * The counts are read from the catalogue itself, so the sentence cannot drift
 * from the product when an interest is added or removed.
 */
const STEPS = [
  {
    icon: Heart,
    title: "Pick what you love",
    body: `Choose from ${INTEREST_OPTIONS.length} interests across ${INTEREST_GROUPS.length} groups.`,
  },
  {
    icon: Compass,
    title: "See who shares it",
    body: "Discovery ranks people by the interests you share and shows which ones on every card.",
  },
  {
    icon: Users,
    title: "Meet in a tribe",
    body: "Join a tribe, then a session or a local meetup when you are ready.",
  },
];

/**
 * The comparison's four rows.
 *
 * No competitor is named, and each line on the right is behaviour the product
 * ships today: shared-interest ranking, the explanation printed on the card,
 * visibility the member opts into, and tribes with sessions and meetups.
 */
const DIFFERENCES = [
  {
    typical: "Rank people by followers and engagement.",
    tribly: "Rank people by shared interests, never by popularity.",
  },
  {
    typical: "Hide the reasoning behind an algorithm.",
    tribly: "Name the shared interests on every discovery card.",
  },
  {
    typical: "Put you in discovery as soon as you sign up.",
    tribly: "List you only after you choose to appear.",
  },
  {
    typical: "Treat meeting up as an afterthought.",
    tribly: "Build tribes with sessions and local meetups from the start.",
  },
];

/**
 * The public landing page.
 *
 * Six sections, in the order the visitor needs them: the promise and the live
 * founding count, three example screens, how it works, the one comparison that
 * matters, the real catalogue, and a closing action. Every sentence that names
 * a city or an interest comes from `landing.config.ts` through `landingCopy()`;
 * the only number that describes the platform comes from the database through
 * `FoundingMembers`.
 *
 * The root is a `<div>`: `(marketing)/layout.tsx` already owns the page's single
 * `<main id="main">`, and a second one would nest landmarks.
 */
export default function LandingPage() {
  const copy = landingCopy();

  return (
    <div className="overflow-hidden bg-[#f7f8f4] text-ink">
      {/* ---------------------------------------------------------------- hero */}
      <section id="hero" className="relative isolate overflow-hidden bg-brand-950 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -left-40 -top-48 size-[42rem] animate-float-slow rounded-full bg-brand-500/15 blur-[130px]" />
          <div className="absolute -right-24 top-24 size-[28rem] animate-glow rounded-full bg-brand-300/10 blur-[120px]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.06)_1px,transparent_0)] bg-[length:24px_24px] [mask-image:linear-gradient(to_bottom,black,transparent_78%)]" />
        </div>

        <div className="mx-auto flex w-full max-w-[75rem] flex-col items-center px-5 pb-16 pt-16 text-center sm:px-6 sm:pb-24 sm:pt-24 lg:px-8 lg:pb-28 lg:pt-32">
          <p className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-100">
            <Sparkles aria-hidden="true" className="size-3.5" />
            Interest-first social discovery
          </p>

          <h1 className="animate-fade-up mt-7 max-w-4xl text-balance text-[2.75rem] font-semibold leading-[0.98] tracking-[-0.045em] [animation-delay:70ms] sm:text-6xl lg:text-7xl">
            {copy.headline}
          </h1>

          <p className="animate-fade-up mt-6 max-w-xl text-pretty text-base leading-7 text-slate-300 [animation-delay:140ms] sm:text-lg sm:leading-8">
            {copy.subheadline}
          </p>

          <div className="animate-fade-up mt-9 flex w-full flex-col items-center justify-center gap-3 [animation-delay:210ms] sm:flex-row">
            <TrackedCta
              href="/sign-up"
              destination="hero"
              intent="signup"
              size="lg"
              className="w-full bg-brand-300 text-brand-950 shadow-[0_18px_40px_-20px_rgba(0,201,80,0.8)] hover:bg-brand-200 sm:w-auto"
            >
              {copy.primaryCta}
              <ArrowRight aria-hidden="true" className="size-4" />
            </TrackedCta>
            <TrackedCta
              href="#how-it-works"
              destination="hero"
              intent="how-it-works"
              size="lg"
              variant="outline"
              className="w-full border-white/20 bg-white/[0.04] text-white hover:border-white/40 hover:bg-white/10 sm:w-auto"
            >
              {copy.secondaryCta}
            </TrackedCta>
          </div>

          <div className="animate-fade-up mt-10 flex w-full justify-center [animation-delay:280ms]">
            <Suspense fallback={<FoundingMembersFallback />}>
              <FoundingMembers />
            </Suspense>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- preview */}
      <section
        id="preview"
        aria-labelledby="preview-title"
        className="scroll-mt-24 border-b border-slate-200 bg-white"
      >
        <div className="mx-auto w-full max-w-[75rem] px-5 py-16 sm:px-6 sm:py-24 lg:px-8 lg:py-[7.5rem]">
          <header className="reveal-on-scroll mx-auto max-w-2xl text-center">
            <p className={EYEBROW}>The product</p>
            <h2 id="preview-title" className={H2}>
              See it before you sign up.
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-600">
              A quick look at discovery, a tribe, and an event.
            </p>
          </header>

          <div className="mt-12 sm:mt-16">
            <ProductPreview />
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------- how it works */}
      <section
        id="how-it-works"
        aria-labelledby="how-it-works-title"
        className="scroll-mt-24 border-b border-slate-200 bg-[#f7f8f4]"
      >
        <div className="mx-auto w-full max-w-[75rem] px-5 py-16 sm:px-6 sm:py-24 lg:px-8 lg:py-[7.5rem]">
          <div className="reveal-on-scroll grid gap-6 lg:grid-cols-[0.95fr_1.05fr] lg:items-end">
            <div>
              <p className={EYEBROW}>How it works</p>
              <h2 id="how-it-works-title" className={H2}>
                Three steps,
                <br />
                no feed to grind.
              </h2>
            </div>
            <p className="max-w-xl text-base leading-7 text-slate-600 lg:pb-2">
              Start with what you already enjoy. No audience to build.
            </p>
          </div>

          <ol className="reveal-on-scroll mt-12 grid gap-px overflow-hidden rounded-3xl border border-slate-200 bg-slate-200 md:grid-cols-3 sm:mt-14">
            {STEPS.map((step, index) => (
              <li key={step.title} className="bg-white p-6 sm:p-8">
                <div className="flex items-center justify-between gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-100 text-brand-900 ring-1 ring-brand-200/70">
                    <step.icon aria-hidden="true" className="size-5" />
                  </span>
                  <span className="text-2xl font-semibold leading-none tabular-nums text-slate-300">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="mt-7 text-base font-semibold tracking-[-0.01em] text-slate-950">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-500">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------------------ why */}
      <section
        id="why"
        aria-labelledby="why-title"
        className="scroll-mt-24 border-b border-slate-200 bg-white"
      >
        <div className="mx-auto w-full max-w-[75rem] px-5 py-16 sm:px-6 sm:py-24 lg:px-8 lg:py-[7.5rem]">
          <div className="reveal-on-scroll relative isolate overflow-hidden rounded-[2rem] bg-brand-950 px-5 py-12 text-white sm:px-10 sm:py-16 lg:px-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.05)_1px,transparent_0)] bg-[length:24px_24px] [mask-image:radial-gradient(50rem_32rem_at_80%_0%,black,transparent)]"
            />

            <header className="max-w-2xl">
              <p className={EYEBROW_ON_DARK}>Why Tribly</p>
              <h2 id="why-title" className={H2_ON_DARK}>
                Built on different rules.
              </h2>
            </header>

            <div className="mt-10 sm:mt-12">
              <div className="hidden grid-cols-2 gap-6 border-b border-white/10 pb-3 sm:grid">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                  Typical social apps
                </p>
                <p className={EYEBROW_ON_DARK}>Tribly</p>
              </div>

              <ul className="divide-y divide-white/10">
                {DIFFERENCES.map((row) => (
                  <li key={row.tribly} className="grid gap-4 py-5 sm:grid-cols-2 sm:gap-6">
                    <p className="flex items-start gap-3 text-sm leading-6 text-slate-400">
                      <X aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-500" />
                      <span>
                        <span className="sr-only">Typical social apps: </span>
                        {row.typical}
                      </span>
                    </p>
                    <p className="flex items-start gap-3 text-sm leading-6 text-white">
                      <Check
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0 text-brand-300"
                      />
                      <span>
                        <span className="sr-only">Tribly: </span>
                        {row.tribly}
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- interests */}
      <section
        id="interests"
        aria-labelledby="interests-title"
        className="scroll-mt-24 border-b border-slate-200 bg-[#eef5ef]"
      >
        <div className="mx-auto w-full max-w-[75rem] px-5 py-16 sm:px-6 sm:py-24 lg:px-8 lg:py-[7.5rem]">
          <header className="reveal-on-scroll max-w-2xl">
            <p className={EYEBROW}>The catalogue</p>
            <h2 id="interests-title" className={H2}>
              Everything you can pick from.
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-600">
              <span className="font-semibold text-slate-950">
                {INTEREST_OPTIONS.length} interests
              </span>{" "}
              in{" "}
              <span className="font-semibold text-slate-950">
                {INTEREST_GROUPS.length} groups
              </span>
              . Pick a few to start.
            </p>
          </header>

          <div className="reveal-on-scroll mt-10 sm:mt-12">
            <InterestGrid focusInterest={copy.focusInterest} />
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------------- closing */}
      <section id="join" aria-labelledby="join-title" className="scroll-mt-24">
        <div className="mx-auto w-full max-w-[75rem] px-5 py-16 sm:px-6 sm:py-24 lg:px-8 lg:py-[7.5rem]">
          <div className="reveal-on-scroll relative isolate overflow-hidden rounded-[2rem] border border-brand-200 bg-gradient-to-br from-brand-100/80 via-white to-brand-50 p-8 sm:p-12 lg:flex lg:items-center lg:justify-between lg:gap-14 lg:p-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 -top-28 -z-10 size-72 animate-glow rounded-full bg-brand-300/25 blur-3xl"
            />

            <div className="max-w-2xl">
              <p className={EYEBROW}>{CLOSING_COPY.eyebrow}</p>
              <h2 id="join-title" className={H2}>
                {CLOSING_COPY.headline}
              </h2>
              <p className="mt-4 max-w-xl text-base leading-7 text-brand-950/70">
                {CLOSING_COPY.body}
              </p>
            </div>

            <div className="mt-8 flex shrink-0 flex-wrap gap-3 lg:mt-0">
              <TrackedCta href="/sign-up" destination="closing" intent="signup" size="lg">
                Create your account
                <ArrowRight aria-hidden="true" className="size-4" />
              </TrackedCta>
              <TrackedCta
                href="/login"
                destination="closing"
                intent="login"
                size="lg"
                variant="outline"
                className="border-brand-700/25 bg-white/70 text-brand-950 hover:bg-white"
              >
                {CLOSING_COPY.secondaryCta}
              </TrackedCta>
            </div>
          </div>
        </div>
      </section>

    </div>
  );
}
