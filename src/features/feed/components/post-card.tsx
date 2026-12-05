"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, Building2, ClipboardCheck, Globe, Lock, Users } from "lucide-react";
import { PostActionsMenu } from "@/features/feed/components/post-actions-menu";
import { PostContent } from "@/features/feed/components/post-content";
import { PostEngagement } from "@/features/feed/components/post-engagement";
import { PostFocusTimer } from "@/features/feed/components/post-focus-timer";
import { PostForm } from "@/features/feed/components/post-form";
import { PostImages } from "@/features/feed/components/post-images";
import { PostTimestamp } from "@/features/feed/components/post-timestamp";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { POST_AUDIENCE_LABELS } from "@/lib/constants";
import { cn } from "@/lib/utils";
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
 * There is no standalone post page: comments open in place under the card and
 * the author's own posts edit inline through the same composer the feed uses.
 */
export function PostCard({
  post,
  renderedAt,
  returnTo,
  onArchived,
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
  /** Where a publication action should return to. Defaults to the feed. */
  returnTo?: string;
  /** Called after a successful archive/restore so the list can drop the row. */
  onArchived?: () => void;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const authorName = post.authorDisplayName ?? post.authorUsername ?? "A member";
  const authorHref = post.authorUsername ? profileHref(post.authorUsername) : null;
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
    <Card className="rounded-2xl border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)] transition-[border-color] duration-200 hover:border-slate-300">
      <article aria-labelledby={headingId} className="flex min-w-0 flex-col p-4">
        <header className="flex items-start gap-2.5 sm:gap-3">
          <Avatar
            name={authorName}
            src={post.authorAvatarUrl}
            size="md"
            className="size-11 ring-1 ring-slate-900/5"
          />

          <div className="min-w-0 flex-1">
            <h2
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
            </h2>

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
                When the post was written. There is no standalone post page —
                comments open in place and edits happen inline — so the age is
                information, not a link.
              */}
              <PostTimestamp value={post.createdAt} renderedAt={renderedAt} />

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
                The member's own archive mark (0074). It only ever appears where
                the post is still listed on purpose — a community board or the
                Archived view — because the global feed views exclude it.
              */}
              {post.isArchived ? (
                <Badge tone="outline">
                  <Archive aria-hidden="true" className="size-3" />
                  Archived
                </Badge>
              ) : null}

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

          <PostActionsMenu
            post={post}
            returnTo={returnTo}
            onEdit={() => setEditing(true)}
            onArchived={onArchived}
          />
        </header>

        <div className="mt-3 min-w-0">
          {editing ? (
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
              tribeOptions={[]}
              compact
              lockedCommunity={
                post.tribeId
                  ? { id: post.tribeId, name: post.tribeName ?? "Community" }
                  : undefined
              }
              onCancel={() => setEditing(false)}
              onPosted={() => {
                setEditing(false);
                router.refresh();
              }}
            />
          ) : (
            <PostContent content={post.content} collapsible />
          )}
        </div>

        {post.postKind === "check_in" && post.checkInId ? (
          <CheckInPostAction post={post} />
        ) : null}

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
            renderedAt={renderedAt}
          />
        </footer>
      </article>
    </Card>
  );
}

/**
 * The call to action under a Check-in post.
 *
 * The post itself is only a teaser — "X submitted their check-in" — so this
 * panel is the whole interaction. `checkInVisible` was resolved on the server
 * by `visible_check_in_ids`, the same rule the Check-in page enforces: open
 * posts get "View check-in", locked ones get "Check in to see" and land on the
 * board where filing today's Check-in is what unlocks them.
 */
function CheckInPostAction({ post }: { post: FeedPost }) {
  const open = Boolean(post.checkInVisible);
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50/70 px-4 py-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-lg",
            open ? "bg-brand-100 text-brand-700" : "bg-white text-slate-400 ring-1 ring-slate-200",
          )}
        >
          {open ? (
            <ClipboardCheck aria-hidden="true" className="size-4.5" />
          ) : (
            <Lock aria-hidden="true" className="size-4" />
          )}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">
            {open ? "Check-in shared" : "Daily Check-in"}
          </p>
          <p className="text-xs text-slate-500">
            {open ? "See what they checked in for." : "Check in to see their check-in."}
          </p>
        </div>
      </div>
      <ButtonLink
        href={open ? `/check-ins/${post.checkInId}` : "/check-ins"}
        variant={open ? "outline" : "primary"}
        size="sm"
        className="shrink-0"
      >
        {open ? "View check-in" : "Check in to see"}
      </ButtonLink>
    </div>
  );
}
