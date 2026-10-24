"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button, TOUCH_HEIGHT } from "@/components/ui/button";
import { profileHref } from "@/lib/username";

/**
 * "Share profile": the member's public address, handed to the platform's own
 * share sheet when there is one and copied otherwise.
 *
 * The URL is built in the browser from the origin the page was actually served
 * from, so production shares its own host and a local check shares localhost —
 * there is no configured base URL to get out of step with. The path comes from
 * `profileHref`, the same helper every profile link uses.
 *
 * A cancelled share sheet is not a failure and does not fall through to the
 * clipboard: the member closed the sheet on purpose, and silently copying over
 * that decision would be a surprise. A browser with no share sheet, or one that
 * refuses it, still gets the clipboard; a blocked clipboard gets a message
 * instead of a silent no-op.
 */
export function ShareProfileButton({
  username,
  displayName,
}: {
  username: string;
  displayName: string;
}) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `${window.location.origin}${profileHref(username)}`;

    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `${displayName} on Tribly`, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Profile link copied.");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Your browser blocked the clipboard. Copy the address from the address bar.");
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={share}
      className={TOUCH_HEIGHT}
      aria-label={`Share ${displayName}'s profile`}
    >
      {copied ? (
        <Check aria-hidden="true" className="size-4 text-brand-700" />
      ) : (
        <Share2 aria-hidden="true" className="size-4" />
      )}
      {copied ? "Copied" : "Share"}
    </Button>
  );
}
