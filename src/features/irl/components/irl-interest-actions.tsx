"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Check, Heart } from "lucide-react";
import {
  joinIrlLineQuickAction,
  leaveIrlLineInlineAction,
} from "@/features/irl/actions";
import { irlActivityHref } from "@/features/irl/filters";
import { TOUCH_HEIGHT } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";
import { cn } from "@/lib/utils";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600";

/**
 * The home card's two real actions: Interested and Going.
 *
 * "Interested" is the place in line itself, so it has to be one tap: the card
 * already shows the city, and asking for the city again — or for days and areas
 * — would be a form for a question the tap just answered. The Server Action
 * reuses the member's saved availability when it still fits the city, and
 * otherwise writes the broadest true answer (see `quickJoinAvailability()`).
 *
 * The control is deliberately not optimistic. The action writes the row through
 * RLS as the caller, revalidates the page, and the card re-renders with the
 * database's answer; a failed write can therefore never paint a line that is not
 * there. Pressing it again leaves the line, mirroring the meetup card's
 * Interested toggle, so the member is never trapped in a state without a way out.
 *
 * "Going" opens the plan screen — the full queue, the people waiting there, and
 * the place to narrow the availability this tap wrote.
 */
export function IrlInterestActions({
  city,
  activity,
  activityLabel,
  joined,
}: {
  city: string;
  activity: string;
  activityLabel: string;
  /** True when the viewer's live line is this city and activity. */
  joined: boolean;
}) {
  const [joinState, joinAction] = useActionState(joinIrlLineQuickAction, IDLE_ACTION_STATE);
  const [leaveState, leaveAction] = useActionState(leaveIrlLineInlineAction, IDLE_ACTION_STATE);

  const activeState = joined ? leaveState : joinState;
  const message = activeState.status === "idle" ? null : activeState.message;
  const failed = activeState.status === "error";

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <form action={joined ? leaveAction : joinAction} className="min-w-0 flex-1">
          <input type="hidden" name="city" value={city} />
          <input type="hidden" name="activity" value={activity} />
          <SubmitButton
            size="sm"
            variant={joined ? "secondary" : "primary"}
            pendingLabel={joined ? "Leaving…" : "Joining…"}
            ariaPressed={joined}
            className={cn("w-full", TOUCH_HEIGHT, FOCUS_RING)}
          >
            {joined ? (
              <Check aria-hidden="true" className="size-4" />
            ) : (
              <Heart aria-hidden="true" className="size-4" />
            )}
            Interested
            <span className="sr-only">
              {joined ? " — leave the line" : ` — join the line for ${activityLabel}`}
            </span>
          </SubmitButton>
        </form>

        <Link
          href={irlActivityHref(city, activity)}
          className={cn(
            "inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50",
            TOUCH_HEIGHT,
            FOCUS_RING,
          )}
        >
          Going
          <span className="sr-only"> — see who is in line for {activityLabel}</span>
        </Link>
      </div>

      {message ? (
        <p
          role={failed ? "alert" : "status"}
          className={cn(
            "mt-1.5 text-xs",
            failed ? "font-medium text-red-600" : "text-slate-500",
          )}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
