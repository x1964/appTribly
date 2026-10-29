import { Circle as CircleIcon, Info } from "lucide-react";
import type { CSSProperties } from "react";
import { CircleCard } from "@/features/circles/components/circle-card";
import { CircleCreateDialog } from "@/features/circles/components/circle-create-dialog";
import { circleFloat } from "@/features/circles/rules";
import type { CircleFriendOption, CircleOverviewResult } from "@/features/circles/types";
import { BarSectionHeading } from "@/components/shared/bar-section-heading";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/feedback";

/**
 * "Your Circles", in every state the database can report.
 *
 * A missing migration is named rather than drawn as an empty shelf: "you have no
 * circles" would be a claim the page cannot make when it cannot read the table.
 * The create button is only present when the write and its read model exist.
 */
export function CircleShelf({
  result,
  friends,
}: {
  result: CircleOverviewResult;
  friends: CircleFriendOption[];
}) {
  if (result.status === "error") {
    return (
      <section aria-labelledby="your-circles-heading" className="flex flex-col gap-4">
        <BarSectionHeading id="your-circles-heading" title="Your Circles" />
        {result.needsMigration ? (
          <Alert tone="warning" title="Circles needs a database update">
            <p>
              This project has not had{" "}
              <code>supabase/migrations/0022_circles_workspace.sql</code> applied yet, so there
              is no circle to read and the New Circle button is hidden rather than shown and
              then refused. Apply the migration and reload this page.
            </p>
          </Alert>
        ) : (
          <Alert tone="error" title="We could not load your circles">
            <p>Refresh the page to try again. If it keeps failing, check the server logs.</p>
          </Alert>
        )}
      </section>
    );
  }

  if (result.circles.length === 0) {
    return (
      <section aria-labelledby="your-circles-heading" className="flex flex-col gap-4">
        <BarSectionHeading
          id="your-circles-heading"
          title="Your Circles"
          count={0}
          action={<CircleCreateDialog friends={friends} />}
        />
        <EmptyState
          icon={<CircleIcon aria-hidden="true" className="size-6" />}
          title="No circles yet"
          description={
            <span>
              A circle is a small shared space for connections — the coffee people, the work buddies,
              the ones you travel with. It has its own chat, a shared album, and a link anybody can
              join with.
            </span>
          }
          action={
            <CircleCreateDialog
              friends={friends}
              triggerLabel="Create your first circle"
              triggerVariant="outline"
            />
          }
        />
      </section>
    );
  }

  return (
    <section aria-labelledby="your-circles-heading" className="flex flex-col gap-2">
      <BarSectionHeading
        id="your-circles-heading"
        title="Your Circles"
        count={result.circles.length}
        action={<CircleCreateDialog friends={friends} />}
      />

      <div className="relative flex flex-wrap items-center justify-center gap-3 px-1 py-6 sm:gap-1 sm:py-10">
        {result.circles.map((circle, index) => {
          /*
           * Two frames, two jobs. The outer one runs the staggered entrance; the
           * inner one runs the idle drift, so the two animations never fight over
           * one `transform`. `CircleCard` keeps its own shelf offset.
           */
          const drift = circleFloat(index);

          return (
            <div
              key={circle.id}
              className="animate-circle-in shrink-0"
              style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
            >
              <div
                className="animate-circle-float hover:[animation-play-state:paused]"
                style={
                  {
                    animationDuration: `${drift.duration}s`,
                    animationDelay: `${drift.delay}s`,
                    "--circle-float": `${drift.distance}rem`,
                    "--circle-tilt": `${drift.tilt}deg`,
                  } as CSSProperties
                }
              >
                <CircleCard circle={circle} index={index} />
              </div>
            </div>
          );
        })}
      </div>

      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
        <Info aria-hidden="true" className="size-3.5 shrink-0" />
        Circles you own and circles you joined live here. Opening one shows its chat and album.
      </p>
    </section>
  );
}
