import Image from "next/image";
import Link from "next/link";
import { ImageOff, Trash2 } from "lucide-react";
import { removeCommunityGalleryImageAction } from "@/features/tribes/actions";
import { Avatar } from "@/components/ui/avatar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { profileHref } from "@/lib/username";
import type { CommunityGalleryItem } from "@/types/domain";

/**
 * The community gallery.
 *
 * Every tile is a real row and a real private object. The `url` is a signed URL
 * minted for this viewer by the page; when signing failed the tile says so rather
 * than drawing a broken image. Removing is offered to the author and to
 * moderators, and the delete action is re-checked by RLS.
 */
export function CommunityGallery({
  tribeId,
  items,
  canModerate,
}: {
  tribeId: string;
  items: CommunityGalleryItem[];
  canModerate: boolean;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-10 text-center">
        <p className="text-sm font-medium text-slate-700">No pictures yet</p>
        <p className="mt-1 text-sm text-slate-500">
          Members can add a picture of something the community did, made or saw.
        </p>
      </div>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => {
        const author = item.authorDisplayName ?? item.authorUsername ?? "A member";
        const showRemove = item.isAuthor || canModerate;

        return (
          <li
            key={item.id}
            className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-md"
          >
            <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
              {item.url ? (
                <Image
                  src={item.url}
                  alt={item.caption ?? `Picture shared in the community gallery`}
                  fill
                  unoptimized
                  sizes="(min-width: 1280px) 22rem, (min-width: 640px) 50vw, 100vw"
                  className="object-cover transition duration-300 group-hover:scale-[1.03]"
                />
              ) : (
                <span className="flex h-full items-center justify-center gap-2 px-3 text-center text-xs text-slate-500">
                  <ImageOff aria-hidden="true" className="size-4 shrink-0" />
                  This picture could not be loaded.
                </span>
              )}
            </div>

            <div className="flex flex-col gap-2 p-3">
              {item.caption ? (
                <p className="text-sm leading-relaxed text-slate-800">{item.caption}</p>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex min-w-0 items-center gap-2 text-xs text-slate-500">
                  <Avatar name={author} src={item.authorAvatarUrl} size="sm" className="size-5 text-[0.5625rem]" />
                  {item.authorUsername ? (
                    <Link href={profileHref(item.authorUsername)} className="truncate hover:text-slate-800">
                      {author}
                    </Link>
                  ) : (
                    <span className="truncate">{author}</span>
                  )}
                  <span aria-hidden="true">·</span>
                  <LocalDateTime value={item.createdAt} mode="date" />
                </p>

                {showRemove ? (
                  <ConfirmDialog
                    trigger="Remove"
                    icon={<Trash2 aria-hidden="true" className="size-4" />}
                    title="Remove this picture?"
                    description="The picture disappears for everyone. This cannot be undone."
                    confirmLabel="Remove picture"
                    pendingLabel="Removing…"
                    action={removeCommunityGalleryImageAction}
                    hiddenFields={{ tribeId, itemId: item.id }}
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
