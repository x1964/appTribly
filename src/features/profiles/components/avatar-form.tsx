"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { saveAvatarAction } from "@/features/profiles/actions";
import { AVATAR_MAX_LABEL } from "@/features/profiles/rules";
import {
  AVATAR_ACCEPT,
  AVATAR_MAX_EDGE,
  AVATAR_MIME_TYPES,
  type AvatarMimeType,
} from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";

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
 */
async function downscaleImage(file: File): Promise<File> {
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

/**
 * Profile picture editor.
 *
 * Two forms over one Server Action, because replacing a picture and removing one
 * are two requests a member starts from two different buttons, but they end in the
 * same place and one message covers both. Each form owns its own pending state
 * through `useFormStatus`, so the button that was pressed is the button that says
 * it is working.
 *
 * The picture is never held in state: the resized file is written back into the
 * file input, so the form submits exactly as a plain HTML form would and the
 * Server Action receives the same payload with or without JavaScript.
 */
export function AvatarForm({
  displayName,
  avatarUrl,
}: {
  displayName: string;
  /** Public URL of the current picture, or null when the member has none. */
  avatarUrl: string | null;
}) {
  const [result, formAction] = useActionState(saveAvatarAction, IDLE_ACTION_STATE);
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [settled, setSettled] = useState<ActionState>(IDLE_ACTION_STATE);

  const inputId = useId();
  const hintId = useId();

  /**
   * A pick that has not been submitted is the only thing a preview can show, so it
   * is dropped the moment an action comes back — during render rather than in an
   * effect, so the stale picture is never committed to the DOM. After a save the
   * picture comes from the server; after a removal there is nothing to show.
   */
  if (settled !== result) {
    setSettled(result);
    if (preview) setPreview(null);
  }

  // Object URLs are released as soon as they are replaced or the form unmounts.
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const picked = input.files?.[0];
    if (!picked) {
      setPreview(null);
      return;
    }

    setPreparing(true);
    const prepared = await downscaleImage(picked);

    // Put the resized file back into the input rather than keeping it in state, so
    // the form stays a form. Where the browser refuses (no DataTransfer support),
    // the original is submitted and the server applies the same limits.
    try {
      const transfer = new DataTransfer();
      transfer.items.add(prepared);
      input.files = transfer.files;
    } catch {
      // Keep the original selection.
    }

    setPreview(URL.createObjectURL(prepared));
    setPreparing(false);
  }

  const shown = preview ?? avatarUrl;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <Avatar name={displayName} src={shown} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-slate-900">Profile picture</h2>
          <p className="text-xs leading-relaxed text-slate-500">
            {avatarUrl
              ? "This is what other members see beside your name."
              : "Nothing here yet — your initials stand in until you add one."}
          </p>
        </div>
      </div>

      {result.status === "error" ? (
        <Alert tone="error" title="Your picture was not changed">
          <p>{result.message}</p>
          {result.fieldErrors?.avatar ? <p>{result.fieldErrors.avatar}</p> : null}
        </Alert>
      ) : null}

      {result.status === "success" ? (
        <Alert tone="success">
          <p>{result.message}</p>
        </Alert>
      ) : null}

      <form action={formAction} className="flex flex-col gap-2">
        <label htmlFor={inputId} className="text-sm font-medium text-slate-700">
          {avatarUrl ? "Replace your picture" : "Add a picture"}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          name="avatar"
          type="file"
          accept={AVATAR_ACCEPT}
          aria-describedby={hintId}
          onChange={handleFileChange}
          className="block w-full cursor-pointer rounded-lg border border-slate-300 bg-white text-sm text-slate-600 file:me-3 file:ms-0 file:cursor-pointer file:rounded-s-lg file:border-0 file:bg-slate-100 file:px-4 file:py-3 file:text-sm file:font-medium file:text-slate-800 hover:file:bg-slate-200"
        />
        <p id={hintId} className="text-xs leading-relaxed text-slate-500">
          JPEG, PNG or WebP, up to {AVATAR_MAX_LABEL}. Anything larger is shrunk to{" "}
          {AVATAR_MAX_EDGE}px on its longest edge before it is uploaded.
        </p>
        <div className="mt-1">
          <SubmitButton pendingLabel="Saving…" disabled={preparing} className="w-full sm:w-auto">
            Save picture
          </SubmitButton>
        </div>
      </form>

      {avatarUrl ? (
        <form
          action={formAction}
          className="border-t border-slate-200 pt-5"
        >
          <input type="hidden" name="intent" value="remove" />
          <SubmitButton variant="outline" pendingLabel="Removing…" className="w-full sm:w-auto">
            Remove picture
          </SubmitButton>
        </form>
      ) : null}
    </div>
  );
}
