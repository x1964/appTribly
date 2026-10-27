"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";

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
      onClick={() => void share()}
      className="flex size-11 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-50 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:size-8"
    >
      {shared ? <Check aria-hidden="true" className="size-4 text-brand-700" /> : <Share2 aria-hidden="true" className="size-4" />}
    </button>
  );
}
