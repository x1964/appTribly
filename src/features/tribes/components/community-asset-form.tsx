"use client";

import { useActionState } from "react";
import Image from "next/image";
import { ImagePlus } from "lucide-react";
import { setCommunityAssetAction } from "@/features/tribes/actions";
import { COMMUNITY_ASSET_ACCEPT, COMMUNITY_ASSET_MAX_BYTES } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { controlClass } from "@/components/ui/form";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * Owner/admin: upload a cover or avatar.
 *
 * The browser sends the file to the action, which uploads through the RLS
 * client; the bucket policy accepts the object only when the folder is this
 * community and the caller manages it. The stored path is then written by a
 * definer function that checks both facts again.
 */
export function CommunityAssetForm({
  tribeId,
  kind,
  label,
  currentUrl,
}: {
  tribeId: string;
  kind: "cover" | "avatar";
  label: string;
  currentUrl: string | null;
}) {
  const [state, formAction] = useActionState(setCommunityAssetAction, IDLE_ACTION_STATE);
  const inputId = `community-${kind}-image`;

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="tribeId" value={tribeId} />
      <input type="hidden" name="kind" value={kind} />

      <div className="flex items-center gap-4">
        <div className="relative size-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
          {currentUrl ? (
            <Image
              src={currentUrl}
              alt={`Current ${label.toLowerCase()}`}
              fill
              unoptimized
              sizes="64px"
              className="object-cover"
            />
          ) : (
            <span className="flex h-full items-center justify-center">
              <ImagePlus aria-hidden="true" className="size-5 text-slate-400" />
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <label htmlFor={inputId} className="text-sm font-medium text-slate-800">
            {label}
          </label>
          <input
            id={inputId}
            name="image"
            type="file"
            accept={COMMUNITY_ASSET_ACCEPT}
            required
            className={`${controlClass} mt-1 file:me-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-sm file:font-medium file:text-slate-700`}
          />
          <p className="mt-1 text-xs text-slate-500">
            JPEG, PNG or WebP, up to {Math.round(COMMUNITY_ASSET_MAX_BYTES / (1024 * 1024))} MB.
          </p>
        </div>
      </div>

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <div>
        <SubmitButton size="sm" pendingLabel="Uploading…">
          Save {label.toLowerCase()}
        </SubmitButton>
      </div>
    </form>
  );
}
