"use client";

import { Fragment, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Hourglass, Undo2, UserMinus, UserRoundPlus, X } from "lucide-react";
import { setFriendshipAction } from "@/features/friends/actions";
import {
  friendActionResultMessage,
  friendActions,
  friendCountSummary,
  friendshipStateLabel,
  relationshipNote,
} from "@/features/friends/rules";
import { Alert } from "@/components/ui/alert";
import { buttonClasses, TOUCH_HEIGHT } from "@/components/ui/button";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import { cn } from "@/lib/utils";
import type { FriendshipIntent, FriendshipStatus } from "@/lib/constants";

/**
 * The friend control: one relationship, and the buttons that change it.
 *
 * The status is not worked out here. It arrives already derived — from
 * `v_profile_detail` on a profile, from `v_friend_list` in a list, from
 * `v_profile_discovery` on a directory card — so the profile page, a search
 * result and a post's author menu cannot each hold a different opinion about the
 * same pair.
 *
 * Nothing is applied optimistically, because the outcome is not always the one
 * that was clicked: asking somebody who had already asked the viewer makes the
 * two of them friends, and a refused action changes nothing at all. The Server
 * Action reads the relationship back from the database and this control adopts
 * it, which is also what makes a failure safe — the button can only ever fall
 * back to the truth.
 *
 * `variant="compact"` is the same control with the sentences removed, for a card
 * or a menu; `refreshAfterChange` re-renders the route (a list, where the row
 * itself is now wrong) instead of only updating in place.
 */
export function FriendControl({
  userId,
  displayName,
  isSelf,
  status,
  friendCount,
  variant = "full",
  refreshAfterChange = false,
}: {
  userId: string;
  displayName: string;
  isSelf: boolean;
  status: FriendshipStatus;
  /**
   * The member's accepted-friend count, when the surface has one to show. Absent
   * on a card or in a menu, where a count would be noise — and a surface that has
   * no count draws none, rather than a zero it did not read.
   */
  friendCount?: number;
  variant?: "full" | "compact";
  refreshAfterChange?: boolean;
}) {
  const router = useRouter();
  const hintId = useId();
  const [current, setCurrent] = useState(status);
  const [count, setCount] = useState<number | null>(friendCount ?? null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Which button in the row is waiting. One row can offer two intents (accept
  // and decline), so the ring belongs on the one that was pressed rather than
  // on both.
  const [pendingIntent, setPendingIntent] = useState<FriendshipIntent | null>(null);

  const actions = friendActions(current, displayName, isSelf);
  const note = variant === "full" ? relationshipNote(current, displayName) : null;
  const stateLabel = variant === "compact" ? friendshipStateLabel(current) : null;

  function run(intent: FriendshipIntent) {
    setError(null);
    setNotice(null);
    setPendingIntent(intent);

    startTransition(async () => {
      try {
        const result = await setFriendshipAction({ userId, intent });

        // Adopt whatever the database says, on success *and* on failure: a refused
        // action can still have left the relationship exactly as it was, and a
        // screen that guessed otherwise would be showing a state that is not true.
        if (result.friendshipStatus) setCurrent(result.friendshipStatus);
        if (typeof result.friendCount === "number") setCount(result.friendCount);

        if (result.status === "error") {
          setError(result.message ?? "We could not do that. Please try again.");
        } else if (result.friendshipStatus) {
          setNotice(friendActionResultMessage(intent, result.friendshipStatus, displayName));
        }

        if (refreshAfterChange) router.refresh();
      } finally {
        setPendingIntent(null);
      }
    });
  }

  if (actions.length === 0) {
    // Either the member's own profile, where a self-friendship is impossible
    // (`friendships_not_self`), or no action left to offer. The count is still
    // drawn when there is one: it is a real number the database reported.
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {count !== null ? (
          <p className="text-sm text-slate-500">{friendCountSummary(count)}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col", variant === "full" ? "gap-2" : "gap-1.5")}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {stateLabel ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700">
            {current === "friends" ? (
              <Check aria-hidden="true" className="size-4 text-brand-700" />
            ) : (
              <Hourglass aria-hidden="true" className="size-4 text-slate-400" />
            )}
            {stateLabel}
          </span>
        ) : null}

        {actions.map((action) => (
          <Fragment key={action.intent}>
            <button
              type="button"
              onClick={() => run(action.intent)}
              disabled={pending}
              aria-busy={pendingIntent === action.intent}
              aria-describedby={`${hintId}-${action.intent}`}
              className={cn(
                buttonClasses(action.tone, "sm", TOUCH_HEIGHT),
                variant === "full" && "w-full sm:w-auto",
              )}
            >
              {pendingIntent === action.intent ? (
                <TriblySpinner size="sm" />
              ) : (
                <>
                  {action.intent === "request" ? (
                    <UserRoundPlus aria-hidden="true" className="size-4" />
                  ) : null}
                  {action.intent === "accept" ? <Check aria-hidden="true" className="size-4" /> : null}
                  {action.intent === "decline" ? <X aria-hidden="true" className="size-4" /> : null}
                  {action.intent === "cancel" ? <Undo2 aria-hidden="true" className="size-4" /> : null}
                  {action.intent === "remove" ? <UserMinus aria-hidden="true" className="size-4" /> : null}
                </>
              )}
              {action.label}
            </button>
            {/*
              The visible word stays the button's name, which is what voice
              control repeats back; who the action applies to is a description,
              so a screen reader hears it without the label becoming a sentence.
            */}
            <span id={`${hintId}-${action.intent}`} className="sr-only">
              {action.accessibleLabel}
            </span>
          </Fragment>
        ))}

        {variant === "full" && count !== null ? (
          <p className="text-sm text-slate-500">{friendCountSummary(count)}</p>
        ) : null}
      </div>

      {note ? <p className="text-sm text-slate-600">{note}</p> : null}

      {notice ? (
        <Alert tone="success" className="py-2">
          {notice}
        </Alert>
      ) : null}

      {error ? (
        <Alert tone="error" className="py-2">
          {error}
        </Alert>
      ) : null}
    </div>
  );
}
