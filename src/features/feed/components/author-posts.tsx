import Link from "next/link";
import { Newspaper } from "lucide-react";
import { PostCard } from "@/features/feed/components/post-card";
import { searchAuthorPosts } from "@/features/feed/queries";
import { requestTime } from "@/lib/request-time";
import { pluralize } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { profileHref } from "@/lib/username";

/**
 * The posts a member has written, shown at the bottom of their profile.
 *
 * A server component so it can read straight through the RLS-scoped client and
 * never ship a post to a browser that the database would not have returned. The
 * page renders it inside its own `<Suspense>`, so a slow post query delays the
 * posts and not the profile above them.
 *
 * It is rendered with the real cards — the same `PostCard` the feed uses, with
 * its real like, comment and bookmark state — because a member's writing should
 * read exactly as it does everywhere else. A flattened, non-interactive preview
 * would be a second rendering of a post to keep in step with the first.
 */
export async function AuthorPosts({
  authorId,
  username,
  displayName,
  isSelf,
  page,
}: {
  authorId: string;
  /** The member's own handle, so pagination can build its own links. */
  username: string;
  displayName: string;
  isSelf: boolean;
  page: number;
}) {
  const result = await searchAuthorPosts(authorId, page);
  const renderedAt = requestTime();

  return (
    <section aria-labelledby="author-posts-heading" className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        {/*
          The tab above already names this section, so the visible heading is
          just the real count; the `<h2>` stays for the document outline and
          labels the section for assistive technology.
        */}
        <h2 id="author-posts-heading" className="sr-only">
          Posts
        </h2>
        {!result.failed ? (
          <>
            <span className="shrink-0 text-sm text-slate-500">
              {pluralize(result.total, "post")}
            </span>
            <span aria-hidden="true" className="h-px flex-1 bg-slate-200" />
          </>
        ) : null}
      </div>

      {result.failed ? (
        <Alert tone="error" title="We could not load these posts">
          <p>Refresh the page to try again.</p>
        </Alert>
      ) : result.items.length === 0 ? (
        <EmptyState
          icon={
            <span className="flex size-11 items-center justify-center rounded-full bg-brand-50 text-brand-700 ring-1 ring-brand-200">
              <Newspaper aria-hidden="true" className="size-5" />
            </span>
          }
          title={isSelf ? "You have not posted yet" : `${displayName} has not posted yet`}
          description={
            isSelf ? (
              <>
                Posts you write show up here and in the feed. The composer on{" "}
                <Link href="/feed" className="font-medium text-brand-800 underline">
                  the feed
                </Link>{" "}
                is where to start.
              </>
            ) : (
              "Nothing has been shared here yet."
            )
          }
          action={
            isSelf ? (
              <ButtonLink href="/feed#composer">Write your first post</ButtonLink>
            ) : null
          }
        />
      ) : (
        <>
          <ul className="flex flex-col gap-4">
            {result.items.map((post) => (
              <li key={post.id}>
                <PostCard post={post} renderedAt={renderedAt} />
              </li>
            ))}
          </ul>

          <Pagination
            page={result.page}
            totalPages={result.totalPages}
            hrefFor={(target) => `${profileHref(username)}?page=${target}`}
          />
        </>
      )}
    </section>
  );
}