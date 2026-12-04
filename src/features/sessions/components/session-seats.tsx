import { Users } from "lucide-react";
import {
  seatFillPercent,
  seatsLabel,
  type SessionState,
} from "@/features/sessions/rules";
import { cn } from "@/lib/utils";

/**
 * Seats left, drawn from the real participant count.
 *
 * The bar is decoration for the same numbers the text states, so it carries no
 * information on its own: a member reading with a screen reader gets the exact
 * sentence, and an empty or full meetup says so in words.
 */
export function SessionSeats({
  joinedCount,
  capacity,
  availablePlaces,
  state,
  className,
}: {
  joinedCount: number;
  capacity: number;
  availablePlaces: number;
  state: SessionState;
  className?: string;
}) {
  const cancelled = state === "cancelled";
  const past = state === "past";
  const full = availablePlaces <= 0;
  const percent = cancelled ? 0 : seatFillPercent(joinedCount, capacity);

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <Users aria-hidden="true" className="size-3.5 text-slate-400" />
          {cancelled
            ? "Cancelled — no seats"
            : state === "pending"
              ? "Pending review — no seats yet"
              : past
                ? `${joinedCount} ${joinedCount === 1 ? "person" : "people"} joined`
                : seatsLabel(availablePlaces, capacity)}
        </span>
        {!cancelled ? (
          <span className="text-slate-500">
            {joinedCount} / {capacity}
          </span>
        ) : null}
      </div>

      <div
        role="progressbar"
        aria-label="Seats taken"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1.5 overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className={cn(
            "h-full rounded-full",
            cancelled || past ? "bg-slate-300" : full ? "bg-amber-500" : "bg-brand-500",
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
