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
  { icon: ShieldCheck, title: "No popularity contest", body: "No follower counts. No hidden engagement score." },
  { icon: Lock, title: "You choose your visibility", body: "Stay private or appear in discovery when you are ready." },
  { icon: Sparkles, title: "Matches you can understand", body: "Every suggestion names the interests behind it." },
];

const FEATURES = [
  { title: "Interest-first discovery", body: "Find people through the things you already love." },
  { title: "Communities with purpose", body: "Join focused spaces with real membership and moderation." },
  { title: "A calmer social feed", body: "Share, reply and connect without chasing a ranking." },
  { title: "Online and IRL", body: "Turn a shared interest into a conversation or a meetup." },
];

export default function LandingPage() {
  return (
    <main className="overflow-hidden bg-[#f7f8f4] text-slate-950">
      <section className="relative isolate bg-[#0b1420] text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-40 -z-10 size-[34rem] rounded-full bg-brand-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 -z-10 h-56 w-full bg-[radial-gradient(50rem_18rem_at_20%_100%,rgba(183,247,208,0.16),transparent)]"
        />
        <div className="mx-auto grid w-full max-w-6xl gap-12 px-4 pb-16 pt-20 sm:px-6 sm:pb-24 sm:pt-28 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
          <div className="flex flex-col items-start">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-brand-100">
              <Sparkles aria-hidden="true" className="size-3.5" />
              Interest-first community
            </p>
            <h1 className="mt-6 max-w-xl text-5xl font-semibold leading-[0.98] tracking-[-0.04em] sm:text-6xl lg:text-7xl">
              {APP_TAGLINE}
            </h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-slate-300 sm:text-lg">
              {APP_DESCRIPTION}
            </p>
            {/*
              The page used to open with two buttons and no answer to "what do I
              actually do here?". One line, three verbs, in the order the product
              asks for them, so the first action is obvious before the click.
            */}
            <p className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-brand-200">
              <span>Pick what you love</span>
              <ArrowRight aria-hidden="true" className="size-3.5 text-brand-400" />
              <span>See who shares it</span>
              <ArrowRight aria-hidden="true" className="size-3.5 text-brand-400" />
              <span>Meet up</span>
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <ButtonLink href="/sign-up" size="lg" className="bg-brand-300 text-brand-950 hover:bg-brand-200">
                Choose your interests
                <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
              <ButtonLink href="/login" size="lg" variant="outline" className="border-white/20 bg-white/5 text-white hover:bg-white/10">
                Sign in
              </ButtonLink>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-400">
              <Suspense fallback={<MemberCounterFallback />}>
                <MemberCounter />
              </Suspense>
              <span className="inline-flex items-center gap-2">
                <Lock aria-hidden="true" className="size-4 text-brand-300" />
                Private by default
              </span>
            </div>
          </div>
          <div className="lg:pl-8">
            <MatchPanel />
          </div>
        </div>
      </section>

      <section aria-label="Tribly principles" className="border-b border-slate-200 bg-white">
        <div className="mx-auto grid w-full max-w-6xl gap-px bg-slate-200 sm:grid-cols-3">
          {PRINCIPLES.map((item) => (
            <article key={item.title} className="bg-white px-5 py-6 sm:px-7">
              <item.icon aria-hidden="true" className="size-5 text-brand-700" />
              <h2 className="mt-4 text-sm font-semibold text-slate-950">{item.title}</h2>
              <p className="mt-1.5 text-sm leading-6 text-slate-500">{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-label="Interests on Tribly" className="border-b border-slate-200 bg-[#eef5ef] py-6">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-800">
              {INTEREST_OPTIONS.length} interests across {INTEREST_GROUPS.length} groups
            </p>
            <p className="text-xs text-slate-500">Photography, books, music, cooking, gaming and more</p>
          </div>
          <div className="mt-4 overflow-hidden rounded-xl border border-white/80 bg-white/60 py-2">
            <InterestMarquee />
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-24 mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-800">Simple by design</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-slate-950 sm:text-4xl">
            Less noise. Better connections.
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-600">{APP_PROMISE}</p>
        </div>
        <ol className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="relative rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_12px_30px_-24px_rgba(15,23,42,0.45)]">
              <span className="absolute right-5 top-4 text-xs font-bold tabular-nums text-slate-300">0{index + 1}</span>
              <span className="grid size-10 place-items-center rounded-xl bg-brand-100 text-brand-900">
                <step.icon aria-hidden="true" className="size-5" />
              </span>
              <h3 className="mt-6 text-base font-semibold text-slate-950">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="features" className="scroll-mt-24 bg-[#0b1420] px-4 py-16 text-white sm:px-6 sm:py-24">
        <div className="mx-auto grid w-full max-w-6xl gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-300">What you can do</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">A social product with a point of view.</h2>
            <p className="mt-4 max-w-md text-base leading-7 text-slate-300">Built around shared interests, not endless scrolling.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <article key={feature.title} className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 transition-colors hover:border-brand-300/50 hover:bg-white/[0.1]">
                <Check aria-hidden="true" className="size-5 text-brand-300" />
                <h3 className="mt-5 text-base font-semibold">{feature.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{feature.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="matching" className="scroll-mt-24 mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="rounded-3xl border border-brand-200 bg-brand-100/60 p-7 sm:p-10 lg:flex lg:items-center lg:justify-between lg:gap-12">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-800">Ready when you are</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-brand-950 sm:text-4xl">Start with one thing you love.</h2>
            <p className="mt-4 text-base leading-7 text-brand-950/70">Create your profile, choose your interests and let the right conversations find you.</p>
          </div>
          <div className="mt-7 flex shrink-0 flex-wrap gap-3 lg:mt-0">
            <ButtonLink href="/sign-up" size="lg">Create your account <ArrowRight aria-hidden="true" className="size-4" /></ButtonLink>
            {/*
              This used to say "Look around" and point at `/discover`, a
              signed-in route — so it promised a browse that a visitor cannot
              take. It names the real next step instead.
            */}
            <ButtonLink href="/login" size="lg" variant="outline" className="border-brand-700/30 text-brand-950 hover:bg-white/50">I already have an account</ButtonLink>
          </div>
        </div>
      </section>
    </main>
  );
}
