import { ExternalLink } from "lucide-react";
import { FavoriteArtwork } from "@/features/favorites/components/favorite-artwork";
import { formatFavoriteYears } from "@/features/favorites/rules";
import { cn } from "@/lib/utils";
import type { FavoriteKind } from "@/lib/constants";
import type { FavoriteItem } from "@/features/favorites/types";

/**
 * One favourite, drawn the way the design reference draws it.
 *
 * A book cover or film poster is 90×120; a channel is a 64px round face with a
 * little more room around it. The caption is two lines of title and one line of
 * credit or years, because those are the facts the database actually holds. A
 * provider entry links to its public page; a hand-written entry is plain text,
 * since there is no page to send anybody to.
 *
 * The artwork itself is the only client-side piece (`FavoriteArtwork`), and only
 * so a failed image can fall back to the typographic tile. Everything else here
 * renders on the server.
 */
export function FavoriteTile({ kind, item }: { kind: FavoriteKind; item: FavoriteItem }) {
  const round = kind === "channel";
  const years = formatFavoriteYears(kind, item.year, item.endYear, item.provider);
  const caption = round ? item.credit : years;
  const href = safeHref(item.externalUrl);

  const content = (
    <>
      <FavoriteArtwork
        kind={kind}
        title={item.title}
        imageUrl={item.imageUrl}
        className={round ? "mx-auto size-16 border-2 border-slate-200/70" : "h-[7.5rem] w-[5.625rem]"}
      />

      <span className="mt-1.5 block min-w-0">
        <span className="line-clamp-2 text-[11px] leading-tight font-medium break-words text-slate-900">
          {item.title}
        </span>
        {caption ? (
          <span className="mt-0.5 block truncate text-[10px] leading-tight text-slate-500">
            {caption}
          </span>
        ) : null}
      </span>
    </>
  );

  return (
    <figure
      className={cn(
        "group flex min-w-0 flex-col",
        round ? "w-24 text-center" : "w-[5.625rem]",
      )}
    >
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "relative rounded-md outline-offset-2 focus-visible:outline-2 focus-visible:outline-brand-600",
            round ? "" : "",
          )}
          aria-label={`${item.title}${caption ? ` — ${caption}` : ""} (opens in a new tab)`}
        >
          {content}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 right-1 rounded-full bg-slate-900/65 p-0.5 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
          >
            <ExternalLink className="size-2.5" />
          </span>
        </a>
      ) : (
        <div>{content}</div>
      )}
    </figure>
  );
}

/**
 * Only an https link is ever rendered.
 *
 * The database already refuses anything else, but a row read from a project
 * that skipped the constraint must not turn into a `javascript:` href here.
 */
function safeHref(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
