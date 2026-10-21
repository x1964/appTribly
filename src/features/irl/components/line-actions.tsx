"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, RefreshCw } from "lucide-react";

/**
 * The small live behaviour on the waiting screen.
 *
 * Two real actions, no fake movement:
 *   * re-read the page on a slow poll (and immediately on demand), because
 *     matches are computed by the database when somebody else joins;
 *   * share the IRL entry point with another member.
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
    const url = `${window.location.origin}/irl`;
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
    <div className="flex flex-col items-center gap-2">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={invite}
          className="inline-flex h-11 items-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-50"
        >
          {copied ? (
            <Check aria-hidden="true" className="size-4 text-brand-700" />
          ) : (
            <Copy aria-hidden="true" className="size-4" />
          )}
          {copied ? "Link copied" : "Invite friends"}
        </button>

        <button
          type="button"
          onClick={() => router.refresh()}
          className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-brand-800 transition hover:bg-brand-100/60"
        >
          <RefreshCw aria-hidden="true" className="size-4" />
          Check now
        </button>
      </div>

      {copyFailed ? (
        <p className="text-xs text-slate-500">
          Copy this page&apos;s address to invite a friend.
        </p>
      ) : null}
    </div>
  );
}
