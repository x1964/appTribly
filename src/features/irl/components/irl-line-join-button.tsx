"use client";

import { useState, useTransition } from "react";
import { UserRoundPlus, Check, Hourglass } from "lucide-react";
import { setFriendshipAction } from "@/features/friends/actions";
import { buttonClasses } from "@/components/ui/button";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import type { FriendshipStatus } from "@/lib/constants";

export function IrlLineJoinButton({
  memberId,
  displayName,
  status,
}: {
  memberId: string;
  displayName: string;
  status: FriendshipStatus;
}) {
  const [current, setCurrent] = useState(status);
  const [pending, startTransition] = useTransition();

  if (current === "friends") {
    return <span className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold text-brand-800"><Check aria-hidden="true" className="size-3.5" />Connected</span>;
  }

  if (current === "pending_outgoing") {
    return <span className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold text-slate-600"><Hourglass aria-hidden="true" className="size-3.5" />Request sent</span>;
  }

  function join() {
    startTransition(async () => {
      const result = await setFriendshipAction({ userId: memberId, intent: "request" });
      if (result.friendshipStatus) setCurrent(result.friendshipStatus);
    });
  }

  return (
    <button
      type="button"
      disabled={pending}
      aria-busy={pending}
      onClick={join}
      aria-label={`Connect with ${displayName} to join the plan`}
      className={buttonClasses("primary", "sm", "shrink-0 px-3 text-[0.6875rem]")}
    >
      {pending ? (
        <TriblySpinner size="xs" />
      ) : (
        <UserRoundPlus aria-hidden="true" className="size-3.5" />
      )}
      {pending ? "Joining…" : current === "pending_incoming" ? "Join back" : "Join plan"}
    </button>
  );
}
