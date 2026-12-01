"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Check, Heart } from "lucide-react";
import { joinIrlLineQuickAction } from "@/features/irl/actions";
import { irlActivityHref } from "@/features/irl/filters";
import { TOUCH_HEIGHT, buttonClasses } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";
import { cn } from "@/lib/utils";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600";

/**
 * The compact footer's pill, sized like the meetup card's controls: 36px on a
 * phone and 32px once there is a pointer, so the rail card's action row reads
 * as the same system as `MeetupParticipation`'s compact pills.
 */
const PILL =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:h-8";

/**
 * The line card's two real actions: Interested and Going.
 *
 * "Interested" is the place in line itself, so it has to be one tap: the card
 * already shows the city, and asking for the city again — or for days and areas
 * — would be a form for a question the tap just answered. The Server Action
 * reuses the member's saved availability when it still fits the city, and
 * otherwise writes the broadest true answer (see `quickJoinAvailability()`).
 *
 * Once the member is in line the card shows a **state**, not another action:
 * pressing Interested again must not cancel the place they just took. Leaving is
 * a deliberate step on the plan screen (`/irl/meetups/[activity]`), where the
 * "Leave the line" control lives next to the people they were matched with.
 *
 * The control is deliberately not optimistic. The action writes the row through
 * RLS as the caller, revalidates the page, and the card re-renders with the
 * database's answer; a failed write can therefore never paint a line that is not
 * there.
 *
 * "Going" opens the plan screen — the full queue, the people waiting there, and
 * the place to narrow the availability this tap wrote.
 */
export function IrlInterestActions({
  city,
  activity,
  activityLabel,
  joined,
  compact = false,
}: {
  city: string;
  activity: string;
  activityLabel: string;
  /** True when the viewer's live line is this city and activity. */
  joined: boolean;
  /** Pill row for the feed card's footer, matching the meetup card's controls. */
  compact?: boolean;
}) {
  const [state, action] = useActionState(joinIrlLineQuickAction, IDLE_ACTION_STATE);

  const message = state.status === "idle" ? null : state.message;
  const failed = state.status === "error";

  if (compact) {
    return (
      <div className="flex shrink-0 flex-col items-end gap-1">
        <div className="flex items-center gap-1">
          {joined ? (
            <span
              className={cn(
                PILL,
                "bg-brand-50 text-brand-800 ring-1 ring-brand-200",
              )}
            >
              <Check aria-hidden="true" className="size-3.5 text-brand-700" />
              Interested
              <span className="sr-only"> — you are in this queue</span>
            </span>
          ) : (
            <form action={action} className="shrink-0">
              <input type="hidden" name="city" value={city} />
              <input type="hidden" name="activity" value={activity} />
              <SubmitButton
                size="sm"
                variant="ghost"
                pendingLabel=""
                ariaLabel={`Interested — join the line for ${activityLabel}`}
                className={cn(
                  PILL,
                  "text-slate-500 hover:bg-slate-100 hover:text-slate-800",
                  FOCUS_RING,
                )}
              >
                <Heart aria-hidden="true" className="size-3.5" />
                Interested
              </SubmitButton>
            </form>
          )}

          <Link
            href={irlActivityHref(city, activity)}
            className={cn(
              PILL,
              "bg-brand-500 text-brand-950 shadow-sm hover:bg-brand-600",
              FOCUS_RING,
            )}
          >
            Going
            <span className="sr-only"> — see who is in line for {activityLabel}</span>
          </Link>
        </div>

        {!joined && message ? (
          <p
            role={failed ? "alert" : "status"}
            className={cn(
              "max-w-[12rem] text-right text-[10px] leading-tight",
              failed ? "font-medium text-red-600" : "text-slate-500",
            )}
          >
            {message}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        {joined ? (
          <p
            className={cn(
              "inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-brand-50 px-3 text-xs font-semibold text-brand-800 ring-1 ring-brand-200",
              TOUCH_HEIGHT,
            )}
          >
            <Check aria-hidden="true" className="size-4" />
            Interested
            <span className="sr-only"> — you are in this queue</span>
          </p>
        ) : (
          <form action={action} className="min-w-0 flex-1">
            <input type="hidden" name="city" value={city} />
            <input type="hidden" name="activity" value={activity} />
            <SubmitButton
              size="sm"
              variant="primary"
              pendingLabel="Joining…"
              className={cn("w-full", TOUCH_HEIGHT, FOCUS_RING)}
            >
              <Heart aria-hidden="true" className="size-4" />
              Interested
              <span className="sr-only"> — join the line for {activityLabel}</span>
            </SubmitButton>
          </form>
        )}

        {/*
          "Going" was a hand-built twin of the outline button with its own
          radius and border. It is the shared outline now, so it matches the
          Interested button beside it on every breakpoint.
        */}
        <Link
          href={irlActivityHref(city, activity)}
          className={cn(
            buttonClasses("outline", "sm", "min-w-0 flex-1 text-xs"),
            TOUCH_HEIGHT,
            FOCUS_RING,
          )}
        >
          Going
          <span className="sr-only"> — see who is in line for {activityLabel}</span>
        </Link>
      </div>

      {!joined && message ? (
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
