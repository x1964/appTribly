"use client";

import { useId, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * The invite URL, shown once the owner asks for it.
 *
 * The link is fetched by an action rather than rendered into the page, because
 * the first time it is asked for it is created, and a GET must not write. Copying
 * is best effort: when the clipboard API is unavailable (a non-secure origin, an
 * older browser) the field is selected so the member can copy it themselves, and
 * the button says which happened.
 */
export function CircleInviteLink({ url }: { url: string }) {
  const linkId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);

  async function copy() {
    setManual(false);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      inputRef.current?.focus();
      inputRef.current?.select();
      setCopied(false);
      setManual(true);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <label htmlFor={linkId} className="sr-only">
          Circle invite link
        </label>
        <input
          id={linkId}
          ref={inputRef}
          type="text"
          readOnly
          value={url}
          dir="ltr"
          onFocus={(event) => event.currentTarget.select()}
          className="min-h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
        />
        <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
          {copied ? (
            <Check aria-hidden="true" className="size-4" />
          ) : (
            <Copy aria-hidden="true" className="size-4" />
          )}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p aria-live="polite" className="text-xs text-slate-500">
        {manual
          ? "The link is selected. Copy it with Ctrl+C (or ⌘C)."
          : "Anyone with a Tribly account who opens this link joins the circle."}
      </p>
    </div>
  );
}
