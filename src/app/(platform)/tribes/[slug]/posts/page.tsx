import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { PostCard } from "@/features/feed/components/post-card";
import { PostComposer } from "@/features/feed/components/post-composer";
import { searchTribePosts } from "@/features/feed/queries";
import { TribeAccessNotice } from "@/features/tribes/components/tribe-access-notice";
import { CommunitySectionHeading } from "@/features/tribes/components/community-section-heading";
import { getTribeBySlug } from "@/features/tribes/queries";
import { isActiveMember } from "@/features/tribes/rules";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { requestTime } from "@/lib/request-time";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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

  const result = await searchTribePosts(tribe.id, page);
  const renderedAt = requestTime();
  const base = `/tribes/${tribe.slug}/posts`;
  const feedback = productFeedbackFromSearchParams(query);

  return (
    <div className="flex flex-col gap-4">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <CommunitySectionHeading
        icon={MessageSquare}
        title="Discussion"
        description="Posts stay inside this community by default. Its owner or an admin can publish one to the global feed."
        action={
          result.failed ? undefined : (
            <Badge tone="neutral">
              {result.total} {result.total === 1 ? "post" : "posts"}
            </Badge>
          )
        }
      />

      {viewer.profile ? (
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
      )}

      {result.failed ? (
        <Alert tone="error">We could not load these posts. Refresh the page to try again.</Alert>
      ) : result.items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <MessageSquare aria-hidden="true" className="size-6 text-slate-400" />
            <p className="text-sm font-medium text-slate-700">No posts in this community yet</p>
            <p className="max-w-sm text-sm text-slate-500">
              Write the first one above: a question, a plan, or something you made.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {result.items.map((post) => (
            <li key={post.id}>
              <PostCard
                post={post}
                renderedAt={renderedAt}
                returnTo={page > 1 ? `${base}?page=${page}` : base}
              />
            </li>
          ))}
        </ul>
      )}

      {result.totalPages > 1 ? (
        <nav aria-label="Post pages" className="flex items-center justify-between gap-3">
          {page > 1 ? (
            <Link
              href={`${base}?page=${page - 1}`}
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
              href={`${base}?page=${page + 1}`}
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
