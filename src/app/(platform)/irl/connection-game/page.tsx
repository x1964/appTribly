import { Suspense } from "react";
import { requireViewer } from "@/features/auth/queries";
import { ConnectionGame } from "@/features/irl/components/connection-game";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Skeleton } from "@/components/ui/feedback";

/**
 * The Connection Game.
 *
 * It sits under `/irl` because it belongs to the in-person experience, not to
 * the feed: it is something to open in the minutes before a meetup or at the
 * table. It needs a signed-in member only because the whole platform area does;
 * the game itself reads no profile, writes nothing and asks for no permission.
 *
 * `/irl/game` remains a redirect for links written before the route was named
 * after the feature.
 */
export default function IrlConnectionGamePage() {
  return (
    <Suspense fallback={<IrlGameFallback />}>
      <IrlGameScreen />
    </Suspense>
  );
}

async function IrlGameScreen() {
  const viewer = await requireViewer("/irl/connection-game");
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  return (
    <IrlFlowShell
      backHref="/irl"
      backLabel="Back to IRL"
      title="Connection game"
      subtitle="A few questions to get past small talk. Play with the people in front of you, or on your own before you go."
    >
      <ConnectionGame />
    </IrlFlowShell>
  );
}

function IrlGameFallback() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-56" />
      <Skeleton className="mt-8 h-12 w-full rounded-2xl" />
      <Skeleton className="mt-5 h-64 w-full rounded-3xl" />
    </div>
  );
}
