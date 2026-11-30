"use client";

import Link from "next/link";
import { Building2, Globe, Lock, Users } from "lucide-react";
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
import { POST_AUDIENCE_LABELS } from "@/lib/constants";
import type { PostCommentsResult } from "@/features/feed/queries";
import type { FeedPost } from "@/types/domain";
import { profileHref } from "@/lib/username";

/**
 * One post in the feed.
 *
 * Everything it shows comes from the row: the author and the real like and
 * comment counts. There is no engagement placeholder and no "sponsored" slot. A
 * missing author (a profile the viewer may not read) is shown as such instead of
 * being silently dropped.
 *
 * The byline is the name plus the handle, time and audience pill. It deliberately
 * does not restate the author's city on every post — that belongs on the
 * profile — so the feed stays scannable and a post never turns into a résumé.
 *
 * The green audience badge states who the author shared the post with: everyone,
 * friends, only themselves, or the members of one community. The value comes
 * from `posts.audience` (0033) and a community is named from the joined tribe
 * row; nothing here is a constant guess. Sharing lives in the actions menu; the
 * footer keeps the like, comment and save controls.
 *
 * `detail` renders the post on its own page: the text is not collapsed and the
 * heading level is higher, because there it is the page subject. `comments` does
 * the same job for the thread underneath — pass the comments a page already read
 * and the thread opens with them, rather than fetching what it was just given.
 */
export function PostCard({
  post,
  renderedAt,
  detail = false,
  comments,
  returnTo,
}: {
  post: FeedPost;
  /**
   * The instant the server rendered this card, in milliseconds.
   *
   * Passed in rather than read here because the card is now also rendered in the
   * browser when a later batch is appended: a client component cannot read the
   * server's request clock, and every post on a server-rendered page must
   * hydrate against the same "now".
   */
  renderedAt: number;
  detail?: boolean;
  /** Comments already read by the page. Omit on a feed, where they are not. */
  comments?: PostCommentsResult;
  /** Where a publication action should return to. Defaults to the post page. */
  returnTo?: string;
}) {
  const authorName = post.authorDisplayName ?? post.authorUsername ?? "A member";
  const authorHref = post.authorUsername ? profileHref(post.authorUsername) : null;
  const Heading = detail ? "h1" : "h2";
  const headingId = `post-${post.id}-heading`;
  const audienceIcon = post.tribeId
    ? Building2
    : post.audience === "friends"
      ? Users
      : post.audience === "only_me"
        ? Lock
        : Globe;
  const AudienceIcon = audienceIcon;
  const audienceLabel = post.tribeId
    ? post.tribeName ?? "Community"
    : POST_AUDIENCE_LABELS[post.audience];

  return (
    <Card className="rounded-xl border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)] transition-[border-color,box-shadow] duration-200 hover:border-slate-300 hover:shadow-[0_4px_16px_rgba(15,23,42,0.08)]">
      <article aria-labelledby={headingId} className="flex min-w-0 flex-col p-4">
        <header className="flex items-start gap-2.5 sm:gap-3">
          <Avatar
            name={authorName}
            src={post.authorAvatarUrl}
            size="md"
            className="size-11 ring-1 ring-slate-900/5"
          />

          <div className="min-w-0 flex-1">
            <Heading
              id={headingId}
              className="break-words text-[15px] leading-snug font-semibold text-slate-900"
            >
              {authorHref ? (
                <Link
                  href={authorHref}
                  className="decoration-slate-300 underline-offset-2 hover:text-brand-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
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

              The reference draws the handle in `slate-400`, which is 2.6:1 on
              white where AA wants 4.5:1. It was lifted to `slate-500` (4.8:1)
              instead: the handle is the one fact here that the name above it
              already gives, so it can be quiet without being unreadable.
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
                  className="rounded hover:text-brand-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                >
                  <PostTimestamp value={post.createdAt} renderedAt={renderedAt} />
                  <span className="sr-only"> — open this post</span>
                </Link>
              )}

              {post.isEdited ? (
                <span>
                  edited <PostTimestamp value={post.updatedAt} renderedAt={renderedAt} />
                </span>
              ) : null}
            </div>

            {/*
              Audiences are facts about the post, not part of the byline, so
              they get their own row. On a phone the byline would otherwise
              wrap the handle, time and both pills into a ragged block; keeping
              them separate keeps the name, handle and time on one calm line.
            */}
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {/*
                The audience badge, and the app's one exception to the `brand`
                chip: the reference draws it as a mint pill with mid-green text
                and no ring, because it states a fact about the post rather than
                offering something to tap. `text-brand-700` is a shade darker
                than the reference's green, which measures 3.6:1 on brand-50 and
                would fail WCAG AA at this size; brand-700 is 5.3:1.
              */}
              <Badge tone="brand" className="ring-0 text-brand-700">
                <AudienceIcon aria-hidden="true" className="size-3" />
                {audienceLabel}
              </Badge>

              {/*
                Distribution is a second, separate fact from the audience. A
                community post is community-only by default; this pill appears
                once an owner or admin approved it for the global feed, and is
                the state the manager can revoke from the actions menu.
              */}
              {post.tribeId && post.distributionScope === "global" ? (
                <Badge tone="neutral">
                  <Globe aria-hidden="true" className="size-3" />
                  Published to Global Feed
                </Badge>
              ) : post.tribeId && post.canManagePublication ? (
                <Badge tone="outline">
                  <Lock aria-hidden="true" className="size-3" />
                  Community only
                </Badge>
              ) : null}
            </div>
          </div>

          <PostActionsMenu post={post} returnTo={returnTo} />
        </header>

        <div className="mt-3 min-w-0">
          {post.postKind === "check_in" && post.checkInId ? (
            <Link
              href={`/check-ins/${post.checkInId}`}
              className="mb-2 inline-flex items-center rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800 hover:bg-brand-100"
            >
              Check-in activity
            </Link>
          ) : null}
          <PostContent content={post.content} collapsible={!detail} />
        </div>

        {post.images.length > 0 ? <PostImages images={post.images} /> : null}

        {post.focusDurationMinutes ? (
          <PostFocusTimer
            createdAt={post.createdAt}
            durationMinutes={post.focusDurationMinutes}
          />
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
            commentsDisabled={post.commentsDisabled}
            initialComments={comments}
            renderedAt={renderedAt}
          />
        </footer>
      </article>
    </Card>
  );
}
