import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, Compass, Plus, UserRoundCheck, Users } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { getOwnProfileDetail } from "@/features/profiles/queries";
import { profileCompleteness } from "@/features/profiles/rules";
import { MemberCard } from "@/features/profiles/components/member-card";
import { searchProfiles } from "@/features/discovery/queries";
import { TribeCard } from "@/features/tribes/components/tribe-card";
import { TribeInvitationList } from "@/features/tribes/components/tribe-invitation-list";
import { getMyTribeInvitations, searchTribes } from "@/features/tribes/queries";
import { SessionCard } from "@/features/sessions/components/session-card";
import { EMPTY_SESSION_FILTERS } from "@/features/sessions/filters";
import { searchSessions } from "@/features/sessions/queries";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

const PREVIEW_LIMIT = 3;

export default function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <DashboardScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function DashboardScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const viewer = await requireViewer("/dashboard");
  if (viewer.status === "setup-required") return <SetupNotice area="The dashboard" />;

  const [own, tribes, joined, hosting, members, invitations] = await Promise.all([
    getOwnProfileDetail(),
    searchTribes({ q: null, category: null, tags: [], membership: "joined", sort: "newest", page: 1 }),
    searchSessions({ ...EMPTY_SESSION_FILTERS, when: "joined" }),
    searchSessions({ ...EMPTY_SESSION_FILTERS, when: "hosting" }),
    searchProfiles({
      q: null,
      interests: [],
      role: null,
      experience: null,
      goals: [],
      skills: [],
      city: null,
      page: 1,
    }),
    getMyTribeInvitations(),
  ]);

  const feedback = productFeedbackFromSearchParams(params);
  const profile = own.status === "found" ? own.profile : null;
  const firstName = profile?.displayName.split(" ")[0] ?? "there";

  const completeness = profile
    ? profileCompleteness({
        primaryRole: profile.primaryRole,
        experienceLevel: profile.experienceLevel,
        bio: profile.bio,
        interests: profile.interests,
        collaborationGoals: profile.collaborationGoals,
        skillCount: profile.skillIds.length,
      })
    : null;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1 max-w-2xl text-slate-600">
            Your communities, your sessions and the members you have the most in common with.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/sessions/new">
            <Plus aria-hidden="true" className="size-4" />
            Host a session
          </ButtonLink>
          <ButtonLink href="/tribes/new" variant="outline">
            <Users aria-hidden="true" className="size-4" />
            Start a community
          </ButtonLink>
        </div>
      </header>

      {completeness ? (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-5">
            <div className="min-w-56 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-slate-800">Profile strength</p>
                <Badge tone={completeness.isComplete ? "brand" : "warning"}>
                  {completeness.completed} of {completeness.total}
                </Badge>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-brand-600"
                  style={{ width: `${completeness.percent}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {completeness.isComplete
                  ? "A complete profile makes it obvious why someone should reach out."
                  : `Still to do: ${completeness.missing.join(", ")}.`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <ButtonLink
                href={completeness.isComplete ? "/settings/profile" : "/onboarding"}
                variant={completeness.isComplete ? "outline" : "primary"}
                size="sm"
              >
                <UserRoundCheck aria-hidden="true" className="size-4" />
                {completeness.isComplete ? "Edit profile" : "Finish profile"}
              </ButtonLink>
              {profile ? (
                <ButtonLink href={`/members/${profile.username}`} variant="ghost" size="sm">
                  View public profile
                </ButtonLink>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <TribeInvitationList invitations={invitations} />

      <DashboardSection
        title="Your communities"
        description="Communities you already belong to."
        href="/tribes?membership=joined"
        linkLabel="All your communities"
        icon={<Users aria-hidden="true" className="size-5 text-brand-700" />}
      >
        {tribes.items.length === 0 ? (
          <EmptyLine>
            You have not joined a community yet.{" "}
            <Link href="/tribes" className="font-medium text-brand-800 underline">
              Browse the directory
            </Link>
            .
          </EmptyLine>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tribes.items.slice(0, PREVIEW_LIMIT).map((tribe) => (
              <li key={tribe.id}>
                <TribeCard tribe={tribe} />
              </li>
            ))}
          </ul>
        )}
      </DashboardSection>

      <DashboardSection
        title="Sessions you are joining"
        description="Coworking sessions with a seat reserved for you."
        href="/sessions?when=joined"
        linkLabel="All joined sessions"
        icon={<CalendarClock aria-hidden="true" className="size-5 text-brand-700" />}
      >
        {joined.items.length === 0 ? (
          <EmptyLine>
            You have not joined a session yet.{" "}
            <Link href="/sessions" className="font-medium text-brand-800 underline">
              Find one to join
            </Link>
            .
          </EmptyLine>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {joined.items.slice(0, PREVIEW_LIMIT).map((session) => (
              <li key={session.id}>
                <SessionCard session={session} />
              </li>
            ))}
          </ul>
        )}
      </DashboardSection>

      {hosting.items.length > 0 ? (
        <DashboardSection
          title="Sessions you host"
          description="You set the time and the seats."
          href="/sessions?when=hosting"
          linkLabel="All hosted sessions"
          icon={<CalendarClock aria-hidden="true" className="size-5 text-brand-700" />}
        >
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {hosting.items.slice(0, PREVIEW_LIMIT).map((session) => (
              <li key={session.id}>
                <SessionCard session={session} />
              </li>
            ))}
          </ul>
        </DashboardSection>
      ) : null}

      <DashboardSection
        title="People who share your interests"
        description="Ordered by the interests you actually have in common — never by an unexplained ranking."
        href="/discover"
        linkLabel="Open discovery"
        icon={<Compass aria-hidden="true" className="size-5 text-brand-700" />}
      >
        {members.items.length === 0 ? (
          <EmptyLine>
            No other members are listed yet.{" "}
            <Link href="/account/edit" className="font-medium text-brand-800 underline">
              Make sure your own profile is listed
            </Link>
            .
          </EmptyLine>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {members.items.slice(0, PREVIEW_LIMIT).map((member) => (
              <li key={member.id}>
                <MemberCard profile={member} showShared />
              </li>
            ))}
          </ul>
        )}
      </DashboardSection>
    </div>
  );
}

function DashboardSection({
  title,
  description,
  href,
  linkLabel,
  icon,
  children,
}: {
  title: string;
  description: string;
  href: string;
  linkLabel: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-slate-900">
            {icon}
            {title}
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">{description}</p>
        </div>
        <Link
          href={href}
          className="inline-flex items-center gap-1 text-sm font-medium text-brand-800 underline"
        >
          {linkLabel}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      {children}
    </section>
  );
}

function EmptyLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-slate-300 bg-white/60 px-4 py-6 text-sm text-slate-600">
      {children}
    </p>
  );
}

function DashboardFallback() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="h-56 w-full rounded-xl" />
      <Skeleton className="h-56 w-full rounded-xl" />
    </div>
  );
}
