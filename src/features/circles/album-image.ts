import {
  CIRCLE_ALBUM_MAX_EDGE,
  CIRCLE_ALBUM_MIME_TYPES,
} from "@/lib/constants";
import { prepareImageForUpload } from "@/lib/image";

/**
 * Prepares a picked picture for the shared album.
 *
 * The photo is downscaled when its longest edge is over CIRCLE_ALBUM_MAX_EDGE or
 * when it is already larger than the comfortable upload budget. That keeps a
 * phone picture under the 3 MB Server Action body limit without the member
 * waiting for a rejection, while leaving an already-small JPEG/PNG/WebP alone.
 *
 * The work itself lives in `lib/image`, which the feed's own picture picker
 * uses as well: downscaling a picture is the same job wherever it happens, and
 * two copies of it would drift apart.
 */
export async function prepareAlbumImage(file: File): Promise<File> {
  return prepareImageForUpload(file, {
    maxEdge: CIRCLE_ALBUM_MAX_EDGE,
    mimeTypes: CIRCLE_ALBUM_MIME_TYPES,
    resizeAboveBytes: 2.5 * 1024 * 1024,
    fileName: "album-picture",
  });
}
