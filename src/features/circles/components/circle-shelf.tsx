import { Circle as CircleIcon, Info } from "lucide-react";
import { CircleCard } from "@/features/circles/components/circle-card";
import { CircleCreateDialog } from "@/features/circles/components/circle-create-dialog";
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
              <code>supabase/migrations/0020_circles.sql</code> applied yet, so there is no
              circle to read and the New Circle button is hidden rather than shown and then
              refused. Apply the migration and reload this page.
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
              A circle is a private shelf for a small group of friends — the coffee people, the
              work buddies, the ones you travel with. Only you can see it.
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
        {result.circles.map((circle, index) => (
          <CircleCard key={circle.id} circle={circle} index={index} />
        ))}
      </div>

      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
        <Info aria-hidden="true" className="size-3.5 shrink-0" />
        Circles are private to you. Opening one shows the friends you grouped there.
      </p>
    </section>
  );
}
