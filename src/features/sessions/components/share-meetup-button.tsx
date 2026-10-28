"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";

/**
 * Share one meetup.
 *
 * The 28px round ghost control in the card footer is the product reference's
 * share affordance; on a phone it grows to 32px so it stays tappable. The URL is
 * built from the card's own path, so a shared meetup always opens the same row
 * the viewer is looking at.
 */
export function ShareMeetupButton({ title, path }: { title: string; path: string }) {
  const [shared, setShared] = useState(false);

  async function share() {
    const url = new URL(path, window.location.origin).toString();
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        return;
      }
      setShared(true);
    } catch {
      // Cancellation is not an error to announce; failed clipboard access is also
      // kept quiet because the control never promised a share channel.
    }
  }

  return (
    <button
      type="button"
      aria-label={shared ? "Meetup link shared" : `Share ${title}`}
      title={shared ? "Link shared" : "Share"}
      onClick={() => void share()}
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:size-7"
    >
      {shared ? (
        <Check aria-hidden="true" className="size-3.5 text-brand-700" strokeWidth={2.5} />
      ) : (
        <Share2 aria-hidden="true" className="size-3.5" />
      )}
    </button>
  );
}
