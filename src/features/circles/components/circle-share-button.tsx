"use client";

import { useId, useRef, useState } from "react";
import { Link2 } from "lucide-react";
import { toast } from "sonner";
import { getCircleInviteLinkAction } from "@/features/circles/actions";
import { CircleInviteLink } from "@/features/circles/components/circle-invite-link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DIALOG_PANEL, DialogCloseButton } from "@/components/ui/dialog";

type LinkState =
  | { status: "loading" }
  | { status: "ready"; url: string }
  | { status: "error"; message: string };

/**
 * "Share this circle": the owner's invite link.
 *
 * The link is minted by a Server Action the first time it is needed, so the page
 * does not write just because somebody looked at it. Only the owner is offered
 * this button, and `circle_share_token` re-checks that in the database; the
 * button is a convenience, not the permission.
 */
export function CircleShareButton({ circleId, circleName }: { circleId: string; circleName: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [state, setState] = useState<LinkState>({ status: "loading" });

  async function load() {
    setState({ status: "loading" });
    const request = getCircleInviteLinkAction(circleId).then((result) => {
      if (result.status !== "ok") throw new Error(result.message);
      return result;
    });

    toast.promise(request, {
      loading: "Creating invite link...",
      success: "Invite link ready.",
      error: (error) =>
        error instanceof Error ? error.message : "We could not create the invite link.",
    });

    try {
      const result = await request;
      setState({ status: "ready", url: result.url });
    } catch (error) {
      setState({
        status: "error",
        message:
          error instanceof Error ? error.message : "We could not create the invite link.",
      });
    }
  }

  function open() {
    dialogRef.current?.showModal();
    void load();
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={open}
        aria-haspopup="dialog"
        aria-label="Share the circle invite link"
        title="Share the circle"
        className="size-9 rounded-lg p-0"
      >
        <Link2 aria-hidden="true" className="size-4" />
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={`${DIALOG_PANEL} w-[min(30rem,calc(100vw-2rem))]`}
      >
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id={titleId} className="text-base font-semibold text-slate-900">
                Invite people to {circleName}
              </h2>
              <p id={descriptionId} className="text-sm text-slate-600">
                Send this link to anybody who should be in the circle. Opening it joins them
                straight away.
              </p>
            </div>
            <DialogCloseButton
              onClick={() => dialogRef.current?.close()}
              label="Close the invite dialog"
            />
          </div>

          {state.status === "loading" ? null : state.status === "error" ? (
            <Alert tone="error">{state.message}</Alert>
          ) : (
            <CircleInviteLink url={state.url} />
          )}

          <p className="text-xs leading-relaxed text-slate-500">
            Only the circle&rsquo;s owner can replace the link. Replacing it stops the old link
            from working for everybody.
          </p>
        </div>
      </dialog>
    </>
  );
}
