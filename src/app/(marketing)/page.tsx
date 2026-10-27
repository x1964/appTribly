import type { Metadata } from "next";
import { Suspense } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Gamepad2,
  HandHeart,
  Heart,
  Lock,
  MapPin,
  MessagesSquare,
  ShieldCheck,
  Sparkles,
  Users,
  UsersRound,
} from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { CommunityWeights } from "@/components/marketing/community-weights";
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
  alternates: {
    canonical: "/",
  },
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
  {
    icon: Heart,
    title: "Choose what you love",
    body: "Pick your interests — photography, reading, music, cooking, hiking, gaming, travel and more. That is the only thing Tribly needs to start helping you.",
  },
  {
    icon: Compass,
    title: "Discover your people",
    body: "See members who share your interests, with the shared interests named on every card so you can see exactly why somebody was suggested.",
  },
  {
    icon: Users,
    title: "Join a community",
    body: "Communities gather around one interest. Join a public one instantly, ask to join a private one, or start your own and invite people in.",
  },
  {
    icon: MessagesSquare,
    title: "Take part",
    body: "Reply to what people are sharing, follow the members you like, build connections, and turn an online chat into meeting up for the real thing.",
  },
];

const TRUST = [
  {
    icon: ShieldCheck,
    title: "No engagement scoring",
    body: "Nothing is ranked by follower counts or time spent.",
  },
  {
    icon: Lock,
    title: "You control visibility",
    body: "Appear in discovery, stay unlisted, or keep your profile private.",
  },
  {
    icon: Sparkles,
    title: "Every match explained",
    body: "A suggestion names the interests it was built from.",
  },
];

const FEATURES = [
  {
    icon: Compass,
    title: "Discovery built on shared interests",
    body: "Discover ranks people by the interests you actually have in common — not by follower counts or a hidden score — and says which interests you share.",
    points: [
      "Search by name, username, bio or area when you want to find someone specific",
      "Every recommendation is explainable from real data",
      "Members opt into being listed, and blocked members never appear",
    ],
  },
  {
    icon: Users,
    title: "Communities for every interest",
    body: "A community is a room for one interest, with real membership and moderation. Public communities open instantly; private ones review requests; invite-only ones are by invitation.",
    points: [
      "Browse communities by the interests they are built around",
      "Members, moderators and an owner — with real ownership rules",
      "Chat, shared projects and a task board live inside each community",
    ],
  },
  {
    icon: MessagesSquare,
    title: "A feed that follows your interests",
    body: "Global brings every post on Tribly into one feed. Egypt, Alexandria, Communities, Connections and Just You each narrow it to a real slice of the community.",
    points: [
      "No engagement scoring and no ranking you cannot explain",
      "Like, comment and bookmark — with real counts from the database",
      "An hourly cap keeps the feed from being flooded",
    ],
  },
  {
    icon: BookOpen,
    title: "A profile about you, not a résumé",
    body: "Your profile leads with what you love. A bio, a few interests and a picture are enough to be found — no job title or skills list required.",
    points: [
      "Interests are editable any time and drive every recommendation",
      "Show the books, films, shows and channels you would recommend",
      "Choose whether you appear in discovery at all",
    ],
  },
  {
    icon: UsersRound,
    title: "A questionnaire that actually matches",
    body: "Answer a short set of questions about how you like to spend time and Tribly scores communities against your answers — with the reasons shown next to every score.",
    points: [
      "Interests, activities and group size — three signals, in the open",
      "Skipping an optional question removes its weight, not your chances",
      "Nothing is inferred about you beyond what you chose",
    ],
  },
  {
    icon: Gamepad2,
    title: "The Connection Game",
    body: "A live room of conversation prompts: invite people, answer one round at a time, and reveal the answers together. A short game is often the easiest way to meet somebody properly.",
    points: [
      "A room code you can read out loud or scan",
      "Answers stay hidden until everyone has written one",
      "Restart the same table with the same people",
    ],
  },
];

const INCLUDED = [
  "Email and password accounts, plus optional Google sign-in",
  "An onboarding that starts with what you love, not your job title",
  "Interest-based people discovery with explainable matches",
  "Interest-based communities with ownership, moderation and join requests",
  "Direct messages, a conversation at a time",
  "Group working sessions with honest capacity limits",
  "Following, connections and notifications",
  "Cover, poster and channel artwork on your favourite lists",
  "Reporting and blocking",
];

const DEFERRED = [
  "Email digests and push notifications",
  "Payments and paid memberships",
  "Calendar sync and reminders",
  "Native mobile applications",
  "Arabic and right-to-left layouts",
];

export default function LandingPage() {
  return (
    <div className="flex flex-col">
      {/* Hero */}
      <section className="relative isolate overflow-hidden border-b border-slate-200 bg-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60rem_30rem_at_20%_-10rem,rgba(0,201,80,0.14),transparent)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.35] [mask-image:radial-gradient(45rem_28rem_at_50%_0%,black,transparent)] bg-[linear-gradient(to_right,#e2e8f0_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f0_1px,transparent_1px)] bg-[size:56px_56px]"
        />

        <div className="relative mx-auto grid w-full max-w-6xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-24">
          <div className="flex flex-col items-start gap-6">
            <p className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-900">
              <Sparkles aria-hidden="true" className="size-3.5" />
              Interest-first, not follower-first
            </p>

            <h1 className="animate-fade-up max-w-2xl text-4xl font-semibold leading-[1.05] tracking-tight text-slate-900 [animation-delay:80ms] sm:text-5xl lg:text-6xl">
              {APP_TAGLINE}
            </h1>

            <p className="animate-fade-up max-w-xl text-lg leading-relaxed text-slate-600 [animation-delay:160ms]">
              {APP_DESCRIPTION}
            </p>

            <div className="animate-fade-up flex flex-wrap items-center gap-3 [animation-delay:240ms]">
              <ButtonLink href="/sign-up" size="lg">
                Create your account
                <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
              <ButtonLink href="/login" size="lg" variant="outline">
                Sign in
              </ButtonLink>
            </div>

            {/* The real platform size, streamed in so the static hero stays static. */}
            <Suspense fallback={<MemberCounterFallback />}>
              <MemberCounter />
            </Suspense>

            <p className="flex items-center gap-2 text-sm text-slate-500">
              <Lock aria-hidden="true" className="size-4 text-brand-700" />
              Your profile is private until you choose to appear in discovery.
            </p>

            <ul className="mt-2 grid w-full gap-3 sm:grid-cols-3">
              {TRUST.map((item, index) => (
                <li
                  key={item.title}
                  className="animate-fade-up rounded-xl border border-slate-200 bg-white/70 p-3"
                  style={{ animationDelay: `${320 + index * 90}ms` }}
                >
                  <item.icon aria-hidden="true" className="size-4 text-brand-700" />
                  <p className="mt-1.5 text-xs font-semibold text-slate-900">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{item.body}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="animate-fade-up [animation-delay:200ms]">
            <MatchPanel />
          </div>
        </div>
      </section>

      {/* The catalogue */}
      <section aria-label="Interests on Tribly" className="border-b border-slate-200 bg-slate-50/80 py-7">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <p className="mb-4 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">
            {INTEREST_GROUPS.length} groups, {INTEREST_OPTIONS.length} interests — from photography
            and cooking to chess and volunteering
          </p>
          <InterestMarquee />
        </div>
      </section>

      {/* Promise */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="max-w-3xl text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          There are people out there who enjoy the things you enjoy. {APP_NAME} helps you find them.
        </h2>
        <p className="mt-3 max-w-2xl text-lg text-slate-600">{APP_PROMISE}</p>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {INTEREST_GROUPS.map((group) => (
            <div
              key={group.value}
              className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-brand-300 hover:bg-brand-50/40"
            >
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-lg bg-slate-50 text-xl transition-transform duration-150 group-hover:scale-110"
              >
                {group.emoji}
              </span>
              <span className="text-sm font-medium text-slate-800">{group.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-24 border-y border-slate-200 bg-white">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-800">The path</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            How {APP_NAME} works
          </h2>
          <p className="mt-2 max-w-2xl text-slate-600">
            Four steps, in this order. Each one exists because it makes the next one useful.
          </p>

          <ol className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="relative rounded-xl border border-slate-200 bg-slate-50 p-5 transition-colors hover:border-brand-200 hover:bg-brand-50/30"
              >
                <span
                  aria-hidden="true"
                  className="absolute right-4 top-4 text-3xl font-semibold tabular-nums text-slate-200"
                >
                  {index + 1}
                </span>
                <div className="flex items-center gap-3">
                  <span className="inline-flex size-9 items-center justify-center rounded-lg bg-brand-500 text-brand-950">
                    <step.icon aria-hidden="true" className="size-5" />
                  </span>
                </div>
                <h3 className="mt-3 pr-8 text-base font-semibold text-slate-900">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* How the matching works */}
      <section id="matching" className="mx-auto scroll-mt-24 w-full max-w-6xl px-4 py-16 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-[1fr_minmax(20rem,0.8fr)] lg:items-start">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-800">
              Under the hood
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              The matching is real. So is the reason.
            </h2>
            <p className="mt-3 max-w-xl text-slate-600">
              People are ordered by how many interests they share with you, then by shared goals,
              then by how recently they joined. That ordering is computed in the database and
              travels with the card, so the sentence you read is a fact about the two of you — not
              a claim written by a marketing team.
            </p>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Users aria-hidden="true" className="size-4 text-brand-700" />
                  For people
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  The two interest lists are intersected in the database. Whatever is left is what
                  the card names.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <UsersRound aria-hidden="true" className="size-4 text-brand-700" />
                  For communities
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  A short questionnaire scores each community on three fixed signals, then shows
                  the reasons it earned.
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-xl border border-brand-200 bg-brand-50 p-4">
              <p className="flex items-start gap-2 text-sm leading-relaxed text-brand-900">
                <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span>
                  There is no hidden model, no personality inference and no popularity ranking.
                  Anything a member cannot check does not belong in a suggestion.
                </span>
              </p>
            </div>
          </div>

          <CommunityWeights />
        </div>
      </section>

      {/* In real life */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <div className="grid gap-6 rounded-2xl border border-brand-200 bg-brand-50 p-6 sm:p-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-800">
              <MapPin aria-hidden="true" className="size-4" />
              In real life
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-brand-950 sm:text-3xl">
              The group chat is great. Meeting up is better.
            </h2>
            <p className="mt-2 max-w-2xl leading-relaxed text-brand-900/80">
              Say which city you are in, what you feel like doing and when you are free. Tribly
              shows who else is waiting for the same thing, and the meetups that already have a
              host, a public place and a time.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <ButtonLink href="/irl">Open IRL</ButtonLink>
              <ButtonLink href="/events?format=in_person" variant="outline">
                Browse meetups
              </ButtonLink>
            </div>
          </div>

          <ul className="flex flex-col gap-2 rounded-xl border border-brand-200 bg-white p-5 text-sm text-slate-700">
            <li className="flex items-start gap-2">
              <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-600" />
              Public places only - a home address is rejected.
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-600" />
              Real seat counts, first come, first served.
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-600" />
              A place in line is an interest, not a booking.
            </li>
          </ul>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto scroll-mt-24 w-full max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          What you can actually do today
        </h2>
        <p className="mt-2 max-w-2xl text-slate-600">
          Every capability below is implemented in this version of the product. Anything that is not
          built yet is listed further down instead of being hinted at.
        </p>

        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          {FEATURES.map((feature) => (
            <article
              key={feature.title}
              className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-brand-200"
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex size-9 items-center justify-center rounded-lg bg-brand-50 text-brand-800 ring-1 ring-brand-200">
                  <feature.icon aria-hidden="true" className="size-5" />
                </span>
                <h3 className="text-base font-semibold text-slate-900">{feature.title}</h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{feature.body}</p>
              <ul className="mt-3 flex flex-col gap-1.5">
                {feature.points.map((point) => (
                  <li key={point} className="flex items-start gap-2 text-sm text-slate-600">
                    <CheckCircle2
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-brand-600"
                    />
                    {point}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      {/* Scope transparency */}
      <section id="scope" className="scroll-mt-24 border-y border-slate-200 bg-white">
        <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-16 sm:px-6 lg:grid-cols-2">
          <div className="rounded-xl border border-brand-200 bg-brand-50 p-6">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-brand-900">
              <HandHeart aria-hidden="true" className="size-5" />
              What you can do today
            </h2>
            <ul className="mt-4 flex flex-col gap-2">
              {INCLUDED.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm text-brand-900/90">
                  <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
            <h2 className="text-lg font-semibold text-slate-900">
              What {APP_NAME} does not do (yet)
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              We would rather ship four complete journeys than ten half-finished ones.
            </p>
            <ul className="mt-4 flex flex-col gap-2">
              {DEFERRED.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm text-slate-600">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-slate-400" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Closing call to action */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <div className="relative isolate overflow-hidden rounded-2xl bg-slate-950 p-8 text-center text-white sm:p-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 animate-glow bg-[radial-gradient(40rem_20rem_at_50%_-6rem,rgba(0,201,80,0.35),transparent)]"
          />
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{APP_TAGLINE}</h2>
          <p className="mx-auto mt-2 max-w-2xl text-slate-300">
            Choose what you love, discover the people and communities who love it too, and start
            something together.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <ButtonLink href="/sign-up" size="lg">
              Create your account
              <ArrowRight aria-hidden="true" className="size-4" />
            </ButtonLink>
            <ButtonLink
              href="/discover"
              size="lg"
              variant="outline"
              className="border-white/25 bg-transparent text-white hover:border-white/40 hover:bg-white/10"
            >
              Look around
            </ButtonLink>
          </div>
        </div>
      </section>
    </div>
  );
}
