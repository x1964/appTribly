"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { ImagePlus } from "lucide-react";
import { uploadCircleAlbumItemAction } from "@/features/circles/actions";
import { prepareAlbumImage } from "@/features/circles/album-image";
import {
  CIRCLE_ALBUM_ACCEPT,
  CIRCLE_ALBUM_CAPTION_LENGTH,
  CIRCLE_ALBUM_MAX_BYTES,
  CIRCLE_ALBUM_MIME_TYPES,
  type CircleAlbumMimeType,
} from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/form";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";

/**
 * Add one picture to the circle's shared album.
 *
 * The picked file is downscaled in the browser first, so a modern phone photo
 * normally arrives under the 3 MB Server Action limit. The prepared `File` is put
 * into a `FormData` by hand rather than left in a file input, which is what makes
 * the downscaled bytes the bytes that are sent. The Server Action validates the
 * MIME type and the size again, and the Storage policy checks that the folder it
 * is written into is the member's own — this component is convenience, not
 * permission.
 *
 * It submits through a transition instead of `useActionState` because a
 * successful add has to clear the preview and the file field, and reacting to a
 * new action result in an effect would be a second render caused by the first.
 */
export function CircleAlbumUploader({ circleId }: { circleId: string }) {
  const [state, setState] = useState<ActionState>(IDLE_ACTION_STATE);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [prepared, setPrepared] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const inputId = useId();
  const captionId = useId();

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function clearPreview() {
    setPrepared(null);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
  }

  async function choose(file: File | null) {
    setClientError(null);
    clearPreview();

    if (!file) return;

    if (!CIRCLE_ALBUM_MIME_TYPES.includes(file.type as CircleAlbumMimeType)) {
      setClientError("Use a JPEG, PNG or WebP picture.");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    setPreparing(true);
    try {
      const next = await prepareAlbumImage(file);
      if (next.size > CIRCLE_ALBUM_MAX_BYTES) {
        setClientError("That picture is larger than 8 MB. Choose a smaller one.");
        if (inputRef.current) inputRef.current.value = "";
        return;
      }

      setPrepared(next);
      setPreviewUrl(URL.createObjectURL(next));
    } catch {
      setClientError("That picture could not be prepared. Choose another one.");
    } finally {
      setPreparing(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!prepared) {
      setClientError("Choose a picture to add.");
      return;
    }

    setClientError(null);
    const data = new FormData(event.currentTarget);
    data.set("image", prepared);

    startTransition(async () => {
      const result = await uploadCircleAlbumItemAction(IDLE_ACTION_STATE, data);
      setState(result);

      if (result.status === "success") {
        formRef.current?.reset();
        clearPreview();
      }
    });
  }

  const busy = preparing || pending;
  const error =
    clientError ??
    (state.status === "error" ? state.message : null) ??
    state.fieldErrors?.image ??
    state.fieldErrors?.caption ??
    state.fieldErrors?.circleId ??
    null;

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-xl border border-dashed border-slate-300 bg-white p-4"
    >
      <input type="hidden" name="circleId" value={circleId} />

      <div className="flex flex-wrap items-center gap-3">
        {previewUrl ? (
          // The preview is a local object URL; next/image cannot optimise a blob
          // and adds nothing here.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewUrl}
            alt="The picture you picked"
            className="size-16 rounded-lg object-cover ring-1 ring-slate-200"
          />
        ) : (
          <span className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
            {preparing ? (
              <TriblySpinner size="md" className="text-brand-700" />
            ) : (
              <ImagePlus aria-hidden="true" className="size-6" />
            )}
          </span>
        )}

        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-900">Add a picture</p>
          <p className="mt-0.5 text-xs text-slate-500">
            JPEG, PNG or WebP. Large photos are resized before upload.
          </p>
        </div>

        <input
          ref={inputRef}
          id={inputId}
          type="file"
          name="image"
          accept={CIRCLE_ALBUM_ACCEPT}
          className="sr-only"
          onChange={(event) => void choose(event.currentTarget.files?.[0] ?? null)}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          Choose picture
        </Button>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <TextField
        id={captionId}
        name="caption"
        label="Caption (optional)"
        maxLength={CIRCLE_ALBUM_CAPTION_LENGTH.max}
        placeholder="Where was this?"
        error={state.fieldErrors?.caption}
      />

      <div className="flex justify-end">
        <Button type="submit" size="md" disabled={busy || !prepared}>
          {pending ? (
            <TriblySpinner size="sm" />
          ) : null}
          {pending ? "Adding…" : "Add to album"}
        </Button>
      </div>
    </form>
  );
}
