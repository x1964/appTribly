import Link from "next/link";
import { Globe } from "lucide-react";
import { PostActionsMenu } from "@/features/feed/components/post-actions-menu";
import { PostContent } from "@/features/feed/components/post-content";
import { PostEngagement } from "@/features/feed/components/post-engagement";
import { PostFocusTimer } from "@/features/feed/components/post-focus-timer";
import { PostImages } from "@/features/feed/components/post-images";
import { PostTimestamp } from "@/features/feed/components/post-timestamp";
import { postPath } from "@/features/feed/rules";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { POST_AUDIENCE_LABEL } from "@/lib/constants";
import { requestTime } from "@/lib/request-time";
import type { PostCommentsResult } from "@/features/feed/queries";
import type { FeedPost } from "@/types/domain";

/**
 * One post in the feed.
 *
 * Everything it shows comes from the row: the author, the real like and comment
 * counts, the real topic tags. There is no engagement placeholder and no
 * "sponsored" slot. A missing author (a profile the viewer may not read) is shown
 * as such instead of being silently dropped.
 *
 * The byline is the name plus the handle, time and audience pill. It deliberately
 * does not restate the author's role or city on every post — those belong on the
 * profile — so the feed stays scannable and a post never turns into a résumé.
 *
 * The green "Everyone" badge is the post's audience. Every feed post is visible
 * to signed-in members, so it is a constant (`POST_AUDIENCE_LABEL`) rather than
 * a stored field for now — see the constant for what it would take to make it
 * real. Sharing lives in the actions menu; the footer keeps the like, comment
 * and save controls.
 *
 * `detail` renders the post on its own page: the text is not collapsed and the
 * heading level is higher, because there it is the page subject. `comments` does
 * the same job for the thread underneath — pass the comments a page already read
 * and the thread opens with them, rather than fetching what it was just given.
 */
export function PostCard({
  post,
  tagLabels,
  detail = false,
  comments,
}: {
  post: FeedPost;
  /** Catalogue slug → human name, so a tag reads "Next.js" rather than "nextjs". */
  tagLabels?: Map<string, string>;
  detail?: boolean;
  /** Comments already read by the page. Omit on a feed, where they are not. */
  comments?: PostCommentsResult;
}) {
  const authorName = post.authorDisplayName ?? post.authorUsername ?? "A member";
  const authorHref = post.authorUsername ? `/members/${post.authorUsername}` : null;
  const Heading = detail ? "h1" : "h2";

  /**
   * This render's instant, handed to every timestamp in the card.
   *
   * The server cannot know the reader's clock, so it renders the age from its own
   * and the browser takes over from there — see `PostTimestamp` and `requestTime`.
   */
  const renderedAt = requestTime();

  return (
    <Card className="rounded-2xl transition-colors hover:border-slate-300">
      <article className="flex flex-col p-4">
        <header className="flex items-start gap-3">
          <Avatar
            name={authorName}
            src={post.authorAvatarUrl}
            size="md"
            className="size-11 ring-1 ring-slate-900/5"
          />

          <div className="min-w-0 flex-1">
            <Heading className="break-words text-[15px] font-semibold text-slate-900">
              {authorHref ? (
                <Link
                  href={authorHref}
                  className="decoration-slate-300 underline-offset-2 hover:text-brand-800 hover:underline"
                >
                  {authorName}
                </Link>
              ) : (
                authorName
              )}
            </Heading>

            {/*
              The byline is the design reference's: three facts held apart by
              space, with no `·` between them. The handle is a step lighter than
              the time, which is the one place the byline says what matters —
              when — without saying it twice as loudly.

              `slate-400` is the reference's own value and it is faint: 2.6:1 on
              white, where AA wants 4.5:1. It is kept because the handle is the
              one fact here that the name above it already gives, so nothing is
              lost if it reads as a whisper — but `slate-500` (4.8:1) is the
              accessible substitute if that judgement is ever revisited.
            */}
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              {post.authorUsername ? (
                <span className="text-slate-500">@{post.authorUsername}</span>
              ) : null}

              {/*
                The timestamp is the way to the post's own page. It is the
                convention readers already know, and it matters more now that the
                comment button opens the thread in place: without this, a post's
                page would have no link to it from the feed at all.
              */}
              {detail ? (
                <PostTimestamp value={post.createdAt} renderedAt={renderedAt} />
              ) : (
                <Link
                  href={postPath(post.id)}
                  aria-label="Open this post on its own page"
                  className="hover:text-brand-800 hover:underline"
                >
                  <PostTimestamp value={post.createdAt} renderedAt={renderedAt} />
                </Link>
              )}

              {post.isEdited ? (
                <span>
                  edited <PostTimestamp value={post.updatedAt} renderedAt={renderedAt} />
                </span>
              ) : null}

              {/*
                The audience badge, and the app's one exception to the `brand`
                chip: the reference draws it as a mint pill with mid-green text
                and no ring, because it states a fact about the post rather than
                offering something to tap. `text-brand-700` is a shade darker
                than the reference's green, which measures 3.6:1 on brand-50 and
                would fail WCAG AA at this size; brand-700 is 5.3:1.
              */}
              <Badge tone="brand" className="ms-1.5 ring-0 text-brand-700">
                <Globe aria-hidden="true" className="size-3" />
                {POST_AUDIENCE_LABEL}
              </Badge>
            </div>
          </div>

          <PostActionsMenu post={post} />
        </header>

        <div className="mt-3">
          <PostContent content={post.content} collapsible={!detail} />
        </div>

        {post.images.length > 0 ? <PostImages images={post.images} /> : null}

        {post.focusDurationMinutes ? (
          <PostFocusTimer
            createdAt={post.createdAt}
            durationMinutes={post.focusDurationMinutes}
          />
        ) : null}

        {post.topicTags.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {post.topicTags.map((tag) => (
              <li key={tag}>
                <Link
                  href={`/feed?tag=${encodeURIComponent(tag)}`}
                  className="inline-flex rounded-full transition-colors hover:bg-brand-100"
                >
                  <Badge tone="brand" className="transition-colors">
                    {tagLabels?.get(tag) ?? tag}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}

        {/*
          Full-bleed on purpose: in the reference the rule above the actions runs
          the whole width of the card, while the controls themselves keep the
          card's own inset. The negative margins cancel the article's padding.
        */}
        <footer className="-mx-4 mt-4 border-t border-slate-200 px-4">
          <PostEngagement
            postId={post.id}
            likeCount={post.likeCount}
            isLiked={post.isLiked}
            isBookmarked={post.isBookmarked}
            commentCount={post.commentCount}
            initialComments={comments}
            renderedAt={renderedAt}
          />
        </footer>
      </article>
    </Card>
  );
}
