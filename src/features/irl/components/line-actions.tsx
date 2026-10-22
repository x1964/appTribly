"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, RefreshCw } from "lucide-react";
import { IRL_MEETUPS_HREF } from "@/features/irl/filters";

/**
 * The small live behaviour on the waiting screen.
 *
 * Two real actions, no fake movement:
 *   * re-read the page on a slow poll (and immediately on demand), because
 *     matches are computed by the database when somebody else joins;
 *   * share the Meetups entry point with another member.
 *
 * The poll pauses while the tab is hidden, so a page left open overnight does
 * not keep asking.
 */
export function LineActions({ refreshSeconds }: { refreshSeconds: number }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, refreshSeconds * 1000);
    return () => window.clearInterval(interval);
  }, [refreshSeconds, router]);

  async function invite() {
    const url = `${window.location.origin}${IRL_MEETUPS_HREF}`;
    const share = {
      title: "Tribly IRL",
      text: "Get in line with me and meet people near you.",
      url,
    };

    if (typeof navigator.share === "function") {
      try {
        await navigator.share(share);
        return;
      } catch {
        // A cancelled share is not a failure worth explaining; fall through to
        // the clipboard so the member still has a way to pass the link on.
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopyFailed(false);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        onClick={invite}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-800 underline underline-offset-4 transition hover:text-brand-900"
      >
        {copied ? (
          <>
            <Check aria-hidden="true" className="size-4" />
            link copied
          </>
        ) : (
          "invite friends"
        )}
      </button>

      <button
        type="button"
        onClick={() => router.refresh()}
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
      >
        <RefreshCw aria-hidden="true" className="size-3.5" />
        Check now
      </button>

      {copyFailed ? (
        <p className="text-xs text-slate-500">Copy this page&apos;s address to invite somebody.</p>
      ) : null}
    </div>
  );
}
