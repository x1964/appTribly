import type { ReactNode } from "react";
import { BookOpen, CirclePlay, Clapperboard } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { ProfileSection } from "@/components/shared/profile-section";
import { FavoriteEditor } from "@/features/favorites/components/favorite-editor";
import { FavoriteTile } from "@/features/favorites/components/favorite-tile";
import { getProfileFavorites } from "@/features/favorites/queries";
import { FAVORITE_SEARCH_COPY } from "@/features/favorites/rules";
import { favoriteSearchAvailability } from "@/features/favorites/providers/config";
import { favoriteKindLabel } from "@/lib/labels";
import type { FavoriteItem, FavoriteSearchAvailability } from "@/features/favorites/types";

/**
 * A member's favourite lists, on their profile.
 *
 * Three sections, not four: the design reference draws books, channels and one
 * combined "Favorite Movies & Shows" row with separate Movies and Shows edit
 * controls. The database still keeps films and shows as separate kinds (they
 * have different shapes), and this is the one place that composes them for the
 * reader.
 *
 * The membership question ("may this viewer read these lists?") was answered by
 * the database before this component ran, so there is no isSelf branch around
 * the *reading* — only around the edit controls. An empty list is drawn for the
 * member who owns it, with an invitation that opens the editor, and skipped for
 * everybody else.
 *
 * Every entry is drawn in a horizontal row, like the reference, rather than
 * folded after five. A list is at most ten, so nothing is paged away and the
 * total is always the real one in the heading.
 */
export async function ProfileFavorites({
  profileId,
  isSelf,
}: {
  profileId: string;
  isSelf: boolean;
}) {
  const result = await getProfileFavorites(profileId);

  if (result.status === "error") {
    return (
      <div className="px-4 py-4 sm:px-6 sm:py-5">
        <Alert tone="error" title="We could not load these lists">
          <p>Refresh the page to try again.</p>
        </Alert>
      </div>
    );
  }

  if (result.status === "unavailable") {
    return (
      <div className="px-4 py-4 sm:px-6 sm:py-5">
        <Alert tone="warning" title="Favorite lists need a database update">
          <p>
            This database has nowhere to keep favourite books, channels, films and shows yet.
            Apply{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">
              supabase/migrations/0013_profile_favorites.sql
            </code>{" "}
            to turn them on.
          </p>
        </Alert>
      </div>
    );
  }

  // Server-side availability only: the browser is told whether a catalogue can
  // be searched and which variable is missing, never a credential.
  const availability = {
    book: favoriteSearchAvailability("book"),
    channel: favoriteSearchAvailability("channel"),
    movie: favoriteSearchAvailability("movie"),
    show: favoriteSearchAvailability("show"),
  } satisfies Record<"book" | "channel" | "movie" | "show", FavoriteSearchAvailability>;

  const { book, channel, movie, show } = result.lists;

  return (
    <>
      <FavoriteShelf
        kind="book"
        items={book}
        isSelf={isSelf}
        availability={availability.book}
        icon={<BookOpen />}
      />
      <FavoriteShelf
        kind="channel"
        items={channel}
        isSelf={isSelf}
        availability={availability.channel}
        icon={<CirclePlay />}
      />
      <MediaShelf
        movies={movie}
        shows={show}
        isSelf={isSelf}
        movieAvailability={availability.movie}
        showAvailability={availability.show}
      />
    </>
  );
}

function FavoriteShelf({
  kind,
  items,
  isSelf,
  availability,
  icon,
}: {
  kind: "book" | "channel";
  items: FavoriteItem[];
  isSelf: boolean;
  availability: FavoriteSearchAvailability;
  icon: ReactNode;
}) {
  if (items.length === 0 && !isSelf) return null;

  return (
    <ProfileSection
      title={favoriteKindLabel(kind)}
      count={items.length}
      icon={icon}
      action={
        isSelf && items.length > 0 ? (
          <FavoriteEditor kind={kind} items={items} availability={availability} />
        ) : undefined
      }
    >
      {items.length === 0 ? (
        <FavoriteEditor kind={kind} items={items} availability={availability} variant="empty" />
      ) : (
        <FavoriteRow kind={kind} items={items} label={favoriteKindLabel(kind)} />
      )}
    </ProfileSection>
  );
}

function MediaShelf({
  movies,
  shows,
  isSelf,
  movieAvailability,
  showAvailability,
}: {
  movies: FavoriteItem[];
  shows: FavoriteItem[];
  isSelf: boolean;
  movieAvailability: FavoriteSearchAvailability;
  showAvailability: FavoriteSearchAvailability;
}) {
  const total = movies.length + shows.length;
  if (total === 0 && !isSelf) return null;

  return (
    <ProfileSection
      title="Favorite Movies & Shows"
      count={total}
      icon={<Clapperboard />}
      action={
        isSelf ? (
          <div className="flex items-center gap-0.5">
            <FavoriteEditor
              kind="movie"
              items={movies}
              availability={movieAvailability}
              label="Movies"
            />
            <FavoriteEditor
              kind="show"
              items={shows}
              availability={showAvailability}
              label="Shows"
            />
          </div>
        ) : undefined
      }
    >
      {total === 0 ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <FavoriteEditor
            kind="movie"
            items={movies}
            availability={movieAvailability}
            variant="empty"
          />
          <FavoriteEditor
            kind="show"
            items={shows}
            availability={showAvailability}
            variant="empty"
          />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <ul
            aria-label="Favorite movies and shows"
            className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {movies.map((item) => (
              <li key={item.id} className="shrink-0 snap-start">
                <FavoriteTile kind="movie" item={item} />
              </li>
            ))}
            {shows.map((item) => (
              <li key={item.id} className="shrink-0 snap-start">
                <FavoriteTile kind="show" item={item} />
              </li>
            ))}
          </ul>

          {movies.length > 0 || shows.length > 0 ? (
            <p className="text-[10px] text-slate-400">
              <a
                href={FAVORITE_SEARCH_COPY.attributionHref}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded underline underline-offset-2 hover:text-slate-600"
              >
                {FAVORITE_SEARCH_COPY.attribution}
              </a>
            </p>
          ) : null}
        </div>
      )}
    </ProfileSection>
  );
}

/** The row itself. One component for books and channels so their geometry cannot drift. */
function FavoriteRow({
  kind,
  items,
  label,
}: {
  kind: "book" | "channel";
  items: FavoriteItem[];
  label: string;
}) {
  return (
    <ul
      aria-label={label}
      className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {items.map((item) => (
        <li key={item.id} className="shrink-0 snap-start">
          <FavoriteTile kind={kind} item={item} />
        </li>
      ))}
    </ul>
  );
}
