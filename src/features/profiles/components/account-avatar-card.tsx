"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { useFormStatus } from "react-dom";
import { Camera } from "lucide-react";
import { saveAvatarAction } from "@/features/profiles/actions";
import { downscaleImage } from "@/features/profiles/avatar-image";
import { AVATAR_MAX_LABEL } from "@/features/profiles/rules";
import { AVATAR_ACCEPT } from "@/lib/constants";
import { Avatar } from "@/components/ui/avatar";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";

/**
 * The picture card of the account editor.
 *
 * One picture, one form: it has its own Server Action (`saveAvatarAction`) rather
 * than riding along with the profile form, so a save of the details can never
 * leave an uploaded object behind and an upload does not have to wait for the
 * rest of the page. It is a sibling of the profile form rather than a child,
 * because a form inside a form is not valid HTML.
 *
 * Picking a file submits immediately — the round button is a `<label>` for a
 * hidden file input, which is the shape the design reference draws. The resized
 * file is written back into that input rather than held in state, so the request
 * is exactly what a plain HTML form would send.
 */
export function AccountAvatarCard({
  displayName,
  avatarUrl,
  picturesAvailable,
}: {
  displayName: string;
  avatarUrl: string | null;
  /** False before 0005 is applied: there is nowhere to store a picture. */
  picturesAvailable: boolean;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
      <h2 className="text-sm font-semibold text-slate-900">Profile Picture</h2>

      {picturesAvailable ? (
        <AvatarUpload displayName={displayName} avatarUrl={avatarUrl} />
      ) : (
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          This database has nowhere to store a picture yet, so every avatar is initials.
          Apply{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5">
            supabase/migrations/0005_profile_avatars.sql
          </code>{" "}
          to turn uploads on.
        </p>
      )}
    </section>
  );
}

function AvatarUpload({
  displayName,
  avatarUrl,
}: {
  displayName: string;
  avatarUrl: string | null;
}) {
  const [result, formAction] = useActionState(saveAvatarAction, IDLE_ACTION_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [settled, setSettled] = useState<ActionState>(IDLE_ACTION_STATE);

  const inputId = useId();

  /**
   * A finished action replaces the local preview with what the server stored (or
   * with nothing, after a failure). Adjusted during render rather than in an
   * effect — the same pattern the full profile editor uses — so the stale picture
   * is never committed to the DOM and there is no extra render pass.
   */
  if (settled !== result) {
    setSettled(result);
    if (preview) setPreview(null);
  }

  // Object URLs are released as soon as they are replaced or the card unmounts.
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const picked = input.files?.[0];
    if (!picked) return;

    setBusy(true);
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
    setBusy(false);
    // Submit the form the input belongs to, exactly as picking a file in a plain
    // upload form would.
    formRef.current?.requestSubmit();
  }

  const shown = preview ?? avatarUrl;

  return (
    <form ref={formRef} action={formAction} className="mt-3 flex flex-col items-center gap-3">
      <div className="relative">
        <Avatar
          name={displayName}
          src={shown}
          size="xl"
          className="size-28 text-3xl sm:size-32 sm:text-4xl"
        />

        <label className="absolute end-0 bottom-0 inline-flex size-10 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-slate-600 text-white shadow-md transition-colors hover:bg-slate-700 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-600">
          {/* The input is inside the label so that keyboard focus lands on a
              visible ring: a `focus-within` style on a label cannot see a
              sibling input, and an `sr-only` file input shows no ring of its
              own. */}
          <input
            id={inputId}
            name="avatar"
            type="file"
            accept={AVATAR_ACCEPT}
            onChange={handleFileChange}
            className="sr-only"
          />
          <Camera aria-hidden="true" className="size-4" />
          <span className="sr-only">Upload a new photo</span>
        </label>

        <UploadProgress />
      </div>

      <p className="text-center text-xs leading-relaxed text-slate-500">
        Click the upload button to change your photo. JPEG, PNG or WebP, up to {AVATAR_MAX_LABEL}.
      </p>

      {busy ? (
        <p role="status" className="text-xs text-slate-500">
          Preparing your photo…
        </p>
      ) : null}

      {result.status === "error" ? (
        <p role="alert" className="text-center text-xs font-medium text-red-600">
          {result.fieldErrors?.avatar ?? result.message}
        </p>
      ) : null}

      {result.status === "success" ? (
        <p role="status" className="text-center text-xs font-medium text-brand-700">
          {result.message}
        </p>
      ) : null}
    </form>
  );
}

/**
 * The spinner over the picture while an upload is in flight.
 *
 * It reads the enclosing form's status through `useFormStatus`, so it knows an
 * upload started even though the request was triggered programmatically from the
 * file picker rather than from a submit button.
 */
function UploadProgress() {
  const { pending } = useFormStatus();
  if (!pending) return null;

  return (
    <span className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-900/50">
      <TriblySpinner size="md" className="text-white" />
      <span className="sr-only">Uploading your photo</span>
    </span>
  );
}
