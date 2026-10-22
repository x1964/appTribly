"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, UserPlus } from "lucide-react";
import { setFollowAction } from "@/features/follows/actions";
import {
  canFollow,
  followButtonAccessibleLabel,
  followButtonLabel,
  followCountsSummary,
} from "@/features/follows/rules";
import { Alert } from "@/components/ui/alert";
import { buttonClasses, TOUCH_HEIGHT, type ButtonVariant } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The follow control on a member's profile: the button that toggles the viewer's
 * own follow, and optionally the two counts beside it.
 *
 * One component owns the button and the number it moves, because they are one
 * fact. The follower count moves with the button and is then replaced by the
 * count the Server Action read back from the database, so the line never keeps a
 * number the database did not report and a refused follow rolls both back.
 *
 * `showCounts={false}` is for a surface that already prints the counts in its own
 * header — the member profile does — so the same two numbers are never drawn
 * twice on one screen. `refreshAfterChange` re-renders the route after a
 * successful toggle, which is what updates a header the control does not own.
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
  variant = "primary",
  showCounts = true,
  refreshAfterChange = false,
}: {
  userId: string;
  displayName: string;
  isSelf: boolean;
  isFollowing: boolean;
  followerCount: number;
  followingCount: number;
  /**
   * The button's weight. On a profile that also offers "Connect", following is
   * the secondary action and reads better as an outline button.
   */
  variant?: Extract<ButtonVariant, "primary" | "outline">;
  /** Draw the counts beside the button; false when the page already shows them. */
  showCounts?: boolean;
  /** Re-render the route after a successful toggle, to refresh counts it shows. */
  refreshAfterChange?: boolean;
}) {
  const router = useRouter();
  const hintId = useId();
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

      if (refreshAfterChange) router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {canFollow(isSelf) ? (
          <>
            <button
              type="button"
              onClick={toggle}
              aria-pressed={following}
              aria-describedby={hintId}
              disabled={pending}
              className={cn(buttonClasses(variant, "sm", TOUCH_HEIGHT), "w-full sm:w-auto")}
            >
              {following ? (
                <Check aria-hidden="true" className="size-4" />
              ) : (
                <UserPlus aria-hidden="true" className="size-4" />
              )}
              {followButtonLabel(following)}
            </button>
            {/*
              The visible word stays the button's name ("Follow", "Following"),
              which is what voice control repeats back; the sentence that says
              who it applies to is a description, so a screen reader still hears
              it without turning the label into a paragraph.
            */}
            <span id={hintId} className="sr-only">
              {followButtonAccessibleLabel(following, displayName)}
            </span>
          </>
        ) : null}

        {showCounts ? (
          <p className="text-sm text-slate-500">{followCountsSummary(count, followingCount)}</p>
        ) : null}
      </div>

      {error ? (
        <Alert tone="error" className="py-2">
          {error}
        </Alert>
      ) : null}
    </div>
  );
}
