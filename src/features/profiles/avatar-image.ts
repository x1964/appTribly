import { AVATAR_MAX_EDGE, AVATAR_MIME_TYPES, type AvatarMimeType } from "@/lib/constants";

/**
 * Shrinks a picked picture so its longest edge is AVATAR_MAX_EDGE.
 *
 * A photo from a phone is several thousand pixels across and several megabytes;
 * an avatar is never drawn wider than 56px. Resizing here means nearly every
 * upload already fits the limit — instead of the member waiting for a 6 MB request
 * to come back rejected.
 *
 * Every failure path returns the original file and the server validates either
 * way, so the worst case is the message they would have received without this.
 *
 * Lives in its own module because two editors upload a picture — the full profile
 * form (`avatar-form.tsx`) and the account editor's picture card
 * (`account-avatar-card.tsx`) — and a photo should be prepared the same way
 * whichever one it was picked from. Browser-only: it uses `createImageBitmap`,
 * `document` and `canvas`, so it is imported by client components and never by a
 * server one.
 */
export async function downscaleImage(file: File): Promise<File> {
  if (typeof createImageBitmap !== "function") return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    // Not something this browser can decode. Let the server decide.
    return file;
  }

  const longestEdge = Math.max(bitmap.width, bitmap.height);
  if (longestEdge <= AVATAR_MAX_EDGE) {
    bitmap.close();
    return file;
  }

  const scale = AVATAR_MAX_EDGE / longestEdge;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);

  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    return file;
  }

  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/webp", 0.9);
  });

  // A browser that cannot encode WebP quietly hands back a PNG instead, so the
  // blob's own type decides — never the type that was asked for.
  if (!blob || !AVATAR_MIME_TYPES.includes(blob.type as AvatarMimeType)) return file;

  return new File([blob], "avatar", { type: blob.type });
}
