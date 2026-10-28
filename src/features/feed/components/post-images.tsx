import Image from "next/image";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FeedPostImage } from "@/types/domain";

/**
 * The pictures attached to a post.
 *
 * Every picture is a real row in `post_images` and a real object in the private
 * `post-images` bucket; the URL beside it is a short-lived signed URL minted on
 * the server for this member. A picture whose URL could not be minted says so
 * rather than drawing a broken image.
 *
 * One picture is drawn wide, two sit side by side, three lead with a wide
 * picture and pair underneath, and four make a square grid — the layout a reader
 * expects, and the one that keeps a post with four pictures from becoming a
 * wall. Each tile owns its aspect ratio, so a portrait or panorama cannot push
 * the card out of shape.
 *
 * The alternative text says what the picture *is*, not what it shows: nothing
 * here knows what is in the picture, and inventing a description would be
 * inventing content.
 */
export function PostImages({ images }: { images: FeedPostImage[] }) {
  if (images.length === 0) return null;

  return (
    <ul className={cn("mt-3 grid gap-1.5 sm:gap-2", images.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
      {images.map((image, index) => (
        <li
          key={image.id}
          className={cn(
            "relative overflow-hidden rounded-xl border border-slate-100 bg-slate-100",
            imageTileClass(index, images.length),
          )}
        >
          {image.url ? (
            // The URL is a signed URL to Storage, so the optimizer is not used:
            // it would add a request per picture and change nothing about the
            // bytes on screen.
            <Image
              src={image.url}
              alt={`Picture ${index + 1} of ${images.length} attached to this post`}
              fill
              unoptimized
              sizes={imageSizes(index, images.length)}
              className="object-cover transition-transform duration-300 hover:scale-[1.015]"
            />
          ) : (
            <span className="flex h-full items-center justify-center gap-2 px-3 text-center text-xs text-slate-500">
              <ImageOff aria-hidden="true" className="size-4 shrink-0" />
              This picture could not be loaded.
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * A tile's shape inside the grid.
 *
 * Three pictures are the one case that needs a lead: the first takes the full
 * width and the other two sit beneath it, instead of leaving an awkward empty
 * half-row. Everything else is either a single wide picture or an even grid.
 */
function imageTileClass(index: number, total: number): string {
  if (total === 1) return "aspect-[4/3]";
  if (total === 3 && index === 0) return "col-span-2 aspect-[16/9]";
  return total === 2 ? "aspect-[4/3]" : "aspect-square";
}

/** Matches `imageTileClass`: the wide tiles ask for the full column width. */
function imageSizes(index: number, total: number): string {
  if (total === 1 || (total === 3 && index === 0)) {
    return "(max-width: 640px) 100vw, 42rem";
  }
  return "(max-width: 640px) 50vw, 21rem";
}
