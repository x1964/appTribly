/**
 * Preparing a picture for upload, in the browser.
 *
 * A phone photo is far larger than any upload budget, so the picture is
 * downscaled here — before it is sent — rather than being rejected at the
 * server. The result is re-encoded as WebP, which is usually a fraction of the
 * original, and only the bytes that are actually sent travel over the wire.
 *
 * Every failure path returns the original file: the Server Action validates the
 * type and the size either way, so the worst case is the message the member
 * would have received without this helper.
 *
 * Browser-only by design: `createImageBitmap`, `document` and `canvas` exist in
 * the client bundle and nowhere else.
 */

/** How a picture should be prepared before it is uploaded. */
export type PrepareImageOptions = {
  /** Longest edge the picture is downscaled to. */
  maxEdge: number;
  /** The types the bucket accepts. A blob of another type is not used. */
  mimeTypes: readonly string[];
  /**
   * Files above this size are downscaled even when their longest edge is
   * already small enough. Defaults to the size limit itself.
   */
  resizeAboveBytes?: number;
  /** The name the prepared file is given. Defaults to "picture". */
  fileName?: string;
};

export async function prepareImageForUpload(
  file: File,
  options: PrepareImageOptions,
): Promise<File> {
  if (typeof createImageBitmap !== "function") return file;

  const resizeAbove = options.resizeAboveBytes ?? Number.POSITIVE_INFINITY;
  const shouldResize = file.size > resizeAbove;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    // Not something this browser can decode. Let the server decide.
    return file;
  }

  const longestEdge = Math.max(bitmap.width, bitmap.height);
  if (!shouldResize && longestEdge <= options.maxEdge) {
    bitmap.close();
    return file;
  }

  const scale = Math.min(1, options.maxEdge / longestEdge);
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
  if (!blob || !options.mimeTypes.includes(blob.type)) {
    return file;
  }

  return new File([blob], options.fileName ?? "picture", { type: blob.type });
}
