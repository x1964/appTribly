"use client";

import { ArrowDown } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { LoadingToast } from "@/components/ui/loading-toast";
import type { FeedLoadMorePhase } from "@/features/feed/pagination";
import type { FeedTab } from "@/types/domain";

/**
 * The control at the bottom of the feed.
 *
 * It submits a real `GET` form, so a member without JavaScript still gets the
 * next batch from the server at `?page=N`. With JavaScript the submit is
 * intercepted and the batch is fetched in place — the list grows instead of the
 * page reloading, which is the whole point of the control.
 *
 * The four states are the list's own: `ready` offers the next batch, `loading`
 * disables the control and says so, `error` offers a retry without discarding a
 * single post, and `end` is only reached when the database said there is nothing
 * after the last row.
 */
export function FeedLoadMore({
  phase,
  shown,
  total,
  error,
  fallback,
  onLoadMore,
}: {
  phase: FeedLoadMorePhase;
  /** Posts currently on screen. */
  shown: number;
  /** Exact server count, or null when it could not be read. */
  total: number | null;
  /** Why the last attempt failed; only read in the `error` phase. */
  error: string | null;
  /** The progressive-enhancement URL the form posts to without JavaScript. */
  fallback: { tab: FeedTab; page: number };
  onLoadMore: () => void;
}) {
  const countLabel =
    total !== null && total >= shown
      ? `Showing ${shown} of ${total} posts`
      : `Showing ${shown} ${shown === 1 ? "post" : "posts"}`;

  return (
    <section
      aria-label="Feed pagination"
      className="flex flex-col items-center gap-3 border-t border-slate-200 pt-6 text-center"
    >
      <p className="text-sm text-slate-500" aria-live="polite">
        {countLabel}
      </p>

      {phase === "end" ? (
        <p className="text-sm font-medium text-slate-700">You&apos;re all caught up.</p>
      ) : (
        <>
          {phase === "error" && error ? (
            <p role="alert" className="max-w-sm text-sm text-red-700">
              {error}
            </p>
          ) : null}

          <form
            action="/feed"
            method="get"
            onSubmit={(event) => {
              event.preventDefault();
              onLoadMore();
            }}
          >
            {phase === "loading" ? <LoadingToast /> : null}
            {fallback.tab !== "global" ? (
              <input type="hidden" name="tab" value={fallback.tab} />
            ) : null}
            <input type="hidden" name="page" value={fallback.page} />

            <button
              type="submit"
              disabled={phase === "loading"}
              aria-busy={phase === "loading"}
              className={buttonClasses(
                "primary",
                "md",
                "h-11 min-w-44 rounded-full px-6 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 sm:h-10",
              )}
            >
              {phase === "loading" ? (
                <>
                  Loading posts
                </>
              ) : (
                <>
                  {phase === "error" ? "Try again" : "Load more posts"}
                  <ArrowDown aria-hidden="true" className="size-4" />
                </>
              )}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
