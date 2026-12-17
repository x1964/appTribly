"use client";

import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, Copy, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button, TOUCH_HEIGHT } from "@/components/ui/button";
import { DialogCloseButton } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * "Share profile": one sheet with the profile's own address, a QR code, a copy
 * button and the platform's share sheet.
 *
 * The interaction is the design reference's, not a dropdown: pressing Share
 * opens a modal (a bottom sheet on a phone, a centred card on a wide screen)
 * with the face, the name and the address, and the share controls underneath.
 * The reference offers no per-network buttons, so neither does this — a
 * LinkedIn or WhatsApp row would be an invention, and each would only reopen a
 * generic share URL the platform's own sheet already handles better.
 *
 * The address arrives as a prop rather than being assembled here. It is the
 * canonical URL of the profile being viewed — origin plus that member's path —
 * built on the server with `getRequestOrigin()`, so sharing someone else's
 * profile can never copy the viewer's address, and a phone scanning the QR
 * reaches the same member the sheet names. Building it on the client from
 * `window.location` would have done the second but left the first to whichever
 * route happened to be open.
 *
 * `navigator.share` is decided when the sheet opens, not during render: the
 * server does not have a navigator, and asking during hydration would either
 * flash the button or mismatch the markup. A cancelled share is not a failure
 * and stays silent; a blocked clipboard or a failed share says so.
 */
export function ShareProfileButton({
  username,
  displayName,
  avatarUrl,
  shareUrl,
  qrSvg,
  isSelf,
}: {
  username: string;
  displayName: string;
  avatarUrl: string | null;
  /** Absolute, canonical address of this profile. */
  shareUrl: string;
  /** Server-rendered QR for `shareUrl`, or null when encoding failed. */
  qrSvg: string | null;
  /** The viewer owns this profile, so the sheet can offer the editor. */
  isSelf: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const copyTimer = useRef<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const titleId = useId();

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const initial = displayName.trim().charAt(0).toUpperCase() || "?";

  function open() {
    setCopied(false);
    setCanNativeShare(typeof navigator.share === "function");
    dialogRef.current?.showModal();
  }

  function close() {
    dialogRef.current?.close();
  }

  // A native dialog puts the backdrop outside the element, so the only way to
  // hear a click on it is to look for the dialog itself as the target.
  function handleDialogClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) close();
  }

  function handleClose() {
    setCopied(false);
    if (copyTimer.current !== null) {
      window.clearTimeout(copyTimer.current);
      copyTimer.current = null;
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Your browser blocked the clipboard. Select the link below to copy it.");
    }
  }

  async function share() {
    if (typeof navigator.share !== "function") return;

    try {
      await navigator.share({
        title: `${displayName} on Tribly`,
        text: `Check out ${displayName} on Tribly`,
        url: shareUrl,
      });
    } catch (error) {
      // Closing the platform sheet is a decision, not an error.
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.error("Your device could not open the share sheet. Copy the link instead.");
    }
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={open}
        className={TOUCH_HEIGHT}
        aria-haspopup="dialog"
        aria-label={`Share ${displayName}'s profile`}
      >
        <Share2 aria-hidden="true" className="size-4" />
        Share
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClick={handleDialogClick}
        onClose={handleClose}
        className={cn(
          // Centred on a wide screen; a full-width sheet anchored to the bottom
          // on a phone, exactly where the reference puts it. `text-start` matters:
          // the sheet is mounted inside the profile's centred header, and text
          // alignment would otherwise be inherited into it.
          "m-auto w-full max-w-full overflow-y-auto overscroll-contain border-0 bg-white p-0 text-start text-slate-900 shadow-2xl backdrop:bg-black/80",
          "max-md:mt-auto max-md:mb-0 max-md:h-[95vh] max-md:max-h-none max-md:rounded-t-3xl",
          "md:max-w-md md:rounded-3xl",
          "animate-sheet-in",
        )}
      >
        <div className="bg-linear-to-br from-teal-500 via-emerald-400 to-green-400 p-6 pb-16 text-white">
          <div className="mb-4 flex items-center justify-between">
            <h2 id={titleId} className="text-xl font-bold">
              Share
            </h2>
            <DialogCloseButton
              onClick={close}
              label="Close the share sheet"
              className="size-9 rounded-full text-white hover:bg-white/20 hover:text-white"
              iconClassName="size-5"
            />
          </div>

          <div className="flex items-center gap-3">
            {avatarUrl ? (
              <div className="size-14 shrink-0 overflow-hidden rounded-2xl border-2 border-white/30 shadow-lg">
                <Image
                  src={avatarUrl}
                  alt=""
                  width={56}
                  height={56}
                  unoptimized
                  className="size-full object-cover"
                />
              </div>
            ) : (
              <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-white/30 bg-white/20 text-2xl font-bold text-white shadow-lg backdrop-blur-sm">
                <span aria-hidden="true">{initial}</span>
              </div>
            )}

            <div className="min-w-0 flex-1">
              <h3 className="truncate text-lg font-bold">{displayName}</h3>
              <p className="truncate text-sm text-white/80">@{username}</p>
            </div>
          </div>
        </div>

        {qrSvg ? (
          <div className="relative z-10 -mt-10 px-6">
            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xl">
              <div className="flex justify-center">
                <div className="rounded-xl bg-white p-3">
                  {/*
                    Markup generated by `profileShareQrSvg` from the address this
                    component was given — never from user input, and never
                    echoed back into the page as text.
                  */}
                  <div
                    aria-hidden="true"
                    className="size-[180px] [&>svg]:block [&>svg]:size-full"
                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                  />
                </div>
              </div>
              <p className="mt-3 text-center text-sm text-gray-500">Scan QR code to visit</p>
            </div>
          </div>
        ) : null}

        {/*
          A flex column rather than `space-y-3`: the reference spaces these by
          margins, and margins around an inline-block button do not collapse the
          way they do around a block-level link. The gap keeps the 12px rhythm
          identical whichever action is last, so the owner and visitor sheets
          line up with each other and with the reference.
        */}
        <div className="flex flex-col gap-3 p-6">
          <button
            type="button"
            onClick={copy}
            className={cn(
              "flex w-full items-center justify-center gap-3 rounded-xl px-6 py-4 font-semibold transition-all duration-200",
              copied
                ? "bg-green-500 text-white"
                : "bg-gray-100 text-gray-800 hover:bg-gray-200",
            )}
          >
            {copied ? (
              <Check aria-hidden="true" className="size-5" />
            ) : (
              <Copy aria-hidden="true" className="size-5" />
            )}
            {copied ? "Link Copied!" : "Copy Link"}
          </button>
          <span aria-live="polite" className="sr-only">
            {copied ? "Profile link copied." : ""}
          </span>

          {canNativeShare ? (
            <button
              type="button"
              onClick={share}
              className="flex w-full items-center justify-center gap-3 rounded-xl bg-linear-to-r from-teal-500 to-emerald-500 px-6 py-4 font-semibold text-white shadow-lg shadow-emerald-500/25 transition-all duration-200 hover:from-teal-600 hover:to-emerald-600"
            >
              <Share2 aria-hidden="true" className="size-5" />
              Share via...
            </button>
          ) : null}

          {isSelf ? (
            <Link
              href="/account/edit"
              onClick={close}
              className="block w-full rounded-xl border border-[#00c950]/25 bg-white px-6 py-4 text-center font-semibold text-neutral-800 transition-colors hover:bg-[#fbfef9]"
            >
              Edit your profile
            </Link>
          ) : null}

          <div className="mt-4 rounded-xl bg-gray-50 p-3">
            <p className="mb-1 text-xs text-gray-500">Share link</p>
            <p className="truncate font-mono text-sm text-gray-700 select-all">{shareUrl}</p>
          </div>
        </div>
      </dialog>
    </>
  );
}
