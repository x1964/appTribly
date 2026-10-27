import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Pencil } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { PostCard } from "@/features/feed/components/post-card";
import { PostForm } from "@/features/feed/components/post-form";
import { getPostById, getPostComments } from "@/features/feed/queries";
import { requestTime } from "@/lib/request-time";
import { searchTribes } from "@/features/tribes/queries";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<
  RawSearchParams & { notice?: string; error?: string; edit?: string }
>;

export default function PostPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<PostFallback />}>
      <PostScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PostScreen({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const viewer = await requireViewer(`/feed/${id}`);
  if (viewer.status === "setup-required") return <SetupNotice area="This post" />;

  // RLS decides whether this post exists as far as this member is concerned: a
  // post that is hidden by a policy is indistinguishable from one that was never
  // written, which is exactly the right behaviour for a blocked or private
  // profile.
  const post = await getPostById(id);
  if (!post) notFound();

  const [comments, myTribes] = await Promise.all([
    getPostComments(post.id),
    searchTribes({
      q: null,
      category: null,
      membership: "joined",
      sort: "name",
      page: 1,
    }),
  ]);

  const feedback = productFeedbackFromSearchParams(query);
  const editOpen = query.edit === "1";

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8 sm:px-6">
      <h1 className="sr-only">Post</h1>

      <Link
        href="/feed"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to the feed
      </Link>

      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <PostCard post={post} renderedAt={requestTime()} detail comments={comments} />

      {post.isAuthor ? (
        <Card>
          <CardHeader className="pb-0">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Pencil aria-hidden="true" className="size-4 text-brand-700" />
              Your post
            </CardTitle>
          </CardHeader>
          <CardContent>
            <details open={editOpen}>
              <summary className="cursor-pointer text-sm font-medium text-slate-800">
                Edit this post
              </summary>
              <div className="mt-3">
                <PostForm
                  mode="edit"
                  postId={post.id}
                  defaults={{
                    content: post.content,
                    tribeId: post.tribeId ?? "",
                    focusMinutes: post.focusDurationMinutes,
                    audience: post.audience,
                    commentsDisabled: post.commentsDisabled,
                    images: post.images.map((image) => ({
                      id: image.id,
                      url: image.url,
                    })),
                  }}
                  tribeOptions={myTribes.items.map((tribe) => ({
                    value: tribe.id,
                    label: tribe.name,
                  }))}
                  lockedCommunity={
                    post.tribeId
                      ? { id: post.tribeId, name: post.tribeName ?? "Community" }
                      : undefined
                  }
                  compact
                />
              </div>
            </details>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function PostFallback() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Skeleton className="h-5 w-36" />
      <Skeleton className="h-48 w-full rounded-xl" />
      <Skeleton className="h-32 w-full rounded-xl" />
    </div>
  );
}
