import { Suspense } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { joinCircleByTokenAction } from "@/features/circles/actions";
import { getCirclePreviewByToken } from "@/features/circles/queries";
import { circleMemberSummary } from "@/features/circles/rules";
import { circleShareTokenSchema } from "@/features/circles/schemas";
import { CONNECTIONS_HREF } from "@/features/friends/rules";
import { circleIconEmoji } from "@/lib/labels";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/feedback";
import { SubmitButton } from "@/components/ui/submit-button";

/**
 * /connections/circles/join/[code] — the page an invite link opens.
 *
 * The token is the only input. `circle_preview_by_token` shows just enough to
 * decide — name, line, colour, symbol and a real member count — and never the
 * owner's identity or the roster. Joining calls `join_circle_by_token`, which
 * re-derives the joiner from `auth.uid()` and is idempotent, so opening the link
 * twice simply takes the member back to the circle.
 *
 * The proxy sends an unsigned visitor to `/login?next=…`, so this page only ever
 * renders for a signed-in member; the guard below repeats that decision for the
 * render, because the proxy is a convenience.
 */

type Params = Promise<{ code: string }>;
type SearchParams = Promise<{ notice?: string | string[]; error?: string | string[] }>;

export default function CircleJoinPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<CircleJoinFallback />}>
      <CircleJoinScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CircleJoinScreen({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { code } = await params;

  const viewer = await requireViewer(`/connections/circles/join/${code}`);
  if (viewer.status === "setup-required") return <SetupNotice area="Circle invitations" />;

  const parsed = circleShareTokenSchema.safeParse(decodeURIComponent(code));
  const [preview, feedback] = await Promise.all([
    parsed.success ? getCirclePreviewByToken(parsed.data) : Promise.resolve(null),
    searchParams.then(productFeedbackFromSearchParams),
  ]);

  if (!preview) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-8 sm:px-6">
        {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">
            This invite link is not valid
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            It may have been replaced by the circle&rsquo;s owner, or it may be incomplete. Ask for
            a fresh link, or look at the circles you are already in.
          </p>
          <Link
            href={CONNECTIONS_HREF}
            className="mt-5 inline-flex text-sm font-medium text-brand-700 hover:text-brand-800 hover:underline"
          >
            Back to Connections
          </Link>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-8 sm:px-6">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-start gap-4">
          <span
            aria-hidden="true"
            className="flex size-16 shrink-0 items-center justify-center rounded-full text-3xl shadow-xs ring-1 ring-black/5"
            style={{
              backgroundColor: preview.color,
              backgroundImage:
                "linear-gradient(145deg, rgba(255,255,255,0.18), rgba(0,0,0,0.08))",
            }}
          >
            {circleIconEmoji(preview.icon)}
          </span>

          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">{preview.name}</h1>
            {preview.description ? (
              <p className="text-sm leading-relaxed text-slate-600">{preview.description}</p>
            ) : null}
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
              <Users aria-hidden="true" className="size-3.5" />
              {circleMemberSummary(preview.memberCount)}
            </p>
          </div>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-slate-600">
          You have been invited to this circle. Joining adds you to its chat and its shared album,
          where everyone in the circle can read what you post.
        </p>

        <form action={joinCircleByTokenAction} className="mt-5 flex flex-wrap items-center gap-3">
          <input type="hidden" name="token" value={parsed.success ? parsed.data : ""} />
          <SubmitButton pendingLabel="Joining…">Join circle</SubmitButton>
          <Link
            href={CONNECTIONS_HREF}
            className="text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            Not now
          </Link>
        </form>

        <p className="mt-4 text-xs text-slate-500">
          Only a signed-in Tribly member can join, so this link is safe to send as a message.
        </p>
      </section>
    </div>
  );
}

function CircleJoinFallback() {
  return (
    <div className="mx-auto w-full max-w-lg">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-4">
          <Skeleton className="size-16 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-52" />
          </div>
        </div>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-10 w-32 rounded-lg" />
      </div>
    </div>
  );
}
