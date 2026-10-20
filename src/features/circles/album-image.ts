import {
  CIRCLE_ALBUM_MAX_EDGE,
  CIRCLE_ALBUM_MIME_TYPES,
  type CircleAlbumMimeType,
} from "@/lib/constants";

/**
 * Prepares a picked picture for the shared album.
 *
 * The photo is downscaled when its longest edge is over CIRCLE_ALBUM_MAX_EDGE or
 * when it is already larger than the comfortable upload budget. That keeps a
 * phone picture under the 3 MB Server Action body limit without the member
 * waiting for a rejection, while leaving an already-small JPEG/PNG/WebP alone.
 *
 * Browser-only by design: `createImageBitmap`, `document` and `canvas` exist in
 * the client bundle and nowhere else. Every failure path returns the original
 * file, and the Server Action validates the type and the bytes either way — the
 * worst case is the message they would have received without this helper.
 */
export async function prepareAlbumImage(file: File): Promise<File> {
  if (typeof createImageBitmap !== "function") return file;

  const shouldResize = file.size > 2.5 * 1024 * 1024;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    // Not something this browser can decode. Let the server decide.
    return file;
  }

  const longestEdge = Math.max(bitmap.width, bitmap.height);
  if (!shouldResize && longestEdge <= CIRCLE_ALBUM_MAX_EDGE) {
    bitmap.close();
    return file;
  }

  const scale = Math.min(1, CIRCLE_ALBUM_MAX_EDGE / longestEdge);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));

  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    return file;
  }

  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/webp", 0.86);
  });

  // A browser that cannot encode WebP hands back a PNG instead, so the blob's
  // own type decides — never the type that was asked for.
  if (!blob || !CIRCLE_ALBUM_MIME_TYPES.includes(blob.type as CircleAlbumMimeType)) {
    return file;
  }

  return new File([blob], "album-picture", { type: blob.type });
}
