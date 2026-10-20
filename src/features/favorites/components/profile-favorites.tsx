import type { ReactNode } from "react";
import { BookOpen, CirclePlay, Clapperboard, Tv } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { ProfileSection } from "@/components/shared/profile-section";
import { FavoriteEditor } from "@/features/favorites/components/favorite-editor";
import { FavoriteTile } from "@/features/favorites/components/favorite-tile";
import { getProfileFavorites } from "@/features/favorites/queries";
import {
  FAVORITE_RULES,
  hiddenFavoriteCount,
  previewFavorites,
} from "@/features/favorites/rules";
import { FAVORITE_KIND_VALUES, LIST_PREVIEW_COUNT, type FavoriteKind } from "@/lib/constants";
import { favoriteKindLabel } from "@/lib/labels";
import type { FavoriteItem } from "@/features/favorites/types";

/** The mark each shelf carries, matching the section's subject. */
const KIND_ICONS: Record<FavoriteKind, ReactNode> = {
  book: <BookOpen />,
  channel: <CirclePlay />,
  movie: <Clapperboard />,
  show: <Tv />,
};

/**
 * A member's favourite lists, on their profile.
 *
 * Four sections in one stack, in the order the product lists them, and nothing
 * else: the membership question ("may this viewer read these lists?") was
 * answered by the database before this component ran, so there is no isSelf
 * branch around the *reading* — only around the Edit control.
 *
 * An empty list is drawn for the member who owns it and skipped for everybody
 * else. A visitor gets no shelf saying "nothing here", which would be a row of
 * furniture on every profile in the product; the owner gets an invitation,
 * because an empty shelf with an Edit button is how a member discovers the
 * feature exists.
 *
 * A fragment, not a wrapper element: the sections are children of the profile
 * card's divider stack, so the rules that separate them from the interests
 * above apply to these four as well.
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

  return (
    <>
      {FAVORITE_KIND_VALUES.map((kind) => (
        <FavoriteShelf key={kind} kind={kind} items={result.lists[kind]} isSelf={isSelf} />
      ))}
    </>
  );
}

function FavoriteShelf({
  kind,
  items,
  isSelf,
}: {
  kind: FavoriteKind;
  items: FavoriteItem[];
  isSelf: boolean;
}) {
  const rules = FAVORITE_RULES[kind];

  if (items.length === 0 && !isSelf) return null;

  const hidden = hiddenFavoriteCount(items.length);

  return (
    <ProfileSection
      title={favoriteKindLabel(kind)}
      count={items.length}
      icon={KIND_ICONS[kind]}
      action={isSelf ? <FavoriteEditor kind={kind} items={items} /> : undefined}
      more={
        hidden > 0
          ? {
              label: `Show ${hidden} more`,
              // The fold draws the same shelf, from the same component — the only
              // difference is where the slice starts.
              content: <FavoriteShelfTiles kind={kind} items={items.slice(LIST_PREVIEW_COUNT)} />,
            }
          : undefined
      }
    >
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">{rules.emptyOwn}</p>
      ) : (
        <FavoriteShelfTiles kind={kind} items={previewFavorites(items)} />
      )}
    </ProfileSection>
  );
}

/**
 * The shelf itself: five across, like a row of spines.
 *
 * Five always, whatever the count: a shelf of two draws two tiles at full size
 * rather than stretching them to fill the row, so the same entry is the same
 * size on every profile.
 */
function FavoriteShelfTiles({ kind, items }: { kind: FavoriteKind; items: FavoriteItem[] }) {
  return (
    <ul className="grid grid-cols-5 gap-2 sm:gap-3">
      {items.map((item) => (
        <li key={item.id} className="min-w-0">
          <FavoriteTile kind={kind} item={item} />
        </li>
      ))}
    </ul>
  );
}
