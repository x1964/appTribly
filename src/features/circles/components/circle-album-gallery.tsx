import Image from "next/image";
import { Images, Trash2 } from "lucide-react";
import { deleteCircleAlbumItemAction } from "@/features/circles/actions";
import type { CircleAlbumItem } from "@/features/circles/types";
import { Avatar } from "@/components/ui/avatar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/feedback";
import { LocalDateTime } from "@/components/shared/local-date-time";

/**
 * The shared album's grid.
 *
 * Every picture is a real row in `circle_album_items` and a real object in the
 * private `circle-album` bucket; the URL beside it is a short-lived signed URL
 * minted on the server for this member. When a URL could not be minted the tile
 * says so rather than drawing a broken image, and when there are no rows the
 * album says it is empty instead of inventing a picture.
 *
 * Removing is offered to the uploader and to the circle's owner, which is also
 * what the DELETE policy and the Storage policy enforce.
 */
export function CircleAlbumGallery({
  circleId,
  items,
  viewerId,
  isOwner,
}: {
  circleId: string;
  items: CircleAlbumItem[];
  viewerId: string;
  isOwner: boolean;
}) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Images aria-hidden="true" className="size-6" />}
        title="The album is empty"
        description="Pictures anybody in the circle adds appear here, with who added them and when."
      />
    );
  }

  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {items.map((item) => {
        const authorName = item.authorDisplayName ?? item.authorUsername ?? "Member";
        const canDelete = isOwner || item.authorId === viewerId;

        return (
          <li
            key={item.id}
            className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
          >
            <div className="relative aspect-square bg-slate-100">
              {item.imageUrl ? (
                <Image
                  src={item.imageUrl}
                  alt={item.caption ?? `Picture added by ${authorName}`}
                  fill
                  unoptimized
                  sizes="(max-width: 640px) 50vw, 33vw"
                  className="object-cover"
                />
              ) : (
                <span className="flex h-full items-center justify-center px-3 text-center text-xs text-slate-500">
                  This picture could not be loaded. Refresh the page to try again.
                </span>
              )}
            </div>

            <div className="flex flex-1 flex-col gap-2 p-3">
              {item.caption ? (
                <p dir="auto" className="text-sm leading-snug text-slate-800">
                  {item.caption}
                </p>
              ) : null}

              <div className="mt-auto flex items-center gap-2">
                <Avatar
                  name={authorName}
                  src={item.authorAvatarUrl}
                  size="sm"
                  className="size-6 text-[10px]"
                />
                <span className="min-w-0 flex-1 truncate text-[11px] text-slate-500">
                  {authorName} · <LocalDateTime value={item.createdAt} mode="relative" />
                </span>

                {canDelete ? (
                  <ConfirmDialog
                    trigger="Remove"
                    triggerVariant="ghost"
                    triggerSize="sm"
                    triggerClassName="shrink-0 px-2"
                    icon={<Trash2 aria-hidden="true" className="size-3.5" />}
                    title="Remove this picture?"
                    description="It is deleted from the album for everybody. This cannot be undone."
                    confirmLabel="Remove picture"
                    pendingLabel="Removing…"
                    action={deleteCircleAlbumItemAction}
                    hiddenFields={{ circleId, itemId: item.id }}
                  />
                ) : null}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
