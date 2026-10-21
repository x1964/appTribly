import { ArrowDown } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";

/**
 * The feed's progressive-pagination control.
 *
 * It is deliberately a link instead of a client-side fetch: the next batch is
 * rendered with the same RLS-bound server query as the first one, while its
 * `page` URL keeps the expanded feed shareable and usable without JavaScript.
 */
export function FeedLoadMore({
  hasMore,
  href,
  shown,
  total,
}: {
  hasMore: boolean;
  href: string;
  shown: number;
  /** Exact count returned by the visible-post query, never a seeded metric. */
  total: number;
}) {
  return (
    <section className="flex flex-col items-center gap-3 border-t border-slate-200 pt-6 text-center">
      <p className="text-sm text-slate-500">
        Showing {shown} of {total} posts
      </p>
      {hasMore ? (
        <ButtonLink href={href} variant="outline" className="min-w-44 rounded-full shadow-sm">
          Load more posts
          <ArrowDown aria-hidden="true" className="size-4" />
        </ButtonLink>
      ) : (
        <p className="text-sm font-medium text-slate-700">You&apos;re all caught up.</p>
      )}
    </section>
  );
}
