"use client";

import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { acknowledgeMemberWarningAction } from "@/features/admin/actions";

/**
 * The × on the safety-team banner.
 *
 * The banner is a server component, so the button is the only client piece:
 * it hides itself the moment the action reports success — the row is already
 * acknowledged in the database, and the shell revalidation keeps every other
 * page honest. A failure leaves the banner exactly where it was, because an
 * undismissed warning is the safe state to stay in.
 */
export function MemberWarningDismiss({ warningId }: { warningId: string }) {
  const [hidden, setHidden] = useState(false);
  const [pending, startTransition] = useTransition();

  if (hidden) return null;

  return (
    <button
      type="button"
      disabled={pending}
      aria-label="Dismiss this message"
      onClick={() =>
        startTransition(async () => {
          const result = await acknowledgeMemberWarningAction(warningId);
          if (result.status === "success") setHidden(true);
        })
      }
      className="-me-1 -mt-1 shrink-0 rounded-md p-1.5 text-amber-800/60 transition-colors hover:bg-amber-100 hover:text-amber-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/50 disabled:opacity-50"
    >
      <X aria-hidden="true" className="size-4" />
    </button>
  );
}
