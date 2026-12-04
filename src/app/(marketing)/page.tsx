import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Compass,
  Heart,
  Layers,
  Lock,
  MessageCircle,
  NotebookPen,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { TrackedCta } from "@/components/marketing/landing-cta";
import { HeroShowcase } from "@/components/marketing/hero-showcase";
import { InterestMarquee } from "@/components/marketing/interest-marquee";
import { ProductPreview } from "@/components/marketing/product-preview";
import { AnimatedShowcase } from "@/components/marketing/animated-showcase";
import {
  MemberCountBar,
  MemberCountBarFallback,
} from "@/features/marketing/components/member-count-bar";
import { CLOSING_COPY, landingCopy } from "@/features/marketing/rules";
import {
  APP_DESCRIPTION,
  APP_NAME,
  INTEREST_GROUPS,
  INTEREST_OPTIONS,
} from "@/lib/constants";
import { interestLabel } from "@/lib/labels";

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
  "mt-3 text-balance text-3xl font-semibold leading-[1.03] tracking-[-0.04em] text-slate-950 sm:text-[2.75rem]";
const H2_ON_DARK =
  "mt-3 text-balance text-3xl font-semibold leading-[1.03] tracking-[-0.04em] text-white sm:text-[2.75rem]";
const LEAD = "text-base leading-7 text-slate-600 sm:text-lg sm:leading-8";

const STEPS = [
  {
    icon: Heart,
    title: "Pick what you love",
    body: `Start with ${INTEREST_OPTIONS.length} interests across ${INTEREST_GROUPS.length} groups. No profile essay, no audience to build.`,
  },
  {
    icon: Compass,
    title: "See who shares it",
    body: "Discovery ranks people by the interests and goals you share, and names the overlap on every card.",
  },
  {
    icon: CalendarDays,
    title: "Turn it into a plan",
    body: "Join a community, open its chat, or meet in person at a meetup. The first step is small on purpose.",
  },
];

/**
 * The comparison's four rows.
 *
 * No competitor is named, and each line on the right is behaviour the product
 * ships today: shared-interest ranking, the explanation printed on the card,
 * visibility the member opts into, and communities with sessions and meetups.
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
    tribly: "Build communities with sessions and local meetups from the start.",
  },
];

const PRINCIPLES = [
  {
    number: "01",
    title: "Interests before followers",
    body: "Discovery is ordered by what you have in common, and every card tells you what that is.",
  },
  {
    number: "02",
    title: "Small rooms, real plans",
    body: "A community is a workspace with a feed, chat, projects and events — not a broadcast channel.",
  },
  {
    number: "03",
    title: "You decide who sees you",
    body: "Visibility is a choice. Blocking works in both directions, enforced by the database.",
  },
];

function Headline({ text, tone = "light" }: { text: string; tone?: "light" | "dark" }) {
  const phrase = "what you love";
  const index = text.indexOf(phrase);
  if (index === -1) return <>{text}</>;

  const before = text.slice(0, index);
  const after = text.slice(index + phrase.length);

  if (tone === "dark") {
    return (
      <>
        {before}
        <span className="text-brand-300">{phrase}</span>
        {after}
      </>
    );
  }

  return (
    <>
      {before}
      <span className="whitespace-nowrap bg-[linear-gradient(transparent_64%,rgba(140,230,184,0.6)_64%)] px-1">
        {phrase}
      </span>
      {after}
    </>
  );
}

function DiscoveryVisual() {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-[#fbfbf8] p-4">
      <div className="flex flex-wrap gap-1.5">
        {["photography", "hiking", "reading"].map((value) => (
          <span
            key={value}
            className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-900"
          >
            <Check aria-hidden="true" className="size-3" strokeWidth={3} />
            {interestLabel(value)}
          </span>
        ))}
      </div>
      <p className="mt-3 text-[12px] leading-5 text-slate-600">
        You both enjoy{" "}
        <span className="font-semibold text-slate-900">Photography</span> and{" "}
        <span className="font-semibold text-slate-900">Hiking</span>.
      </p>
    </div>
  );
}

function CommunityVisual() {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-[#fbfbf8] p-3">
      <div className="flex gap-1 overflow-hidden rounded-lg bg-slate-100 p-1 text-[10px] text-slate-600">
        <span className="rounded-md bg-white px-2 py-1 font-semibold text-slate-900 shadow-sm">
          Feed
        </span>
        <span className="px-2 py-1">Projects</span>
        <span className="px-2 py-1">Tasks</span>
        <span className="px-2 py-1">Chat</span>
      </div>
      <div className="mt-2 rounded-lg border border-slate-200 bg-white p-2.5">
        <p className="text-[11px] font-semibold text-slate-900">
          Anyone shooting at golden hour this week?
        </p>
        <p className="mt-1 text-[10px] text-slate-500">Reply in the community</p>
      </div>
    </div>
  );
}

function MeetupVisual() {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-[#fbfbf8] p-3">
      <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-white shadow-sm ring-1 ring-slate-200/70">
        <span className="text-[9px] font-semibold uppercase leading-none tracking-[0.08em] text-brand-700">
          Sat
        </span>
        <span className="mt-1 text-[10px] font-semibold leading-none text-slate-900">
          Meetup
        </span>
      </div>
      <div className="min-w-0">
        <p className="truncate text-[12px] font-semibold text-slate-900">
          Sunrise photo walk
        </p>
        <p className="mt-0.5 text-[10px] text-slate-500">A real plan, in a real place</p>
      </div>
    </div>
  );
}

function FeedVisual() {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-[#fbfbf8] p-3">
      <div className="flex flex-wrap gap-1.5 text-[10px] font-medium">
        {["Global", "Country", "City", "Communities", "Friends", "Just you"].map(
          (label, index) => (
            <span
              key={label}
              className={
                index === 0
                  ? "rounded-full bg-brand-400 px-2.5 py-1 font-semibold text-brand-950"
                  : "rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-600"
              }
            >
              {label}
            </span>
          ),
        )}
      </div>
    </div>
  );
}

function CirclesVisual() {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-[#fbfbf8] p-3">
      <div className="flex -space-x-2">
        {["#0b3b23", "#0f766e", "#b45309"].map((color) => (
          <span
            key={color}
            aria-hidden="true"
            className="size-8 rounded-full ring-2 ring-white"
            style={{ backgroundColor: color }}
          />
        ))}
      </div>
      <p className="text-[11px] leading-4 text-slate-600">
        A private space for the people you already know.
      </p>
    </div>
  );
}

function AssessmentVisual() {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-[#fbfbf8] p-3">
      <ol className="space-y-1.5 text-[11px] text-slate-600">
        {["Answer 7 required questions", "Read your private summary", "See suggested communities"].map(
          (line, index) => (
            <li key={line} className="flex items-center gap-2">
              <span className="grid size-4 shrink-0 place-items-center rounded-full bg-brand-100 text-[9px] font-semibold text-brand-900">
                {index + 1}
              </span>
              {line}
            </li>
          ),
        )}
      </ol>
    </div>
  );
}

function SafetyVisual() {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-[#fbfbf8] p-3">
      <ul className="space-y-1.5 text-[11px] text-slate-600">
        {["A block is enforced both ways", "Reports stay private to you"].map((line) => (
          <li key={line} className="flex items-center gap-2">
            <Check aria-hidden="true" className="size-3 text-brand-700" strokeWidth={3} />
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

type Feature = {
  icon: LucideIcon;
  title: string;
  body: string;
  className: string;
  visual: ReactNode;
};

const FEATURES: Feature[] = [
  {
    icon: Compass,
    title: "Discovery that explains itself",
    body: "Search the whole catalogue, or let Discovery rank members by the interests and goals you share.",
    className: "lg:col-span-3",
    visual: <DiscoveryVisual />,
  },
  {
    icon: Users,
    title: "Communities with a workspace",
    body: "A feed, chat, projects, tasks, events and a gallery in one place, with roles and privacy enforced by the database.",
    className: "lg:col-span-3",
    visual: <CommunityVisual />,
  },
  {
    icon: CalendarDays,
    title: "Meetups that actually happen",
    body: "Host an online session or an in-person meetup. Or get in line and see who is free near you.",
    className: "lg:col-span-2",
    visual: <MeetupVisual />,
  },
  {
    icon: Layers,
    title: "A feed with edges",
    body: "Global, your country, your city, your communities, your friends, or just you.",
    className: "lg:col-span-2",
    visual: <FeedVisual />,
  },
  {
    icon: MessageCircle,
    title: "Small circles",
    body: "A private space for close friends, with its own chat, album and invite link.",
    className: "lg:col-span-2",
    visual: <CirclesVisual />,
  },
  {
    icon: NotebookPen,
    title: "A better starting point",
    body: "A private questionnaire becomes a readable summary and community suggestions — never a public label.",
    className: "lg:col-span-3",
    visual: <AssessmentVisual />,
  },
  {
    icon: Lock,
    title: "Safety by construction",
    body: "Blocking, private reports and a database that re-checks every read and write.",
    className: "lg:col-span-3",
    visual: <SafetyVisual />,
  },
];

const QUICK_FEATURES = [
  {
    icon: CalendarDays,
    title: "Check-ins",
    body: "Daily check-ins to track habits and share progress with friends.",
  },
  {
    icon: MessageCircle,
    title: "Connection Game",
    body: "Play icebreaker games online or at the same table.",
  },
  {
    icon: Users,
    title: "IRL Meetups",
    body: "Find people nearby for in-person activities and events.",
  },
  {
    icon: Heart,
    title: "Friends & Circles",
    body: "Private spaces for close friends with shared albums and chat.",
  },
];

function FeatureCard({ feature }: { feature: Feature }) {
  const Icon = feature.icon;

  return (
    <article
      className={`group relative flex flex-col gap-5 overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 transition-shadow duration-300 hover:shadow-[0_24px_50px_-32px_rgba(3,46,22,0.35)] sm:p-7 ${feature.className}`}
    >
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-800 ring-1 ring-brand-100">
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-slate-950">
          {feature.title}
        </h3>
      </div>
      <p className="text-sm leading-6 text-slate-600">{feature.body}</p>
      <div className="mt-auto">{feature.visual}</div>
    </article>
  );
}

/**
 * The public landing page.
 *
 * The copy comes from `landingCopy()`; the only number that describes the
 * platform comes from the database through `MemberCountBar`. The catalogue
 * counts come from `INTEREST_OPTIONS` / `INTEREST_GROUPS`, so the page cannot
 * advertise an interest the product does not offer.
 *
 * The root is a `<div>`: `(marketing)/layout.tsx` already owns the page's single
 * `<main id="main">`, and a second one would nest landmarks.
 */
export default function LandingPage() {
  const copy = landingCopy();

  return (
    <div className="overflow-hidden bg-[#f7f7f2] text-ink">
      {/* ---------------------------------------------------------------- hero */}
      <section id="hero" className="relative bg-[#f7f7f2] px-3 pb-4 pt-3 sm:px-4 sm:pt-4">
        <div className="relative isolate mx-auto w-full max-w-[86rem] overflow-hidden rounded-[1.75rem] bg-[#04120b] px-5 py-12 text-white shadow-[0_60px_140px_-60px_rgba(3,46,22,0.8)] sm:rounded-[2.25rem] sm:px-9 sm:py-16 lg:px-14 lg:py-20">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(54rem_36rem_at_16%_-12%,rgba(0,201,80,0.22),transparent_62%)]" />
            <div className="absolute -right-28 top-1/4 size-[34rem] rounded-full bg-brand-500/15 blur-[120px]" />
            <div className="absolute -bottom-56 -left-40 size-[34rem] rounded-full border border-white/[0.06]" />
            <div className="absolute -bottom-48 -left-32 size-[26rem] rounded-full border border-white/[0.05]" />
            <div className="absolute inset-0 opacity-35 [background-image:linear-gradient(to_right,rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:4.5rem_4.5rem] [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_72%)]" />
          </div>

          <div className="mx-auto grid w-full max-w-[78rem] grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-14">
            <div className="max-w-xl">
              <div className="animate-fade-up flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/65 backdrop-blur">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-400" />
                  Interest-first social discovery
                </span>
                <Suspense fallback={<MemberCountBarFallback variant="dark" />}>
                  <MemberCountBar variant="dark" />
                </Suspense>
              </div>

              <h1 className="animate-fade-up mt-7 text-balance text-[clamp(2.4rem,11.8vw,3rem)] font-semibold leading-[0.95] tracking-[-0.055em] text-white [animation-delay:70ms] sm:text-6xl lg:text-[4.35rem]">
                <Headline text={copy.headline} tone="dark" />
              </h1>

              <p className="animate-fade-up mt-6 max-w-lg text-pretty text-base leading-7 text-white/60 [animation-delay:140ms] sm:text-lg sm:leading-8">
                {copy.subheadline}
              </p>

              <div className="animate-fade-up mt-9 flex w-full flex-col gap-3 [animation-delay:210ms] sm:flex-row sm:items-center">
                <TrackedCta
                  href="/sign-up"
                  destination="hero"
                  intent="signup"
                  size="lg"
                  shape="pill"
                  className="w-full bg-brand-400 font-semibold text-brand-950 shadow-[0_18px_40px_-20px_rgba(0,201,80,0.9)] hover:bg-brand-300 sm:w-auto"
                >
                  {copy.primaryCta}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </TrackedCta>
                <TrackedCta
                  href="#how-it-works"
                  destination="hero"
                  intent="how-it-works"
                  size="lg"
                  shape="pill"
                  variant="outline"
                  className="w-full border-white/20 bg-white/[0.04] text-white hover:border-white/35 hover:bg-white/10 sm:w-auto"
                >
                  {copy.secondaryCta}
                </TrackedCta>
              </div>

              <p className="animate-fade-up mt-4 text-xs text-white/40 [animation-delay:260ms]">
                No audience to build. Start with one interest.
              </p>

              <dl className="animate-fade-up mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-white/10 pt-6 [animation-delay:320ms]">
                <div>
                  <dd className="text-2xl font-semibold tabular-nums tracking-[-0.03em] text-white">
                    {INTEREST_OPTIONS.length}
                  </dd>
                  <dt className="mt-0.5 text-[11px] leading-4 text-white/45">
                    interests to pick from
                  </dt>
                </div>
                <div>
                  <dd className="text-2xl font-semibold tabular-nums tracking-[-0.03em] text-white">
                    {INTEREST_GROUPS.length}
                  </dd>
                  <dt className="mt-0.5 text-[11px] leading-4 text-white/45">
                    catalogue groups
                  </dt>
                </div>
                <div>
                  <dd className="text-2xl font-semibold tabular-nums tracking-[-0.03em] text-white">
                    3
                  </dd>
                  <dt className="mt-0.5 text-[11px] leading-4 text-white/45">
                    steps to your first community
                  </dt>
                </div>
              </dl>
            </div>

            <div className="animate-fade-up [animation-delay:160ms]">
              <HeroShowcase />
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- interests */}
      <section
        id="interests"
        aria-labelledby="interests-title"
        className="scroll-mt-24 border-y border-slate-200 bg-[#eef5ef]"
      >
        <div className="mx-auto w-full max-w-[78rem] px-5 py-14 sm:px-6 lg:px-8 lg:py-16">
          <div className="reveal-on-scroll flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className={EYEBROW}>The catalogue</p>
              <h2
                id="interests-title"
                className="mt-2 text-balance text-2xl font-semibold tracking-[-0.03em] text-slate-950 sm:text-3xl"
              >
                Start from what you already love.
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-6 text-slate-600">
              <span className="font-semibold text-slate-950">
                {INTEREST_OPTIONS.length} interests
              </span>{" "}
              across{" "}
              <span className="font-semibold text-slate-950">
                {INTEREST_GROUPS.length} groups
              </span>
              . Pick a few; Discovery does the rest.
            </p>
          </div>

          <div className="reveal-on-scroll mt-8">
            <InterestMarquee />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- manifesto */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto grid w-full max-w-[78rem] gap-12 px-5 py-20 sm:px-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16 lg:px-8 lg:py-28">
          <div className="reveal-on-scroll">
            <p className={EYEBROW}>Why Tribly exists</p>
            <h2 className={H2}>Content is infinite. Connection isn&apos;t.</h2>
          </div>

          <div className="reveal-on-scroll">
            <p className={LEAD}>
              Feeds are tuned to keep you scrolling, not to introduce you to
              someone who cares about the same things. Tribly starts from the
              opposite end: a few honest interests, and the people who share
              them.
            </p>

            <div className="mt-10 grid gap-8 sm:grid-cols-3">
              {PRINCIPLES.map((principle) => (
                <div key={principle.number} className="border-t border-slate-200 pt-5">
                  <span className="text-[11px] font-semibold tracking-[0.18em] text-brand-700">
                    {principle.number}
                  </span>
                  <h3 className="mt-2 text-sm font-semibold tracking-[-0.01em] text-slate-950">
                    {principle.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {principle.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------------- product */}
      <section className="border-b border-slate-200 bg-[#f7f7f2]">
        <div className="mx-auto w-full max-w-[78rem] px-5 py-20 sm:px-6 lg:px-8 lg:py-28">
          <header className="reveal-on-scroll max-w-2xl">
            <p className={EYEBROW}>One product, not a pile of tabs</p>
            <h2 className={H2}>Everything a community needs to become a friendship.</h2>
            <p className={`mt-4 ${LEAD}`}>
              Discovery finds the overlap. A community gives it a room. A
              meetup gives it somewhere to go.
            </p>
          </header>

          <div className="reveal-on-scroll mt-12 grid gap-4 sm:gap-5 lg:grid-cols-6">
            {FEATURES.map((feature) => (
              <FeatureCard key={feature.title} feature={feature} />
            ))}
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------------- preview */}
      <section
        id="preview"
        aria-labelledby="preview-title"
        className="scroll-mt-24 border-b border-slate-200 bg-white"
      >
        <div className="mx-auto w-full max-w-[78rem] px-5 py-20 sm:px-6 lg:px-8 lg:py-28">
          <header className="reveal-on-scroll mx-auto max-w-2xl text-center">
            <p className={EYEBROW}>The product</p>
            <h2 id="preview-title" className={H2}>
              See it before you sign up.
            </h2>
            <p className={`mt-4 ${LEAD}`}>
              A quick look at discovery, a community, and a meetup.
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
        className="scroll-mt-24 border-b border-slate-200 bg-[#f7f7f2]"
      >
        <div className="mx-auto w-full max-w-[78rem] px-5 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="reveal-on-scroll grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-end">
            <div>
              <p className={EYEBROW}>How it works</p>
              <h2 id="how-it-works-title" className={H2}>
                Three steps,
                <br />
                no feed to grind.
              </h2>
            </div>
            <p className={`max-w-xl lg:pb-2 ${LEAD}`}>
              Start with what you already enjoy. The product does the matching;
              you decide how far it goes.
            </p>
          </div>

          <ol className="reveal-on-scroll mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
            {STEPS.map((step, index) => (
              <li key={step.title} className="relative">
                <span className="text-5xl font-semibold leading-none tracking-[-0.05em] text-slate-300">
                  0{index + 1}
                </span>
                <div className="mt-5 border-t border-slate-300 pt-6">
                  <span className="grid size-10 place-items-center rounded-xl bg-white text-brand-800 ring-1 ring-slate-200">
                    <step.icon aria-hidden="true" className="size-5" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold tracking-[-0.02em] text-slate-950">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* --------------------------------------------------------------- animated showcase */}
      <section className="border-b border-slate-200 bg-[#f7f7f2]">
        <div className="mx-auto w-full max-w-[78rem] px-5 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="reveal-on-scroll text-center">
            <p className={EYEBROW}>See it in action</p>
            <h2 className="mt-3 text-balance text-2xl font-semibold tracking-[-0.03em] text-slate-950 sm:text-3xl">
              From interests to real connections.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600 sm:text-base">
              Watch how Tribly turns shared interests into real-world meetups.
            </p>
          </div>

          <AnimatedShowcase />
        </div>
      </section>

      {/* --------------------------------------------------------------- quick features */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto w-full max-w-[78rem] px-5 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="reveal-on-scroll text-center">
            <p className={EYEBROW}>What you can do</p>
            <h2 className="mt-3 text-balance text-2xl font-semibold tracking-[-0.03em] text-slate-950 sm:text-3xl">
              Everything you need to stay connected.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600 sm:text-base">
              From daily habits to real-world meetups — Tribly keeps your social life organized.
            </p>
          </div>

          <div className="reveal-on-scroll mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {QUICK_FEATURES.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="group animate-fade-up rounded-2xl border border-slate-200/80 bg-[#fbfbf8] p-5 transition hover:-translate-y-1 hover:border-brand-200 hover:shadow-lg"
                  style={{ animationDelay: `${index * 100}ms` }}
                >
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-800 ring-1 ring-brand-100 transition group-hover:bg-brand-100">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <h3 className="mt-4 text-sm font-semibold tracking-[-0.01em] text-slate-950">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-xs leading-5 text-slate-600">{feature.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ why */}
      <section
        id="why"
        aria-labelledby="why-title"
        className="relative isolate scroll-mt-24 overflow-hidden bg-[#04120b] text-white"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute inset-0 bg-[radial-gradient(52rem_34rem_at_8%_-10%,rgba(0,201,80,0.16),transparent_62%)]" />
          <div className="absolute -right-32 bottom-0 size-[34rem] rounded-full bg-brand-500/10 blur-[120px]" />
          <div className="absolute inset-0 opacity-30 [background-image:linear-gradient(to_right,rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:4.5rem_4.5rem] [mask-image:radial-gradient(ellipse_at_bottom_right,black,transparent_72%)]" />
        </div>

        <div className="mx-auto w-full max-w-[78rem] px-5 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="reveal-on-scroll grid gap-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
            <div>
              <p className={EYEBROW_ON_DARK}>Why Tribly</p>
              <h2 id="why-title" className={H2_ON_DARK}>
                Built on different rules.
              </h2>
              <p className="mt-5 max-w-sm text-base leading-7 text-brand-100/70">
                No popularity contest to win, no hidden ranking to reverse
                engineer. The product explains the match and lets you decide
                what to do with it.
              </p>
            </div>

            <div>
              <div className="hidden grid-cols-2 gap-6 border-b border-white/10 pb-3 sm:grid">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-100/50">
                  Typical social apps
                </p>
                <p className={EYEBROW_ON_DARK}>Tribly</p>
              </div>

              <ul className="divide-y divide-white/10">
                {DIFFERENCES.map((row) => (
                  <li key={row.tribly} className="grid gap-3 py-5 sm:grid-cols-2 sm:gap-6">
                    <p className="flex items-start gap-3 text-sm leading-6 text-brand-100/55">
                      <X aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-100/35" />
                      <span>
                        <span className="sr-only">Typical social apps: </span>
                        {row.typical}
                      </span>
                    </p>
                    <p className="flex items-start gap-3 text-sm leading-6 text-white">
                      <Check
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0 text-brand-300"
                        strokeWidth={3}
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

      {/* --------------------------------------------------------------- closing */}
      <section id="join" aria-labelledby="join-title" className="scroll-mt-24 bg-[#f7f7f2]">
        <div className="mx-auto w-full max-w-[78rem] px-5 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="reveal-on-scroll relative isolate overflow-hidden rounded-[2rem] bg-[#04120b] px-7 py-12 text-white shadow-[0_60px_140px_-60px_rgba(3,46,22,0.8)] sm:rounded-[2.5rem] sm:px-12 sm:py-14 lg:px-16 lg:py-16">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(48rem_30rem_at_12%_-18%,rgba(0,201,80,0.24),transparent_62%)]" />
              <div className="absolute -bottom-40 -right-24 size-[30rem] rounded-full border border-white/[0.06]" />
              <div className="absolute -bottom-32 -right-16 size-[22rem] rounded-full border border-brand-400/10" />
              <div className="absolute inset-0 opacity-30 [background-image:linear-gradient(to_right,rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:4rem_4rem] [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_70%)]" />
            </div>

            <div className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center">
              <div>
                <p className={EYEBROW_ON_DARK}>{CLOSING_COPY.eyebrow}</p>
                <h2 id="join-title" className={H2_ON_DARK}>
                  {CLOSING_COPY.headline}
                </h2>
                <p className="mt-4 max-w-xl text-base leading-7 text-brand-100/75">
                  {CLOSING_COPY.body}
                </p>
              </div>

              <div className="flex flex-col gap-3 lg:items-end">
                <TrackedCta
                  href="/sign-up"
                  destination="closing"
                  intent="signup"
                  size="lg"
                  shape="pill"
                  className="w-full bg-brand-300 font-semibold text-brand-950 shadow-[0_18px_40px_-20px_rgba(78,214,147,0.9)] hover:bg-brand-200 lg:w-auto"
                >
                  Create your account
                  <ArrowRight aria-hidden="true" className="size-4" />
                </TrackedCta>
                <TrackedCta
                  href="/login"
                  destination="closing"
                  intent="login"
                  size="lg"
                  shape="pill"
                  variant="outline"
                  className="w-full border-white/20 bg-white/[0.04] text-white hover:border-white/40 hover:bg-white/10 lg:w-auto"
                >
                  {CLOSING_COPY.secondaryCta}
                  <ArrowUpRight aria-hidden="true" className="size-4" />
                </TrackedCta>
                <p className="flex items-center gap-1.5 text-xs text-brand-100/60 lg:justify-end">
                  <Sparkles aria-hidden="true" className="size-3.5 text-brand-300" />
                  Free during early access. Start with one interest.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
