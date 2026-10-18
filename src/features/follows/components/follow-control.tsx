"use client";

import { useState, useTransition } from "react";
import { Check, UserPlus } from "lucide-react";
import { setFollowAction } from "@/features/follows/actions";
import {
  canFollow,
  followButtonAccessibleLabel,
  followButtonLabel,
  followCountsSummary,
} from "@/features/follows/rules";
import { Alert } from "@/components/ui/alert";
import { buttonClasses, TOUCH_HEIGHT } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The follow control on a member's profile: the two real counts, and the button
 * that toggles the viewer's own follow.
 *
 * One component owns both numbers because it owns the mutation that changes one
 * of them. The follower count moves optimistically with the button, and is then
 * replaced by the count the Server Action read back from the database — so the
 * line never keeps a number the database did not report, and a refused follow
 * rolls both the button and the count back.
 *
 * Following takes effect in the database immediately; the followed member's
 * posts appear in the viewer's Following feed view on its next load, which is
 * why nothing here revalidates the feed.
 *
 * On the viewer's own profile there is nothing to toggle — `follows_not_self`
 * makes a self-follow impossible — so only the counts are drawn.
 */
export function FollowControl({
  userId,
  displayName,
  isSelf,
  isFollowing,
  followerCount,
  followingCount,
}: {
  userId: string;
  displayName: string;
  isSelf: boolean;
  isFollowing: boolean;
  followerCount: number;
  followingCount: number;
}) {
  const [following, setFollowing] = useState(isFollowing);
  const [count, setCount] = useState(followerCount);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle() {
    const next = !following;
    setFollowing(next);
    setCount((current) => Math.max(0, current + (next ? 1 : -1)));
    setError(null);

    startTransition(async () => {
      const result = await setFollowAction({ userId, following: next });

      if (result.status === "error") {
        setFollowing(!next);
        setCount((current) => Math.max(0, current + (next ? -1 : 1)));
        setError(result.message ?? "We could not save that follow.");
        return;
      }

      if (typeof result.active === "boolean") setFollowing(result.active);
      if (typeof result.followerCount === "number") setCount(result.followerCount);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {canFollow(isSelf) ? (
          <button
            type="button"
            onClick={toggle}
            aria-pressed={following}
            disabled={pending}
            className={cn(
              buttonClasses(following ? "outline" : "primary", "sm", TOUCH_HEIGHT),
              "w-full sm:w-auto",
            )}
          >
            {following ? (
              <Check aria-hidden="true" className="size-4" />
            ) : (
              <UserPlus aria-hidden="true" className="size-4" />
            )}
            {followButtonLabel(following)}
            <span className="sr-only"> — {followButtonAccessibleLabel(following, displayName)}</span>
          </button>
        ) : null}

        <p className="text-sm text-slate-500">
          {followCountsSummary(count, followingCount)}
        </p>
      </div>

      {error ? (
        <Alert tone="error" className="py-2">
          {error}
        </Alert>
      ) : null}
    </div>
  );
}
