"use client";

import { useActionState } from "react";
import { ImagePlus } from "lucide-react";
import { addCommunityGalleryImageAction } from "@/features/tribes/actions";
import {
  COMMUNITY_GALLERY_ACCEPT,
  COMMUNITY_GALLERY_CAPTION_LENGTH,
  COMMUNITY_GALLERY_MAX_BYTES,
} from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { controlClass } from "@/components/ui/form";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * Any active member: add a picture to the private community gallery.
 *
 * The file is uploaded through the RLS client into this community's folder; the
 * bucket policy and the row policy both require an active membership. The URL is
 * never public — the gallery page signs it for one viewer.
 */
export function CommunityGalleryUpload({ tribeId }: { tribeId: string }) {
  const [state, formAction] = useActionState(addCommunityGalleryImageAction, IDLE_ACTION_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="tribeId" value={tribeId} />

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label htmlFor="gallery-image" className="text-sm font-medium text-slate-800">
            Picture
          </label>
          <input
            id="gallery-image"
            name="image"
            type="file"
            accept={COMMUNITY_GALLERY_ACCEPT}
            required
            className={`${controlClass} mt-1 file:me-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-sm file:font-medium file:text-slate-700`}
          />
          <p className="mt-1 text-xs text-slate-500">
            JPEG, PNG or WebP, up to {Math.round(COMMUNITY_GALLERY_MAX_BYTES / (1024 * 1024))} MB.
          </p>
        </div>

        <div>
          <label htmlFor="gallery-caption" className="text-sm font-medium text-slate-800">
            Caption
          </label>
          <input
            id="gallery-caption"
            name="caption"
            maxLength={COMMUNITY_GALLERY_CAPTION_LENGTH.max}
            placeholder="What is happening here?"
            className={`${controlClass} mt-1`}
          />
        </div>

        <SubmitButton pendingLabel="Adding…">
          <ImagePlus aria-hidden="true" className="size-4" />
          Add picture
        </SubmitButton>
      </div>
    </form>
  );
}
