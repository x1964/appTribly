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
 * One picture is drawn wide, several are drawn as a grid — the layout a reader
 * expects, and the one that keeps a post with four pictures from becoming a
 * wall.
 *
 * The alternative text says what the picture *is*, not what it shows: nothing
 * here knows what is in the picture, and inventing a description would be
 * inventing content.
 */
export function PostImages({ images }: { images: FeedPostImage[] }) {
  if (images.length === 0) return null;

  return (
    <ul
      className={cn("mt-3 grid gap-2", images.length === 1 ? "grid-cols-1" : "grid-cols-2")}
    >
      {images.map((image) => (
        <li
          key={image.id}
          className={cn(
            "relative overflow-hidden rounded-xl bg-slate-100",
            images.length === 1 ? "aspect-[4/3]" : "aspect-square",
          )}
        >
          {image.url ? (
            // The URL is a signed URL to Storage, so the optimizer is not used:
            // it would add a request per picture and change nothing about the
            // bytes on screen.
            <Image
              src={image.url}
              alt="A picture attached to this post"
              fill
              unoptimized
              sizes="(max-width: 640px) 100vw, 42rem"
              className="object-cover"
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
