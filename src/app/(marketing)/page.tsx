import {
  CalendarClock,
  CheckCircle2,
  Compass,
  HandHeart,
  Lock,
  MessagesSquare,
  Repeat,
  ShieldCheck,
  UserRoundCheck,
  Users,
} from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { APP_NAME, APP_TAGLINE, PRIMARY_ROLES } from "@/lib/constants";

const PROBLEMS = [
  {
    title: "Momentum dies in private",
    body: "Learning and building alone means long stretches with nobody to review your work, ask a hard question, or notice when you stop showing up.",
  },
  {
    title: "Big networks are not communities",
    body: "Feeds and follower counts reward broadcasting. They do not help you find five people who care about the same stack as you.",
  },
  {
    title: "Events are one-offs",
    body: "You meet someone useful at a meetup and then nothing happens, because there is no lightweight place to keep working together.",
  },
];

const STEPS = [
  {
    icon: UserRoundCheck,
    title: "Describe what you are working on",
    body: "Pick your role, skills, interests and the kind of collaboration you are looking for. You choose whether you appear in discovery at all.",
  },
  {
    icon: Compass,
    title: "Find people in your corner of tech",
    body: "Filter by skill, role, interest, collaboration goal and city. Results show how much you have in common with a transparent, explainable rule.",
  },
  {
    icon: Users,
    title: "Join a tribe that stays small",
    body: "Tribes are focused communities — a stack, a discipline, a practice. Public tribes open instantly; private tribes approve requests.",
  },
  {
    icon: Repeat,
    title: "Keep showing up",
    body: "Join coworking sessions: pair programming, code review, study groups, portfolio feedback, or an in-person work afternoon.",
  },
];

const FEATURES = [
  {
    icon: Compass,
    title: "Discovery with filters that mean something",
    body: "Search by name or bio, then narrow by role, experience, skills, interests and collaboration goals. Ordering puts members who share your skills and goals first — you can see exactly why someone ranks above someone else.",
    points: [
      "Server-side filtering and pagination, not a full table scan in the browser",
      "Empty states that tell you which filter removed the results",
      "Members can opt out of discovery entirely, so nobody is listed by surprise",
    ],
  },
  {
    icon: Users,
    title: "Tech tribes with real ownership rules",
    body: "Every tribe has an owner, optional moderators and members. Membership, roles and join requests are enforced in the database, so a member cannot promote themselves or edit a tribe they do not own.",
    points: [
      "Public tribes: instant join. Private tribes: request, approve, reject",
      "Moderators can approve requests and remove members; only the owner can change roles",
      "Ownership is transferred deliberately — a tribe can never be left without an owner",
    ],
  },
  {
    icon: CalendarClock,
    title: "Coworking sessions with honest capacity",
    body: "Host an online or in-person session with a capacity and a duration. Joining is atomic in the database, so a session can never oversell its last seat.",
    points: [
      "Seats left are computed from actual participation, not a cached guess",
      "Meeting links are readable only by the host and joined participants",
      "Times are stored as exact instants and shown in each member's own time zone",
    ],
  },
  {
    icon: ShieldCheck,
    title: "Trust and safety you can see",
    body: "Report a profile, tribe or session, and block a member so they disappear from your discovery results and cannot interact with you again.",
    points: [
      "Reports are private to you — no other member can read them",
      "Blocking is enforced in the database policies, not just in the interface",
      "In-person sessions are nudged towards public venues instead of home addresses",
    ],
  },
];

const INCLUDED = [
  "Email and password accounts with email confirmation and password recovery",
  "Professional profiles: role, experience, skills, interests, collaboration goals, links, optional city",
  "Profile visibility control: listed, unlisted, or private",
  "People discovery with relevance you can explain",
  "Tech tribes with ownership, moderation and join requests",
  "Coworking sessions: create, join, leave, cancel, with capacity limits",
  "Reporting and blocking",
];

const DEFERRED = [
  "Real-time chat and direct messages",
  "Notifications and email digests",
  "Payments, tickets and paid memberships",
  "Automated matching presented as artificial intelligence",
  "Profile photos and file uploads",
  "Calendar sync and reminders",
  "Native mobile applications",
  "Arabic and right-to-left layouts",
];

export default function LandingPage() {
  return (
    <div className="flex flex-col">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_30rem_at_50%_-10rem,rgba(16,185,129,0.12),transparent)]"
        />
        <div className="relative mx-auto grid w-full max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:py-24">
          <div className="flex flex-col items-start gap-6">
            <h1 className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight text-slate-900 sm:text-5xl">
              {APP_TAGLINE}
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-slate-600">
              {APP_NAME} helps developers, designers, freelancers and independent builders find a
              small group of people who work on what you work on — then keep meeting them.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <ButtonLink href="/sign-up" size="lg">
                Create your account
              </ButtonLink>
              <ButtonLink href="/login" size="lg" variant="outline">
                Sign in
              </ButtonLink>
            </div>

            <p className="flex items-center gap-2 text-sm text-slate-500">
              <Lock aria-hidden="true" className="size-4 text-brand-700" />
              Your profile is private until you choose to appear in discovery.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Who it is for
            </h2>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {PRIMARY_ROLES.map((role) => (
                <li key={role.value} className="flex items-center gap-2 text-sm text-slate-700">
                  <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-brand-600" />
                  {role.label}
                </li>
              ))}
            </ul>
            <div className="mt-6 rounded-lg border border-slate-200 bg-white p-4">
              <p className="flex items-start gap-2 text-sm text-slate-600">
                <MessagesSquare aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-700" />
                <span>
                  {APP_NAME} is <strong className="font-semibold text-slate-800">not</strong> a feed,
                  a follower graph or a job board. There is no algorithmic ranking of people and no
                  engagement scoring.
                </span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Problem */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="max-w-2xl text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          The problem is not a lack of information. It is a lack of people.
        </h2>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {PROBLEMS.map((problem) => (
            <article key={problem.title} className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-base font-semibold text-slate-900">{problem.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{problem.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="border-y border-slate-200 bg-white">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            How {APP_NAME} works
          </h2>
          <p className="mt-2 max-w-2xl text-slate-600">
            Four steps, in this order. Each one exists because it makes the next one useful.
          </p>

          <ol className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                <div className="flex items-center gap-3">
                  <span className="inline-flex size-9 items-center justify-center rounded-lg bg-brand-700 text-white">
                    <step.icon aria-hidden="true" className="size-5" />
                  </span>
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Step {index + 1}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-semibold text-slate-900">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          What you can actually do today
        </h2>
        <p className="mt-2 max-w-2xl text-slate-600">
          Every capability below is implemented in this version of the product. Anything that is not
          built yet is listed further down instead of being hinted at.
        </p>

        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          {FEATURES.map((feature) => (
            <article key={feature.title} className="rounded-xl border border-slate-200 bg-white p-5">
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
      <section id="scope" className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-16 sm:px-6 lg:grid-cols-2">
          <div className="rounded-xl border border-brand-200 bg-brand-50 p-6">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-brand-900">
              <HandHeart aria-hidden="true" className="size-5" />
              In this first version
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
            <h2 className="text-lg font-semibold text-slate-900">Deliberately not built yet</h2>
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
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Find your people. Build your skills. Grow together.
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-slate-600">
            Create a profile, join a tribe that matches what you are learning, and put a coworking
            session in your calendar this week.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <ButtonLink href="/sign-up" size="lg">
              Create your account
            </ButtonLink>
            <ButtonLink href="/tribes" size="lg" variant="outline">
              Browse tribes
            </ButtonLink>
          </div>
        </div>
      </section>
    </div>
  );
}
