import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, CalendarDays, MessageSquare, Newspaper } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { PostCard } from "@/features/feed/components/post-card";
import { PostComposer } from "@/features/feed/components/post-composer";
import { SwipeArchiveRefresh } from "@/features/feed/components/swipe-archive-refresh";
import { searchTribePosts } from "@/features/feed/queries";
import { tribePostsView, type TribePostsView } from "@/features/feed/rules";
import { SessionCard } from "@/features/sessions/components/session-card";
import { getCommunitySessions } from "@/features/sessions/queries";
import { TribeAccessNotice } from "@/features/tribes/components/tribe-access-notice";
import { CommunitySectionHeading } from "@/features/tribes/components/community-section-heading";
import { getTribeBySlug } from "@/features/tribes/queries";
import { isActiveMember } from "@/features/tribes/rules";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { requestTime } from "@/lib/request-time";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

/**
 * Posts shared inside one community.
 *
 * RLS already hides a private or password community's posts from non-members, but
 * this page says why instead of drawing an empty feed. The composer is the same
 * one the main feed uses, pinned to this community, so a post written here is
 * stored with `posts.tribe_id` and reads through the same `v_post_feed`.
 */

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

function pageNumber(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export default function TribePostsPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<TribePostsFallback />}>
      <TribePostsScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function TribePostsScreen({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const page = pageNumber(query.page);
  const view = tribePostsView(query.view);

  const viewer = await requireViewer(`/tribes/${slug}/posts`);
  if (viewer.status === "setup-required") return <SetupNotice area="Community posts" />;

  const tribe = await getTribeBySlug(slug);
  if (!tribe) notFound();

  if (!isActiveMember(tribe.viewerRole, tribe.viewerStatus)) {
    return (
      <TribeAccessNotice
        tribeId={tribe.id}
        visibility={tribe.visibility}
        viewerRole={tribe.viewerRole}
        viewerStatus={tribe.viewerStatus}
        area="The posts"
      />
    );
  }

  const result = await searchTribePosts(tribe.id, page, view);
  const upcomingEvents =
    view === "posts" && page === 1 ? await getCommunitySessions(tribe.id, "upcoming", 4) : null;
  const renderedAt = requestTime();
  const base = `/tribes/${tribe.slug}/posts`;
  const feedback = productFeedbackFromSearchParams(query);

  return (
    // Same reading width as the main feed (`max-w-2xl`): post cards are a
    // text surface, and stretching them to the workspace's 6xl leaves a
    // ragged line length on desktop.
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <nav
        aria-label="Post views"
        className="inline-flex w-fit flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1"
      >
        {(
          [
            { id: "posts", label: "Posts", icon: Newspaper, href: base },
            { id: "archived", label: "Archived", icon: Archive, href: `${base}?view=archived` },
          ] satisfies { id: TribePostsView; label: string; icon: typeof Newspaper; href: string }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = view === tab.id;
          return (
            <Link
              key={tab.id}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-sm leading-5 font-medium text-brand-800 shadow-xs ring-1 ring-slate-200"
                  : "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm leading-5 font-medium text-neutral-900 transition-colors hover:bg-white/70"
              }
            >
              <Icon aria-hidden="true" className="size-4" />
              {tab.label}
            </Link>
          );
        })}
      </nav>

      {view === "posts" ? (
        viewer.profile ? (
          <PostComposer
            viewer={{
              displayName: viewer.profile.display_name,
              username: viewer.profile.username,
              avatarUrl: avatarPublicUrl(viewer.profile.avatar_path),
            }}
            tribeOptions={[{ value: tribe.id, label: tribe.name }]}
            community={{ id: tribe.id, name: tribe.name }}
          />
        ) : (
          <Alert tone="info" title="Finish your profile before you post">
            <p>
              A post is attached to your profile, so Tribly needs it first.{" "}
              <Link href="/onboarding" className="font-medium underline">
                Continue setup
              </Link>
              .
            </p>
          </Alert>
        )
      ) : null}

      {upcomingEvents && !upcomingEvents.failed && upcomingEvents.items.length > 0 ? (
        <section aria-labelledby="upcoming-events-heading" className="flex flex-col gap-3">
          <CommunitySectionHeading
            icon={CalendarDays}
            title="Upcoming events"
            action={
              <ButtonLink href={`/tribes/${tribe.slug}/events`} size="sm">
                See all
              </ButtonLink>
            }
          />
          <ul className="grid gap-3 sm:grid-cols-2">
            {upcomingEvents.items.map((event) => (
              <li key={event.id}>
                <SessionCard session={event} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {result.failed ? (
        result.missingMigration ? (
          <Alert tone="warning" title="The archive view needs a database update">
            <p>
              This build can show a community&apos;s archived posts, but the project has not
              applied <code className="font-mono text-[0.9em]">{result.missingMigration}</code>{" "}
              yet. Apply that migration to turn this view on.
            </p>
          </Alert>
        ) : (
          <Alert tone="error">We could not load these posts. Refresh the page to try again.</Alert>
        )
      ) : result.items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            {view === "archived" ? (
              <Archive aria-hidden="true" className="size-6 text-slate-400" />
            ) : (
              <MessageSquare aria-hidden="true" className="size-6 text-slate-400" />
            )}
            <p className="text-sm font-medium text-slate-700">
              {view === "archived"
                ? "No archived posts in this community"
                : "No posts in this community yet"}
            </p>
            <p className="max-w-sm text-sm text-slate-500">
              {view === "archived"
                ? "Posts you archive from this community collect here until you restore them."
                : "Write the first one above: a question, a plan, or something you made."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {result.items.map((post) => {
            const returnTo =
              page > 1
                ? `${base}?page=${page}${view === "archived" ? "&view=archived" : ""}`
                : view === "archived"
                  ? `${base}?view=archived`
                  : base;
            const card = (
              <PostCard post={post} renderedAt={renderedAt} returnTo={returnTo} />
            );
            // Swipe-to-archive only makes sense on the live list: the Archived
            // view's rows are already archived, and restoring is a menu action.
            return (
              <li key={post.id}>
                {view === "posts" && !post.isAuthor ? (
                  <SwipeArchiveRefresh postId={post.id}>{card}</SwipeArchiveRefresh>
                ) : (
                  card
                )}
              </li>
            );
          })}
        </ul>
      )}

      {result.totalPages > 1 ? (
        <nav aria-label="Post pages" className="flex items-center justify-between gap-3">
          {page > 1 ? (
            <Link
              href={`${base}?page=${page - 1}${view === "archived" ? "&view=archived" : ""}`}
              className="text-sm font-medium text-brand-700 hover:text-brand-800"
            >
              Newer posts
            </Link>
          ) : (
            <span />
          )}
          <span className="text-xs text-slate-500">
            Page {page} of {result.totalPages}
          </span>
          {page < result.totalPages ? (
            <Link
              href={`${base}?page=${page + 1}${view === "archived" ? "&view=archived" : ""}`}
              className="text-sm font-medium text-brand-700 hover:text-brand-800"
            >
              Older posts
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}

function TribePostsFallback() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}
