import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Info, LockKeyhole } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { deleteCircleAction } from "@/features/circles/actions";
import { getCircleDetail } from "@/features/circles/queries";
import { circleMemberSummary } from "@/features/circles/rules";
import { FRIENDS_HREF } from "@/features/friends/rules";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { circleIconEmoji } from "@/lib/labels";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { SubmitButton } from "@/components/ui/submit-button";
import type { RawSearchParams } from "@/features/discovery/filters";

/**
 * /friends/circles/[id] — one private circle.
 *
 * The read model already scopes the row to its owner: a circle that belongs to
 * somebody else is indistinguishable from one that does not exist, and the route
 * answers 404. This page draws the members and offers the only other write the
 * feature has — deleting the circle.
 *
 * Membership is fixed at creation in this version. There is no add/remove
 * control because the corresponding function does not exist yet; the page says
 * so rather than showing a button that would fail.
 */

type Params = Promise<{ id: string }>;
type SearchParams = Promise<RawSearchParams>;

export default function CirclePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<CircleFallback />}>
      <CircleScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CircleScreen({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const viewer = await requireViewer(`${FRIENDS_HREF}/circles/${id}`);
  if (viewer.status === "setup-required") notFound();

  const circle = await getCircleDetail(id);
  if (!circle) notFound();

  const feedback = productFeedbackFromSearchParams(query);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <Link
        href={FRIENDS_HREF}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to Connections
      </Link>

      <header className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
        <div
          aria-hidden="true"
          className="flex size-44 shrink-0 flex-col items-center justify-center rounded-full p-5 text-center text-white shadow-sm ring-1 ring-black/5 sm:size-52"
          style={{
            backgroundColor: circle.color,
            backgroundImage:
              "linear-gradient(145deg, rgba(255,255,255,0.18), rgba(0,0,0,0.08))",
          }}
        >
          <span className="text-4xl leading-none sm:text-5xl">{circleIconEmoji(circle.icon)}</span>
          <span className="mt-2 line-clamp-2 max-w-full break-words text-base font-semibold leading-tight sm:text-lg">
            {circle.name}
          </span>
          <span className="mt-1 text-[11px] font-medium text-white/85 sm:text-xs">
            {circleMemberSummary(circle.memberCount)}
          </span>
        </div>

        <div className="min-w-0 text-center sm:text-start">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
            Your circle
          </p>
          <h1 className="mt-1 break-words text-2xl font-semibold tracking-tight text-slate-900">
            {circle.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{circleMemberSummary(circle.memberCount)}.</p>
          <p className="mt-3 flex items-start justify-center gap-1.5 text-sm text-slate-600 sm:justify-start">
            <LockKeyhole aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-500" />
            <span>
              Only you can see this circle. The friends in it were not notified, and it does not
              appear on their profiles.
            </span>
          </p>
        </div>
      </header>

      <section aria-labelledby="circle-members-heading" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="circle-members-heading" className="text-lg font-semibold text-slate-900">
            Members
          </h2>
          <p className="text-sm text-slate-500">{circleMemberSummary(circle.memberCount)}</p>
        </div>

        <ul className="grid gap-2 sm:grid-cols-2">
          {circle.members.map((member) => (
            <li
              key={member.memberId}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs"
            >
              <Avatar name={member.displayName} src={member.avatarUrl} size="md" />
              <div className="min-w-0 flex-1">
                <Link
                  href={`/members/${member.username}`}
                  className="block truncate text-sm font-medium text-slate-900 hover:text-brand-800 hover:underline"
                >
                  {member.displayName}
                </Link>
                <p className="truncate text-xs text-slate-500">@{member.username}</p>
              </div>
              {member.isOwner ? <Badge tone="brand">You</Badge> : null}
            </li>
          ))}
        </ul>
      </section>

      <p className="flex items-start gap-1.5 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-500">
        <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        Membership is fixed when a circle is created in this version. To change who is in it,
        create a new circle with the friends you want and delete this one.
      </p>

      <section
        aria-labelledby="delete-circle-heading"
        className="rounded-xl border border-red-200 bg-red-50/60 p-4"
      >
        <h2 id="delete-circle-heading" className="text-base font-semibold text-slate-900">
          Delete this circle
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          This removes the grouping and its member list. It never removes a friendship, and the
          friends in it are not told.
        </p>

        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-medium text-red-700 hover:text-red-800">
            Show the delete control
          </summary>
          <form action={deleteCircleAction} className="mt-3">
            <input type="hidden" name="circleId" value={circle.id} />
            <SubmitButton variant="danger" pendingLabel="Deleting…">
              Delete permanently
            </SubmitButton>
          </form>
        </details>
      </section>

      <div>
        <ButtonLink href={FRIENDS_HREF} variant="outline">
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to Connections
        </ButtonLink>
      </div>
    </div>
  );
}

function CircleFallback() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <Skeleton className="h-4 w-40" />
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <Skeleton className="size-44 shrink-0 rounded-full sm:size-52" />
        <div className="flex w-full flex-col gap-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
      <Skeleton className="h-6 w-32" />
      <div className="grid gap-2 sm:grid-cols-2">
        {[0, 1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-16 w-full rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-28 w-full rounded-xl" />
    </div>
  );
}
