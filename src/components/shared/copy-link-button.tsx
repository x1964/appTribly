"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";

/**
 * Copies a post's canonical URL.
 *
 * The clipboard API can genuinely fail (insecure context, denied permission), so
 * the success message is only shown after `writeText` resolves, and a failure
 * says so plainly instead of pretending the link was copied. Both outcomes are
 * announced through a live region.
 */
export function CopyLinkButton({
  path,
  label = "Copy link",
  variant = "ghost",
  size = "sm",
  className,
}: {
  path: string;
  label?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}) {
  const [feedback, setFeedback] = useState<"copied" | "failed" | null>(null);

  async function copy() {
    try {
      const url = new URL(path, window.location.origin).toString();
      if (!navigator.clipboard?.writeText) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(url);
      setFeedback("copied");
    } catch {
      setFeedback("failed");
    }
  }

  return (
    <>
      <Button variant={variant} size={size} onClick={copy} className={className}>
        {feedback === "copied" ? (
          <Check aria-hidden="true" className="size-4 text-brand-700" />
        ) : (
          <Link2 aria-hidden="true" className="size-4" />
        )}
        {feedback === "copied" ? "Link copied" : label}
      </Button>

      <span role="status" aria-live="polite" className="sr-only">
        {feedback === "copied"
          ? "The post link is on your clipboard."
          : feedback === "failed"
            ? "Copying failed. Copy the address from your browser instead."
            : ""}
      </span>

      {feedback === "failed" ? (
        <span className="block px-2.5 pt-1 text-xs text-red-600">
          Copying failed — copy the address from your browser instead.
        </span>
      ) : null}
    </>
  );
}
