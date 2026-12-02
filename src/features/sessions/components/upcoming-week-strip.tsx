import { SessionCard } from "@/features/sessions/components/session-card";
import type { CoworkSessionSummary } from "@/types/domain";

/**
 * The next seven days as a glanceable rail above the full list.
 *
 * The grid below is paginated and sorted the same way, so this strip is not a
 * second source of truth — it is the same `v_cowork_session_listing` rows,
 * narrowed to the rolling week the member actually plans around. Cards keep
 * their real RSVP controls; nothing here is a teaser that cannot be acted on.
 */
export function UpcomingWeekStrip({ sessions }: { sessions: CoworkSessionSummary[] }) {
  if (sessions.length === 0) return null;

  return (
    <section aria-label="Coming up this week" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-900">Coming up this week</h2>
        <p className="text-xs text-slate-500">Next 7 days</p>
      </div>
      <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {sessions.map((session) => (
          <li key={session.id} className="w-64 shrink-0">
            <SessionCard session={session} className="h-full" />
          </li>
        ))}
      </ul>
    </section>
  );
}
