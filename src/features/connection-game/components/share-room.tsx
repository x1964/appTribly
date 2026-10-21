"use client";

import { useId, useRef, useState } from "react";
import { Check, Copy, Link2, QrCode, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * The invitation: one absolute URL, one copy control and an optional QR code.
 *
 * The URL is built on the server from the request's own origin, so the room is
 * shareable from production without a placeholder or a hard-coded localhost.
 * Copying is best effort: when the clipboard API is unavailable (an insecure
 * origin, an older browser) the field is selected and the message says so.
 *
 * The QR is rendered from that same string, so scanning and copying cannot send
 * somebody to two different rooms.
 */
export function ShareRoom({
  url,
  qrSvg,
}: {
  url: string;
  /** Server-rendered SVG markup; null hides the QR and keeps the link. */
  qrSvg: string | null;
}) {
  const linkId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);

  async function copy() {
    setManual(false);
    setShareFailed(false);

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      inputRef.current?.focus();
      inputRef.current?.select();
      setCopied(false);
      setManual(true);
    }
  }

  async function share() {
    setShareFailed(false);

    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "Connection game on Tribly",
          text: "Join my Connection Game room.",
          url,
        });
        return;
      } catch {
        // A cancelled share is not a failure; fall through to the clipboard so
        // the member still leaves with a way to send the link.
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setShareFailed(true);
    }
  }

  return (
    <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
      <div className="flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-800">
          <Link2 aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900">Invite with a link</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Anyone with a Tribly account who opens this link can join while the room waits.
            Up to eight people can play.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <label htmlFor={linkId} className="sr-only">
          Game invite link
        </label>
        <input
          id={linkId}
          ref={inputRef}
          type="text"
          readOnly
          value={url}
          dir="ltr"
          onFocus={(event) => event.currentTarget.select()}
          className="min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
        />
        <div className="flex shrink-0 items-center gap-2">
          <Button type="button" onClick={() => void copy()} className="gap-2">
            {copied ? (
              <Check aria-hidden="true" className="size-4" />
            ) : (
              <Copy aria-hidden="true" className="size-4" />
            )}
            {copied ? "Copied" : "Copy link"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void share()}
            aria-label="Share the game link"
            className="size-11 px-0"
          >
            <Share2 aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </div>

      <p aria-live="polite" className="mt-2 min-h-4 text-xs text-slate-500">
        {manual
          ? "The link is selected. Copy it with Ctrl+C (or ⌘C)."
          : shareFailed
            ? "Sharing is not available here. Select the link and copy it."
            : copied
              ? "Game link copied to the clipboard."
              : "The code is the invitation. Anyone who opens it joins the room."}
      </p>

      {qrSvg ? (
        <details className="group mt-3 rounded-2xl bg-slate-50 px-4 py-3 ring-1 ring-slate-900/5">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-slate-800 marker:hidden">
            <QrCode aria-hidden="true" className="size-4 text-brand-700" />
            Show the QR code
            <span className="ml-auto text-xs font-normal text-slate-500 group-open:hidden">
              Scan at the table
            </span>
          </summary>
          <div className="mt-4 flex flex-col items-center gap-3 pb-1">
            <div
              role="img"
              aria-label="QR code that opens this game room"
              className="w-44 rounded-2xl bg-white p-2 [&_svg]:h-auto [&_svg]:w-full"
              // The markup is an SVG generated on this server from a URL we
              // built; no member input reaches it.
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <p className="max-w-xs text-center text-xs leading-relaxed text-slate-500">
              Point a phone camera at the code. It opens the same link shown above.
            </p>
          </div>
        </details>
      ) : null}
    </section>
  );
}
