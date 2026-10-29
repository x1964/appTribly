import type { Metadata } from "next";
import { Suspense } from "react";
import {
  ArrowRight,
  Check,
  Compass,
  Heart,
  Lock,
  MessagesSquare,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { InterestMarquee } from "@/components/marketing/interest-marquee";
import { MatchPanel } from "@/components/marketing/match-panel";
import {
  MemberCounter,
  MemberCounterFallback,
} from "@/features/marketing/components/member-counter";
import {
  APP_DESCRIPTION,
  APP_NAME,
  APP_PROMISE,
  APP_TAGLINE,
  INTEREST_GROUPS,
  INTEREST_OPTIONS,
} from "@/lib/constants";

export const metadata: Metadata = {
  title: "Tribly",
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
    card: "summary",
    title: "Tribly | Find your people through what you love",
    description: APP_DESCRIPTION,
  },
};

const STEPS = [
  { icon: Heart, title: "Choose your interests", body: "Start with what you genuinely enjoy." },
  { icon: Compass, title: "Meet your people", body: "See why each connection is a match." },
  { icon: Users, title: "Find your place", body: "Join a community or start one." },
  { icon: MessagesSquare, title: "Make it real", body: "Talk, collaborate and meet up." },
];

const PRINCIPLES = [
  {
    icon: ShieldCheck,
    title: "No popularity contest",
    body: "No follower counts. No hidden engagement score.",
  },
  {
    icon: Lock,
    title: "You choose your visibility",
    body: "Stay private or appear in discovery when you are ready.",
  },
  {
    icon: Sparkles,
    title: "Matches you can understand",
    body: "Every suggestion names the interests behind it.",
  },
];

const FEATURES = [
  { title: "Interest-first discovery", body: "Find people through the things you already love." },
  {
    title: "Communities with purpose",
    body: "Join focused spaces with real membership and moderation.",
  },
  { title: "A calmer social feed", body: "Share, reply and connect without chasing a ranking." },
  { title: "Online and IRL", body: "Turn a shared interest into a conversation or a meetup." },
];

const JOURNEY = ["Pick what you love", "See who shares it", "Meet up"];

/**
 * The public landing page.
 *
 * The composition is editorial rather than sales-led: one dark hero that states
 * the promise and shows the mechanism (`MatchPanel`), a quiet band for the real
 * interest catalogue (`InterestMarquee`, unchanged), the product's principles,
 * the four steps, what the product can do, and one closing action. Nothing on
 * the page is a statistic that the database cannot back up — the only number is
 * `MemberCounter`, which streams the real completed-profile count and renders
 * nothing when it cannot read one.
 *
 * The root is a `<div>`: `(marketing)/layout.tsx` already owns the page's
 * `<main id="main">`, and a second one would nest landmarks.
 */
export default function LandingPage() {
  return (
    <div className="overflow-hidden bg-[#f7f8f4] text-ink">
      {/* ---------------------------------------------------------------- hero */}
      <section className="relative isolate overflow-hidden bg-ink text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -left-40 -top-48 size-[42rem] animate-float-slow rounded-full bg-brand-500/15 blur-[130px]" />
          <div className="absolute -right-24 top-24 size-[28rem] animate-glow rounded-full bg-brand-300/10 blur-[120px]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.06)_1px,transparent_0)] bg-[length:24px_24px] [mask-image:linear-gradient(to_bottom,black,transparent_78%)]" />
        </div>

        <div className="mx-auto grid w-full max-w-6xl gap-14 px-4 pb-20 pt-16 sm:px-6 sm:pb-28 sm:pt-24 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-16">
          <div className="flex flex-col items-start">
            <p className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-100">
              <Sparkles aria-hidden="true" className="size-3.5" />
              Interest-first community
            </p>

            <h1 className="animate-fade-up mt-7 max-w-2xl text-balance text-5xl font-semibold leading-[0.95] tracking-[-0.045em] [animation-delay:70ms] sm:text-6xl lg:text-[4.4rem]">
              {APP_TAGLINE}
            </h1>

            <p className="animate-fade-up mt-6 max-w-xl text-pretty text-base leading-7 text-slate-300 [animation-delay:140ms] sm:text-lg sm:leading-8">
              {APP_DESCRIPTION}
            </p>

            {/*
              The page used to open with two buttons and no answer to "what do I
              actually do here?". One line, three verbs, in the order the product
              asks for them, so the first action is obvious before the click.
            */}
            <ol className="animate-fade-up mt-7 flex flex-wrap items-center gap-x-2 gap-y-2 text-sm font-medium text-brand-100 [animation-delay:210ms]">
              {JOURNEY.map((step, index) => (
                <li key={step} className="flex items-center gap-2">
                  <span className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1">
                    {step}
                  </span>
                  {index < JOURNEY.length - 1 ? (
                    <ArrowRight aria-hidden="true" className="size-3.5 text-brand-400" />
                  ) : null}
                </li>
              ))}
            </ol>

            <div className="animate-fade-up mt-9 flex flex-wrap items-center gap-3 [animation-delay:280ms]">
              <ButtonLink
                href="/sign-up"
                size="lg"
                className="bg-brand-300 text-brand-950 shadow-[0_18px_40px_-20px_rgba(0,201,80,0.8)] hover:bg-brand-200"
              >
                Choose your interests
                <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
              <ButtonLink
                href="/login"
                size="lg"
                variant="outline"
                className="border-white/20 bg-white/[0.04] text-white hover:border-white/40 hover:bg-white/10"
              >
                Sign in
              </ButtonLink>
            </div>

            <div className="animate-fade-up mt-10 flex w-full flex-wrap items-center gap-x-6 gap-y-3 border-t border-white/10 pt-6 text-sm text-slate-400 [animation-delay:350ms]">
              <Suspense fallback={<MemberCounterFallback />}>
                <MemberCounter />
              </Suspense>
              <span className="inline-flex items-center gap-2">
                <Lock aria-hidden="true" className="size-4 text-brand-300" />
                Private by default
              </span>
            </div>
          </div>

          <div className="lg:pl-4">
            <MatchPanel />
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------- principles */}
      <section aria-label="Tribly principles" className="border-b border-slate-200 bg-white">
        <div className="reveal-on-scroll mx-auto grid w-full max-w-6xl divide-y divide-slate-200 px-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-6">
          {PRINCIPLES.map((item, index) => (
            <article
              key={item.title}
              className="flex flex-col py-9 sm:px-8 sm:py-10 sm:first:pl-0 sm:last:pr-0"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="grid size-9 place-items-center rounded-full bg-brand-50 text-brand-800 ring-1 ring-brand-200">
                  <item.icon aria-hidden="true" className="size-4" />
                </span>
                <span className="text-[11px] font-semibold tabular-nums tracking-[0.2em] text-slate-300">
                  0{index + 1}
                </span>
              </div>
              <h2 className="mt-5 text-base font-semibold tracking-[-0.01em] text-slate-950">
                {item.title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* --------------------------------------------------- the real catalogue */}
      <section
        aria-label="Interests on Tribly"
        className="border-b border-slate-200 bg-[#eef5ef] py-12 sm:py-16"
      >
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="reveal-on-scroll flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-800">
                The catalogue
              </p>
              <h2 className="mt-3 text-balance text-2xl font-semibold tracking-[-0.025em] text-slate-950 sm:text-3xl">
                {INTEREST_OPTIONS.length} interests across {INTEREST_GROUPS.length} groups
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Photography, books, music, cooking, gaming and more.
              </p>
            </div>
            <p className="max-w-xs text-sm leading-6 text-slate-500">
              Pick a few and the matching starts from them — no category is invented to fill the
              strip.
            </p>
          </div>

          <div className="mt-8">
            <InterestMarquee />
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------- how it works */}
      <section id="how-it-works" className="scroll-mt-24 border-b border-slate-200">
        <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <div className="reveal-on-scroll grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-end">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-800">
                Simple by design
              </p>
              <h2 className="mt-3 text-balance text-3xl font-semibold leading-[1.05] tracking-[-0.035em] text-slate-950 sm:text-[2.6rem]">
                Less noise.
                <br />
                Better connections.
              </h2>
            </div>
            <p className="max-w-xl text-base leading-7 text-slate-600 lg:pb-2">{APP_PROMISE}</p>
          </div>

          <ol className="reveal-on-scroll mt-14 grid gap-px overflow-hidden rounded-3xl border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="group bg-white p-6 transition-[background-color,transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:bg-brand-50/50 hover:shadow-[0_18px_40px_-32px_rgba(15,23,42,0.6)] motion-reduce:hover:translate-y-0 sm:p-7"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-100 text-brand-900 ring-1 ring-brand-200/70">
                    <step.icon aria-hidden="true" className="size-5" />
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-slate-300">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="mt-8 text-base font-semibold tracking-[-0.01em] text-slate-950">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-500">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------------- features */}
      <section
        id="features"
        className="relative isolate scroll-mt-24 overflow-hidden bg-ink text-white"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.05)_1px,transparent_0)] bg-[length:26px_26px] [mask-image:radial-gradient(55rem_40rem_at_75%_0%,black,transparent)]"
        />

        <div className="mx-auto grid w-full max-w-6xl gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
          <div className="reveal-on-scroll">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-300">
              What you can do
            </p>
            <h2 className="mt-3 text-balance text-3xl font-semibold leading-[1.05] tracking-[-0.035em] sm:text-[2.6rem]">
              A social product with a point of view.
            </h2>
            <p className="mt-4 max-w-md text-base leading-7 text-slate-300">
              Built around shared interests, not endless scrolling.
            </p>
          </div>

          <div className="reveal-on-scroll grid gap-3 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <article
                key={feature.title}
                className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-6 transition-[background-color,border-color,transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:border-brand-300/40 hover:bg-white/[0.07] hover:shadow-[0_24px_50px_-30px_rgba(0,201,80,0.35)] motion-reduce:hover:translate-y-0"
              >
                <Check aria-hidden="true" className="size-5 text-brand-300" />
                <h3 className="mt-6 text-base font-semibold tracking-[-0.01em]">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{feature.body}</p>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-16 -right-10 size-32 rounded-full bg-brand-400/15 opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100"
                />
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ closing */}
      <section id="matching" className="scroll-mt-24">
        <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <div className="reveal-on-scroll relative isolate overflow-hidden rounded-[2rem] border border-brand-200 bg-gradient-to-br from-brand-100/80 via-white to-brand-50 p-8 sm:p-12 lg:flex lg:items-center lg:justify-between lg:gap-14 lg:p-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 -top-28 -z-10 size-72 animate-glow rounded-full bg-brand-300/25 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_1px_1px,rgba(3,46,22,0.07)_1px,transparent_0)] bg-[length:22px_22px] [mask-image:linear-gradient(to_right,black,transparent_70%)]"
            />

            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-800">
                Ready when you are
              </p>
              <h2 className="mt-3 text-balance text-3xl font-semibold leading-[1.05] tracking-[-0.035em] text-brand-950 sm:text-[2.6rem]">
                Start with one thing you love.
              </h2>
              <p className="mt-4 max-w-xl text-base leading-7 text-brand-950/70">
                Create your profile, choose your interests and let the right conversations find
                you.
              </p>
            </div>

            <div className="mt-8 flex shrink-0 flex-wrap gap-3 lg:mt-0">
              <ButtonLink href="/sign-up" size="lg">
                Create your account
                <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
              {/*
                This used to say "Look around" and point at `/discover`, a
                signed-in route — so it promised a browse that a visitor cannot
                take. It names the real next step instead.
              */}
              <ButtonLink
                href="/login"
                size="lg"
                variant="outline"
                className="border-brand-700/25 bg-white/70 text-brand-950 hover:bg-white"
              >
                I already have an account
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
